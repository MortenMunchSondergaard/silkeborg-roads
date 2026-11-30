#!/usr/bin/env python3
"""Omdanner OpenStreetMap-udtraekket (data/osm.json) til spillets kort (data/map.json).

Koordinater: x = meter mod oest, z = meter mod syd, origo i Silkeborg midtby.
"""
import json, math, collections, os, hashlib

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LAT0, LON0 = 56.1685, 9.5485
KX = 111320 * math.cos(math.radians(LAT0))
KZ = 110574


def proj(lat, lon):
    return (round((lon - LON0) * KX, 1), round(-(lat - LAT0) * KZ, 1))


def flat(pts):
    out = []
    for x, z in pts:
        out.append(x)
        out.append(z)
    return out


def geom(e):
    return [proj(g['lat'], g['lon']) for g in e['geometry']]


def area(pts):
    a = 0
    for i in range(len(pts)):
        x1, z1 = pts[i]
        x2, z2 = pts[(i + 1) % len(pts)]
        a += x1 * z2 - x2 * z1
    return abs(a) / 2


def centroid(pts):
    return (sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts))


def simplify(pts, tol):
    """Douglas-Peucker."""
    if len(pts) < 3:
        return pts
    keep = [False] * len(pts)
    keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        a, b = stack.pop()
        ax, az = pts[a]
        bx, bz = pts[b]
        dx, dz = bx - ax, bz - az
        L = math.hypot(dx, dz) or 1e-9
        best, bi = 0, -1
        for i in range(a + 1, b):
            d = abs((pts[i][0] - ax) * dz - (pts[i][1] - az) * dx) / L
            if d > best:
                best, bi = d, i
        if best > tol:
            keep[bi] = True
            stack.append((a, bi))
            stack.append((bi, b))
    return [p for p, k in zip(pts, keep) if k]


def ring(pts, tol=0.0):
    if len(pts) > 1 and pts[0] == pts[-1]:
        pts = pts[:-1]
    if tol and len(pts) > 12:
        # lukket ring: del ved punktet laengst fra start, saa hver halvdel har en rigtig basislinje
        far = max(range(len(pts)), key=lambda i: math.hypot(pts[i][0] - pts[0][0], pts[i][1] - pts[0][1]))
        pts = simplify(pts[:far + 1], tol)[:-1] + simplify(pts[far:] + [pts[0]], tol)[:-1]
    # fjern dubletter
    out = []
    for p in pts:
        if not out or out[-1] != p:
            out.append(p)
    return out


def rings_from_members(members, role):
    segs = [[(g['lat'], g['lon']) for g in m['geometry']]
            for m in members if m['type'] == 'way' and m.get('role', '') == role and 'geometry' in m]
    rings, open_ = [], 0
    while segs:
        cur = segs.pop()
        while cur[0] != cur[-1]:
            for i, s in enumerate(segs):
                if s[0] == cur[-1]:
                    cur += s[1:]
                    segs.pop(i)
                    break
                if s[-1] == cur[-1]:
                    cur += s[::-1][1:]
                    segs.pop(i)
                    break
            else:
                break
        if cur[0] == cur[-1] and len(cur) >= 4:
            rings.append([proj(a, b) for a, b in cur])
        else:
            open_ += 1
    return rings, open_


def hnum(s):
    return int(hashlib.md5(str(s).encode()).hexdigest()[:8], 16)


els, _seen = [], set()
for fn in ('osm.json', 'osm_solyst.json', 'osm_north.json', 'osm_ring.json', 'osm_east.json',
           'osm_big_west.json', 'osm_big_north.json', 'osm_big_south.json', 'osm_big_strip.json', 'osm_them.json'):
    fp = os.path.join(ROOT, 'data', fn)
    if not os.path.exists(fp):
        continue
    try:
        _els = json.load(open(fp))['elements']
    except (ValueError, KeyError):
        print('  springer over (ikke hentet endnu):', fn)
        continue
    for e in _els:
        k = (e['type'], e['id'])
        if k not in _seen:
            _seen.add(k)
            els.append(e)
VOEL = proj(56.1881828, 9.693675)

