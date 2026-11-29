import { clean, reversed, makePath, pathAt, offsetPts, subPts } from './geo.js';

const _a = {}, _b = {};

/** Vejnettet: noder, kanter, vognbaner, vigepligt og lyskryds. */
export function buildGraph(map) {
  const nodes = map.nodes.map(([x, z], i) => ({ i, x, z, edges: [], out: [], inc: [], r: 0, res: [], deg: 0 }));
  const edges = map.edges.map((e, i) => {
    const pts = clean(e.p);
    const path = makePath(pts);
    return { ...e, i, pts, path, len: path.len, nl: e.lf + e.lb, lw: e.w / (e.lf + e.lb), lanes: [[], []] };
  });
  for (const e of edges) {
    nodes[e.a].edges.push({ e, end: 0 });
    nodes[e.b].edges.push({ e, end: 1 });
  }
  for (const n of nodes) {
    n.deg = n.edges.length;
    let maxW = 0;
    for (const { e } of n.edges) maxW = Math.max(maxW, e.w);
    n.maxW = maxW;
    n.minW = Math.min(...n.edges.map(({ e }) => e.w), 99);
    n.r = n.deg >= 3 ? maxW / 2 + 2 : n.deg === 2 ? 0.6 : 0;
    for (const { e, end } of n.edges) {
      if (end === 0) { n.out.push(e.i * 2); if (!e.ow) n.inc.push(e.i * 2 + 1); }
      else { n.inc.push(e.i * 2); if (!e.ow) n.out.push(e.i * 2 + 1); }
    }
  }

  const g = {
    nodes, edges, ctrls: [], sig: {}, yield: {},
    from: (de) => (de & 1 ? edges[de >> 1].b : edges[de >> 1].a),
    to: (de) => (de & 1 ? edges[de >> 1].a : edges[de >> 1].b),
    lanes: (de) => edges[de >> 1].lanes[de & 1],
  };

  // vognbaner
  let pid = 1;
  for (const e of edges) {
    for (let d = 0; d < 2; d++) {
      const count = d === 0 ? e.lf : e.ow ? 0 : e.lb;
      if (!count) continue;
      const base = d === 0 ? e.pts : reversed(e.pts);
      const nFrom = nodes[d === 0 ? e.a : e.b], nTo = nodes[d === 0 ? e.b : e.a];
      for (let l = 0; l < count; l++) {
        const off = d === 0 ? -e.w / 2 + (e.lb + l + 0.5) * e.lw : e.w / 2 - (e.lb - l - 0.5) * e.lw;
        const full = makePath(offsetPts(base, off));
        const ta = Math.min(nFrom.r, full.len * 0.4), tb = Math.min(nTo.r, full.len * 0.4);
        const p = makePath(subPts(full, ta, full.len - tb));
        p.id = pid++; p.de = e.i * 2 + d; p.lane = l; p.edge = e; p.tb = tb; p.isLane = true;
        p.stopS = Math.max(0.2, p.len - 0.6);
        speedProfile(p);
        pathAt(p, 0, _a); p.sdx = _a.dx; p.sdz = _a.dz;
        pathAt(p, p.len, _a, p.n); p.edx = _a.dx; p.edz = _a.dz; p.ex = _a.x; p.ez = _a.z;
        e.lanes[d].push(p);
      }
    }
  }

  // vigepligt: hajtaender, rundkoersler og sideveje
  for (const n of nodes) {
    const hasRb = n.edges.some(({ e }) => e.rb);
    for (const de of n.inc) {
      const e = edges[de >> 1];
      let y = de & 1 ? e.ya : e.yb;
      if (hasRb && !e.rb) y = 1;
      let higher = 0;
      for (const o of n.edges) if (o.e !== e && o.e.c > e.c) higher++;
      if (higher >= 2) y = 1;
      g.yield[de] = !!y;
    }
  }

  // lyskryds
  for (const s of map.signals) {
    const ctrl = { x: s.x, z: s.z, off: (Math.abs(s.x * 7 + s.z * 13) % 48), st: ['R', 'R'], ap: [] };
    for (const [ei, d, stop, ph] of s.ap) {
      const de = ei * 2 + d;
      const lanes = g.lanes(de);
      if (!lanes.length) continue;
      g.sig[de] = { ctrl, ph };
      for (const p of lanes) p.stopS = Math.max(0.2, p.len - Math.max(1.2, stop - p.tb));
      ctrl.ap.push({ de, ph });
    }
    if (ctrl.ap.length) g.ctrls.push(ctrl);
  }

  // forbindelseskurver gennem kryds
  const conns = new Map();
  g.connector = (pin, pout) => {
    const key = pin.id * 65536 + pout.id;
    let c = conns.get(key);
    if (c) return c;
    const x0 = pin.ex, z0 = pin.ez, x3 = pout.pts[0], z3 = pout.pts[1];
    const d = Math.hypot(x3 - x0, z3 - z0), k = d * 0.38;
    const x1 = x0 + pin.edx * k, z1 = z0 + pin.edz * k, x2 = x3 - pout.sdx * k, z2 = z3 - pout.sdz * k;
    const N = d < 2 ? 2 : 10, pts = new Float32Array((N + 1) * 2);
    for (let i = 0; i <= N; i++) {
      const t = i / N, u = 1 - t;
      pts[i * 2] = u * u * u * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3;
      pts[i * 2 + 1] = u * u * u * z0 + 3 * u * u * t * z1 + 3 * u * t * t * z2 + t * t * t * z3;
    }
    if (d < 0.05) { pts[2] = x0 + pin.edx * 0.1; pts[3] = z0 + pin.edz * 0.1; pts[4] = pts[2]; pts[5] = pts[3]; }
    c = makePath(pts);
    c.id = pid++; c.pin = pin; c.pout = pout; c.isLane = false;
    const dot = Math.max(-1, Math.min(1, pin.edx * pout.sdx + pin.edz * pout.sdz));
    const ang = Math.acos(dot);
    c.turn = Math.atan2(pin.edx * pout.sdz - pin.edz * pout.sdx, dot); // + = hoejresving
    // ligeud med sideforskydning = baneskift; trafikken glider blødt over i stedet for at foelge det korte knaek
    const sh = (x3 - x0) * -pin.edz + (z3 - z0) * pin.edx;
    c.shift = ang < 0.14 && Math.abs(sh) > 0.8 && Math.abs(sh) < 4.6 ? sh : 0;
    if (ang < 0.2) c.vturn = 40;
    else { const R = d / (2 * Math.sin(ang / 2)); c.vturn = Math.max(3.2, Math.min(13, Math.sqrt(2.0 * R))); }
    conns.set(key, c);
    return c;
  };

  const confl = new Map();
  g.conflict = (c1, c2) => {
    if (c1 === c2) return true;
    if (c1.pin === c2.pin) return false;
    const key = c1.id < c2.id ? c1.id * 1048576 + c2.id : c2.id * 1048576 + c1.id;
    let r = confl.get(key);
    if (r !== undefined) return r;
    r = false;
    const S = 8;
    outer: for (let i = 0; i <= S; i++) {
      pathAt(c1, (c1.len * i) / S, _a);
      for (let j = 0; j <= S; j++) {
        pathAt(c2, (c2.len * j) / S, _b);
        if (Math.hypot(_a.x - _b.x, _a.z - _b.z) < 2.0) { r = true; break outer; }
      }
    }
    confl.set(key, r);
    return r;
  };

  return g;
}