AI = {'motorway': 5, 'motorway_link': 5, 'trunk': 5, 'trunk_link': 5, 'primary': 5, 'primary_link': 5, 'secondary': 4, 'secondary_link': 4, 'tertiary': 3, 'tertiary_link': 3,
      'unclassified': 2, 'residential': 2, 'living_street': 1}
DEFW = {5: 7.0, 4: 7.0, 3: 6.5, 2: 5.6, 1: 4.5}
PATHS = {'footway': 2.0, 'path': 1.6, 'cycleway': 2.6, 'track': 3.0, 'steps': 2.0}

roads_raw, minor, paths, areas, buildings, water, green, rails, streams = [], [], [], [], [], [], [], [], []
islands = []
race_raw, sand, barriers = [], [], []
nodes_tag = {}
trees, pois = [], []
places = []

for e in els:
    t = e.get('tags', {})
    if e['type'] == 'node':
        if t.get('place') in ('town', 'village') and t.get('name'):
            x, z = proj(e['lat'], e['lon'])
            places.append([x, z, t['name']])
        elif 'highway' in t:
            nodes_tag[e['id']] = (t, proj(e['lat'], e['lon']))
        elif t.get('natural') == 'tree':
            trees.append(proj(e['lat'], e['lon']))
        elif t.get('name') and (t.get('amenity') or t.get('tourism') or t.get('shop')):
            kind = t.get('amenity') or t.get('tourism') or t.get('shop')
            if kind in ('bench', 'parking_entrance', 'bicycle_parking', 'atm', 'vending_machine', 'post_box',
                        'information', 'artwork', 'recycling', 'charging_station', 'parking'):
                continue
            x, z = proj(e['lat'], e['lon'])
            pois.append([x, z, t['name'][:28], kind])
        continue

    if e['type'] == 'relation':
        mem = e.get('members', [])
        outer, bad = rings_from_members(mem, 'outer')
        inner, _ = rings_from_members(mem, 'inner')
        if bad:
            print('  aaben ring i relation', e['id'], t.get('name'), t.get('natural'), t.get('building'))
        if 'building' in t:
            for r in outer:
                buildings.append((ring(r), t, e['id']))
        elif t.get('natural') == 'water':
            for r in outer:
                water.append(ring(r, 0.4))
            for r in inner:
                islands.append(ring(r, 0.4))
        elif t.get('natural') == 'wood':
            for r in outer:
                green.append(('forest', ring(r, 0.8)))
        continue

    if 'geometry' not in e:
        continue
    pts = geom(e)
    closed = len(pts) > 3 and pts[0] == pts[-1]
    hw = t.get('highway')
    if hw == 'raceway':
        race_raw.append(e)
        continue
    if t.get('natural') == 'sand':
        if closed:
            sand.append(ring(pts))
        continue
    if t.get('barrier') in ('fence', 'wall') and not closed:
        barriers.append((t['barrier'], pts))
        continue
    if hw:
        if hw in AI and t.get('access') not in ('private', 'no') and t.get('area') != 'yes':
            roads_raw.append(e)
        elif hw in AI or hw == 'service':
            w = {'driveway': 3.0, 'parking_aisle': 4.6, 'alley': 3.4}.get(t.get('service'), 4.0)
            minor.append({'p': flat(pts), 'w': w, 'k': 's', 'n': t.get('name', '')})
        elif hw == 'pedestrian':
            if closed and t.get('area') == 'yes':
                areas.append(flat(ring(pts)))
            else:
                minor.append({'p': flat(pts), 'w': 6.0, 'k': 'p', 'n': t.get('name', '')})
        elif hw in PATHS:
            if closed and t.get('area') == 'yes':
                areas.append(flat(ring(pts)))
            elif t.get('tunnel') not in ('yes',) and t.get('indoor') != 'yes':
                paths.append({'p': flat(pts), 'w': PATHS[hw]})
        continue
    if 'building' in t:
        if closed and t['building'] != 'roof':
            buildings.append((ring(pts), t, e['id']))
        continue
    if t.get('natural') == 'water':
        if closed:
            water.append(ring(pts, 0.4))
        continue
    if t.get('waterway'):
        if t['waterway'] in ('stream', 'ditch', 'drain', 'canal') and t.get('tunnel') is None:
            streams.append(flat(pts))
        continue
    if t.get('railway') == 'rail':
        if t.get('tunnel') != 'yes':
            rails.append(flat(simplify(pts, 0.2)))
        continue
    kind = None
    if t.get('landuse') == 'forest' or t.get('natural') == 'wood':
        kind = 'forest'
    elif t.get('natural') == 'scrub':
        kind = 'scrub'
    elif t.get('landuse') in ('grass', 'meadow', 'recreation_ground', 'cemetery') or t.get('leisure') in ('park', 'garden'):
        kind = 'grass'
    elif t.get('leisure') == 'pitch':
        kind = 'pitch'
    if kind and closed:
        green.append((kind, ring(pts, 0.6)))

# ---------------------------------------------------------------- bygninger
RADHUS = None
b_out = []
for pts, t, bid in buildings:
    if len(pts) < 3:
        continue
    A = area(pts)
    if A < 6:
        continue
    cx, cz = centroid(pts)
    h = None
    try:
        if 'height' in t and float(t['height']) > 2.5:
            h = float(t['height'])
    except ValueError:
        pass
    if h is None and 'building:levels' in t:
        try:
            lv = float(t['building:levels'].split(';')[0])
            if lv >= 1:
                h = lv * 3.1 + 1.0
        except ValueError:
            pass
    hn = hnum(bid)
    r = (hn % 1000) / 1000.0
    bt = t.get('building')
    tagged = h is not None
    if h is None:
        # skoen: etagehoejde 3 m. Parcelhuse er i ét plan, midtbyens karréer 2-4 etager.
        central = math.hypot(cx - 60, cz + 120) < 620
        if bt in ('church', 'cathedral', 'chapel'):
            h = 12
        elif bt in ('garage', 'garages', 'shed', 'carport', 'hut', 'greenhouse') or A < 45:
            h = 2.5
        elif bt in ('apartments', 'dormitory', 'hotel'):
            h = 9.4 + (hn % 3) * 3.0
        elif bt in ('house', 'detached', 'bungalow', 'semidetached_house', 'terrace'):
            h = 3.0 + r * 0.4
        elif bt in ('industrial', 'warehouse', 'retail', 'commercial', 'supermarket'):
            h = 5.5 + r * 2.5
        elif A < 330:
            h = (6.2 + (hn % 3) * 2.9) if central else (3.0 + r * 0.5)
        elif A < 1500:
            h = (9.2 + (hn % 3) * 2.9) if central else (3.3 + (hn % 2) * 2.9)
        else:
            h = (12 + r * 4) if central else (6.0 + r * 2.5)
    name = t.get('name', '')
    b_out.append({'p': flat(pts), 'h': round(h, 1), 'n': name, 'a': round(A), 'f': 1 if (tagged and h > 13) or bt in ('industrial', 'warehouse', 'retail', 'commercial', 'supermarket', 'roof') else 0})
    if name == 'Silkeborg Rådhus':
        RADHUS = (cx, cz)
print('bygninger', len(b_out), 'raadhus', RADHUS)

# ---------------------------------------------------------------- vejgraf
cnt = collections.Counter()
for e in roads_raw:
    ns = e['nodes']
    for n in ns:
        cnt[n] += 1
    cnt[ns[0]] += 1
    cnt[ns[-1]] += 1

node_idx = {}
nodes = []
edges = []
osm_on_edge = {}   # osm node id -> list of (edge index, vertex index)


def nid(osm, p):
    if osm not in node_idx:
        node_idx[osm] = len(nodes)
        nodes.append([p[0], p[1]])
    return node_idx[osm]


def ival(v, default=None):
    try:
        return int(float(str(v).split(';')[0]))
    except (ValueError, TypeError):
        return default