function speedProfile(p) {
  const n = p.n, vp = new Float32Array(n).fill(60);
  for (let i = 1; i < n - 1; i++) {
    const ax = p.pts[i * 2] - p.pts[i * 2 - 2], az = p.pts[i * 2 + 1] - p.pts[i * 2 - 1];
    const bx = p.pts[i * 2 + 2] - p.pts[i * 2], bz = p.pts[i * 2 + 3] - p.pts[i * 2 + 1];
    const la = Math.hypot(ax, az), lb = Math.hypot(bx, bz);
    if (la < 0.01 || lb < 0.01) continue;
    const cos = Math.max(-1, Math.min(1, (ax * bx + az * bz) / (la * lb)));
    const th = Math.acos(cos);
    if (th < 0.03) continue;
    const R = Math.min(la, lb) / (2 * Math.sin(th / 2));
    vp[i] = Math.max(3, Math.sqrt(2.4 * R));
  }
  for (let i = n - 2; i >= 0; i--) vp[i] = Math.min(vp[i], Math.sqrt(vp[i + 1] ** 2 + 2 * 1.8 * (p.cum[i + 1] - p.cum[i])));
  p.vp = vp;
}

const GA = 22, GB = 14, Y = 4, AR = 2;
export const CYCLE = GA + Y + AR + GB + Y + AR;
export function signalStates(ctrl, t) {
  const tt = (t + ctrl.off) % CYCLE;
  let a = 'R', b = 'R';
  if (tt < GA) a = 'G'; else if (tt < GA + Y) a = 'Y'; else if (tt >= CYCLE - 2) a = 'RY';
  const s = GA + Y + AR;
  if (tt >= s && tt < s + GB) b = 'G'; else if (tt >= s + GB && tt < s + GB + Y) b = 'Y'; else if (tt >= s - 2 && tt < s) b = 'RY';
  ctrl.st[0] = a; ctrl.st[1] = b;
}