for e in roads_raw:
    t = e['tags']
    ns = e['nodes']
    pts = geom(e)
    rank = AI[t['highway']]
    rb = t.get('junction') in ('roundabout', 'circular')
    mw = t['highway'] in ('motorway', 'motorway_link')
    ow = t.get('oneway') == 'yes' or rb or (mw and t.get('oneway') != 'no')
    rev = t.get('oneway') == '-1'
    lanes = ival(t.get('lanes'))
    if ow or rev:
        lf, lb = max(1, lanes or 1), 0
    else:
        if lanes is None:
            lanes = 2
        lanes = max(1, lanes)
        lf = ival(t.get('lanes:forward'))
        lb = ival(t.get('lanes:backward'))
        if lf is None and lb is None:
            lf = (lanes + 1) // 2
            lb = lanes - lf
        elif lf is None:
            lf = max(1, lanes - lb)
        elif lb is None:
            lb = max(1, lanes - lf)
        if lanes == 1:
            lf, lb = 1, 1   # smal tosporet vej uden striber
    nl = lf + lb
    if t.get('lanes') and not (nl == 2 and ival(t.get('lanes')) == 1):
        w = max(nl * 3.2, 4.0 if nl == 1 else 5.6)
    else:
        w = DEFW[rank] if nl >= 2 else 4.0
    if ival(t.get('lanes')) == 1 and not ow:
        w = 4.6
    ms = ival(t.get('maxspeed'))
    if ms is None:
        ms = 15 if rank == 1 else (110 if t['highway'] == 'motorway' else 80 if mw else 50)
    start = 0
    for i in range(1, len(ns)):
        if cnt[ns[i]] >= 2 or i == len(ns) - 1:
            seg_n = ns[start:i + 1]
            seg_p = pts[start:i + 1]
            if rev:
                seg_n = seg_n[::-1]
                seg_p = seg_p[::-1]
            if len(seg_p) >= 2 and seg_n[0] != seg_n[-1] or len(seg_p) > 3:
                ei = len(edges)
                edges.append({
                    'a': nid(seg_n[0], seg_p[0]), 'b': nid(seg_n[-1], seg_p[-1]), 'p': flat(seg_p),
                    'c': rank, 'n': t.get('name', ''), 'lf': lf, 'lb': lb, 'ow': 1 if (ow or rev) else 0,
                    'ms': ms, 'w': round(w, 1), 'rb': 1 if rb else 0, 'ya': 0, 'yb': 0,
                    'mk': 1 if (t.get('lanes') or rank >= 3) else 0,
                    'br': 1 if (t.get('bridge') or mw) else 0,
                })
                for vi, o in enumerate(seg_n):
                    osm_on_edge.setdefault(o, []).append((ei, vi))
            start = i


def plen(p):
    return sum(math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]) for i in range(0, len(p) - 2, 2))


def dist_from_end(edge, vi, end):
    p = edge['p']
    n = len(p) // 2
    if end == 'b':
        return plen(p[vi * 2:])
    return plen(p[:vi * 2 + 2])


for e in edges:
    e['len'] = round(plen(e['p']), 1)

adj = collections.defaultdict(list)   # node -> [(edge, end)] end 0 = edge starter her, 1 = edge slutter her
for i, e in enumerate(edges):
    adj[e['a']].append((i, 0))
    adj[e['b']].append((i, 1))

# vigepligt (hajtaender)
ngive = 0
for osm, (t, p) in nodes_tag.items():
    if t.get('highway') != 'give_way' or osm not in osm_on_edge:
        continue
    for ei, vi in osm_on_edge[osm]:
        e = edges[ei]
        da, db = dist_from_end(e, vi, 'a'), dist_from_end(e, vi, 'b')
        di = t.get('direction')
        if di == 'forward':
            end = 'b'
        elif di == 'backward':
            end = 'a'
        else:
            end = 'b' if db < da else 'a'
        dd = db if end == 'b' else da
        if dd < 35 and not (end == 'a' and e['ow']):
            e['y' + end] = 1
            ngive += 1

# fodgaengerfelter
cross = []
for osm, (t, p) in nodes_tag.items():
    if t.get('highway') != 'crossing' or osm not in osm_on_edge:
        continue
    if t.get('crossing') in ('unmarked', 'no') or t.get('crossing:markings') == 'no':
        continue
    ei, vi = osm_on_edge[osm][0]
    e = edges[ei]
    pp = e['p']
    n = len(pp) // 2
    i0, i1 = max(0, vi - 1), min(n - 1, vi + 1)
    dx, dz = pp[i1 * 2] - pp[i0 * 2], pp[i1 * 2 + 1] - pp[i0 * 2 + 1]
    L = math.hypot(dx, dz) or 1
    cross.append([p[0], p[1], round(dx / L, 3), round(dz / L, 3), e['w']])

# ---------------------------------------------------------------- lyskryds
sig_nodes = [(osm, t, p) for osm, (t, p) in nodes_tag.items() if t.get('highway') == 'traffic_signals']
par = list(range(len(sig_nodes)))


def find(i):
    while par[i] != i:
        par[i] = par[par[i]]
        i = par[i]
    return i


for i in range(len(sig_nodes)):
    for j in range(i):
        if math.hypot(sig_nodes[i][2][0] - sig_nodes[j][2][0], sig_nodes[i][2][1] - sig_nodes[j][2][1]) < 48:
            par[find(i)] = find(j)
clusters = collections.defaultdict(list)
for i in range(len(sig_nodes)):
    clusters[find(i)].append(sig_nodes[i])

signals = []
for cl in clusters.values():
    cx = sum(s[2][0] for s in cl) / len(cl)
    cz = sum(s[2][1] for s in cl) / len(cl)
    R = max(math.hypot(s[2][0] - cx, s[2][1] - cz) for s in cl) + 14
    J = set(i for i, n in enumerate(nodes) if math.hypot(n[0] - cx, n[1] - cz) < R and len(adj[i]) >= 3)
    if not J:
        continue
    sig_osm = {s[0]: s for s in cl}
    apps = []
    for v in J:
        for ei, end in adj[v]:
            e = edges[ei]
            u = e['a'] if end == 1 else e['b']
            if u in J:
                continue
            d = 0 if end == 1 else 1          # 0: koerer a->b og ankommer til b
            if d == 1 and e['ow']:
                continue
            p = e['p']
            if d == 0:
                dx, dz = p[-2] - p[-4], p[-1] - p[-3]
            else:
                dx, dz = p[0] - p[2], p[1] - p[3]
            stop = 0.0
            for osm in sig_osm:
                for (ej, vi) in osm_on_edge.get(osm, []):
                    if ej == ei:
                        dd = dist_from_end(e, vi, 'b' if d == 0 else 'a')
                        if 2 < dd < 40:
                            stop = max(stop, dd)
            apps.append({'e': ei, 'd': d, 'stop': round(stop, 1), 'ang': math.atan2(dx, -dz), 'c': e['c'], 'w': e['w']})
    if len(apps) < 2:
        continue
    ref = max(apps, key=lambda a: (a['c'], a['w']))
    for a in apps:
        diff = abs((a['ang'] - ref['ang'] + math.pi / 2) % math.pi - math.pi / 2)
        a['ph'] = 0 if diff < math.radians(45) else 1
    signals.append({'x': round(cx, 1), 'z': round(cz, 1),
                    'ap': [[a['e'], a['d'], a['stop'], a['ph']] for a in apps]})
print('lyskryds', len(signals), 'med tilfarter', sum(len(s['ap']) for s in signals))

# ---------------------------------------------------------------- Jyllandsringen
race = None
if race_raw:
    import heapq
    RW = {1: 6.5, 2: 11.0, 4: 14.0}
    ways = []
    gadj = collections.defaultdict(list)
    npos = {}
    for e in race_raw:
        t = e['tags']
        pts = geom(e)
        ways.append({'p': flat(pts), 'w': RW.get(ival(t.get('lanes')), 9.0)})
        ns = e['nodes']
        for i in range(len(ns) - 1):
            d = math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1])
            if ival(t.get('lanes')) == 1:
                d *= 2.5      # smalle forbindelser og pitbane er ikke selve omgangen
            gadj[ns[i]].append((ns[i + 1], d))
            if t.get('oneway') != 'yes':
                gadj[ns[i + 1]].append((ns[i], d))
        for n, q in zip(ns, pts):
            npos[n] = q
    main = max(race_raw, key=lambda e: plen(flat(geom(e))))
    mn = main['nodes']
    inner = set(mn[1:-1])
    dist = {mn[-1]: 0}
    prev = {}
    pq = [(0, mn[-1])]
    while pq:
        d, u = heapq.heappop(pq)
        if d > dist.get(u, 1e18):
            continue
        for v, w in gadj[u]:
            if v in inner:
                continue
            if d + w < dist.get(v, 1e18):
                dist[v] = d + w
                prev[v] = u
                heapq.heappush(pq, (d + w, v))
    loop = list(mn)
    if mn[0] in dist:
        back = [mn[0]]
        while back[-1] != mn[-1]:
            back.append(prev[back[-1]])
        loop += back[::-1][1:]
    lap = [npos[n] for n in loop]
    if lap[0] == lap[-1]:
        lap = lap[:-1]
    # start/maal: ud for pitmuren
    walls = [pts for k, pts in barriers if k == 'wall']
    si = 0
    if walls:
        wp = max(walls, key=lambda q: len(q))
        wx, wz = centroid(wp)
        si = min(range(len(lap)), key=lambda i: math.hypot(lap[i][0] - wx, lap[i][1] - wz))
    lap = lap[si:] + lap[:si]
    L = sum(math.hypot(lap[(i + 1) % len(lap)][0] - lap[i][0], lap[(i + 1) % len(lap)][1] - lap[i][1]) for i in range(len(lap)))
    xs = [q[0] for q in lap]; zs = [q[1] for q in lap]
    bx0, bx1, bz0, bz1 = min(xs) - 300, max(xs) + 300, min(zs) - 300, max(zs) + 300
    race = {'ways': ways, 'lap': flat(lap), 'len': round(L),
            'sand': [flat(r) for r in sand if len(r) >= 3],
            'barriers': [{'k': k, 'p': flat(pts)} for k, pts in barriers if bx0 < pts[0][0] < bx1 and bz0 < pts[0][1] < bz1]}
    print('Jyllandsringen: omgang %.0f m, %d banestykker, %d grusfelter, %d hegn/mure, lukket=%s' % (L, len(ways), len(race['sand']), len(race['barriers']), mn[0] in dist))

# ---------------------------------------------------------------- output
gout = [{'k': k, 'p': flat(r)} for k, r in green if len(r) >= 3]
for r in islands:
    if len(r) >= 3:
        gout.append({'k': 'grass', 'p': flat(r), 'i': 1})

SKOLE = proj(56.1818829, 9.563374)      # Soelystskolen
start = SKOLE
out = {
    'origin': [LAT0, LON0],
    'start': [round(start[0], 1), round(start[1], 1)],
    'voel': [VOEL[0], VOEL[1]],
    'terrain': {'x0': -4400, 'z0': -8400, 'cell': 16, 'nx': 1176, 'nz': 1125},
    'places': places,
    'nodes': nodes,
    'edges': edges,
    'minor': minor,
    'paths': paths,
    'areas': areas,
    'buildings': b_out,
    'water': [flat(r) for r in water if len(r) >= 3],
    'islands': [flat(r) for r in islands if len(r) >= 3],
    'green': gout,
    'rails': rails,
    'streams': streams,
    'trees': flat(trees),
    'pois': pois,
    'cross': cross,
    'signals': signals,
    'race': race,
}
path = os.path.join(ROOT, 'data', 'map.json')
json.dump(out, open(path, 'w'), ensure_ascii=False, separators=(',', ':'))
print('noder', len(nodes), 'kanter', len(edges), 'smaaveje', len(minor), 'stier', len(paths), 'vand', len(out['water']),
      'groent', len(gout), 'traeer', len(trees), 'pois', len(pois), 'felter', len(cross), 'vigepligt', ngive)
print('navngivne veje', len(set(e['n'] for e in edges if e['n'])))
xs = [n[0] for n in nodes]
zs = [n[1] for n in nodes]
print('udstraekning x', min(xs), max(xs), 'z', min(zs), max(zs))
print('map.json %.1f MB' % (os.path.getsize(path) / 1e6))
