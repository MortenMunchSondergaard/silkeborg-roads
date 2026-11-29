/**
 * GPS: korteste vej ad vejnettet til et punkt, der vaelges med hoejreklik paa kortet.
 * Ruten foelger ensretningerne, vises paa kortene og giver vejvisning ("Om 150 m: drej til hoejre ad ...").
 */
export class Gps {
  constructor(g, world) {
    this.g = g; this.world = world;
    this.active = false; this.pts = []; this.cum = []; this.turns = []; this.idx = 0; this.offT = 0;
    this.dest = null; this.left = 0; this.instruction = ''; this.arrived = false;
  }

  clear() { this.active = false; this.pts = []; this.turns = []; this.dest = null; this.instruction = ''; }

  /** Saetter et nyt maal. Returnerer false, hvis der ikke kan findes en vej. */
  setDest(x, z, player) {
    const seg = this.world.nearestRoad(x, z);
    if (!seg || seg.edge == null || seg.edge < 0) {
      // ikke en rigtig vej: brug naermeste knudepunkt
      const n = this.nearNodes(x, z, 1)[0];
      if (!n) return false;
      this.dest = { x: n.x, z: n.z, node: n.i };
    } else {
      const e = this.g.edges[seg.edge];
      this.dest = { x, z, edge: e };
    }
    this.dest.name = this.destName(this.dest);
    this.active = this.route(player);
    if (!this.active) this.dest = null;
    return this.active;
  }

  destName(d) {
    if (d.edge && d.edge.n) return d.edge.n;
    const s = this.world.nearestRoad(d.x, d.z);
    return (s && s.name) || '';
  }

  nearNodes(x, z, k) {
    const out = [];
    for (const n of this.g.nodes) {
      if (!n.deg) continue;
      const d = Math.hypot(n.x - x, n.z - z);
      if (out.length < k || d < out[out.length - 1].d) { out.push({ ...n, i: n.i, d }); out.sort((a, b) => a.d - b.d); if (out.length > k) out.pop(); }
    }
    return out;
  }

  /** Dijkstra fra knudepunkterne omkring bilen til maalet. */
  route(player) {
    const g = this.g, N = g.nodes.length, dist = new Float64Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1), via = new Array(N);
    const fx = Math.sin(player.h), fz = -Math.cos(player.h);
    const heap = [];
    const push = (i, d) => { heap.push([d, i]); let c = heap.length - 1; while (c > 0) { const p = (c - 1) >> 1; if (heap[p][0] <= heap[c][0]) break; [heap[p], heap[c]] = [heap[c], heap[p]]; c = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let c = 0; for (;;) { const l = c * 2 + 1, r = l + 1; let m = c; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === c) break; [heap[m], heap[c]] = [heap[c], heap[m]]; c = m; } } return top; };
    // start: de naermeste knudepunkter; dem bag bilen koster lidt ekstra (man skal vende)
    for (const n of this.nearNodes(player.cx, player.cz, 5)) {
      const behind = (n.x - player.cx) * fx + (n.z - player.cz) * fz < 0 ? 60 : 0;
      const d = n.d + behind;
      if (d < dist[n.i]) { dist[n.i] = d; push(n.i, d); }
    }
    // maal: enderne af maalvejen (med resten af vejen) eller et knudepunkt
    const goal = new Map();
    if (this.dest.edge) {
      const e = this.dest.edge;
      goal.set(e.a, Math.hypot(g.nodes[e.a].x - this.dest.x, g.nodes[e.a].z - this.dest.z));
      goal.set(e.b, Math.hypot(g.nodes[e.b].x - this.dest.x, g.nodes[e.b].z - this.dest.z));
    } else goal.set(this.dest.node, 0);
    let best = Infinity, bestNode = -1;
    while (heap.length) {
      const [d, i] = pop();
      if (d > dist[i]) continue;
      if (d >= best) break;
      if (goal.has(i) && d + goal.get(i) < best) { best = d + goal.get(i); bestNode = i; }
      for (const { e, end } of g.nodes[i].edges) {
        if (e.ow && end === 1) continue;                      // ensrettet: kun fra a mod b
        const j = end === 0 ? e.b : e.a, nd = d + e.len;
        if (nd < dist[j]) { dist[j] = nd; prev[j] = i; via[j] = e; push(j, nd); }
      }
    }
    if (bestNode < 0) return false;
    // byg polylinjen fra start til maal
    const chain = [];
    for (let i = bestNode; i >= 0; i = prev[i]) chain.push(i);
    chain.reverse();
    const pts = [player.cx, player.cz], turns = [];
    for (let k = 1; k < chain.length; k++) {
      const e = via[chain[k]], p = e.pts, fwd = e.a === chain[k - 1];
      const n = p.length / 2;
      for (let q = 0; q < n; q++) { const qq = fwd ? q : n - 1 - q; pts.push(p[qq * 2], p[qq * 2 + 1]); }
    }
    if (chain.length === 1) { const s = g.nodes[chain[0]]; pts.push(s.x, s.z); }
    pts.push(this.dest.x, this.dest.z);
    // manoevrer i kryds med mindst tre veje
    for (let k = 1; k < chain.length; k++) {
      const node = g.nodes[chain[k - 1]];
      if (k === 1 || node.deg < 3) continue;
      const ein = via[chain[k - 1]], eout = via[chain[k]];
      const dirOf = (e, fromNode, out) => {
        const p = e.pts, n = p.length / 2, atA = e.a === fromNode;
        const i0 = atA ? 0 : n - 1, i1 = atA ? Math.min(2, n - 1) : Math.max(0, n - 3);
        const dx = p[i1 * 2] - p[i0 * 2], dz = p[i1 * 2 + 1] - p[i0 * 2 + 1];
        return out ? [dx, dz] : [-dx, -dz];
      };
      const a = dirOf(ein, node.i, false), b = dirOf(eout, node.i, true);
      const ang = Math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1]);       // + = hoejre (z peger mod syd)
      const deg = (ang * 180) / Math.PI;
      let txt = Math.abs(deg) < 28 ? 'Fortsæt ligeud' : deg > 0 ? (deg > 120 ? 'Drej skarpt til højre' : 'Drej til højre') : deg < -120 ? 'Drej skarpt til venstre' : 'Drej til venstre';
      if (Math.abs(deg) < 28 && (!eout.n || eout.n === ein.n)) continue;                // ligeud ad samme vej: ingen besked
      if (eout.rb) txt = 'Kør ind i rundkørslen';
      turns.push({ x: node.x, z: node.z, txt, road: eout.n || '' });
    }
    this.pts = pts; this.turns = turns; this.idx = 0; this.offT = 0; this.arrived = false;
    this.cum = [0];
    for (let i = 2; i < pts.length; i += 2) this.cum.push(this.cum[this.cum.length - 1] + Math.hypot(pts[i] - pts[i - 2], pts[i + 1] - pts[i - 1]));
    for (const t of turns) { let bi = 0, bd = 1e9; for (let i = 0; i < pts.length; i += 2) { const d = Math.hypot(pts[i] - t.x, pts[i + 1] - t.z); if (d < bd) { bd = d; bi = i / 2; } } t.at = this.cum[bi]; }
    return true;
  }

  /** Foelger bilen langs ruten: vejvisning, resterende afstand, ny rute hvis man koerer forkert. Returnerer 'arrived' / 'reroute' / ''. */
  update(dt, player) {
    if (!this.active) return '';
    const P = this.pts, n = P.length / 2;
    // naermeste punkt paa ruten, soeg fremad fra sidste position
    let bi = this.idx, bd = 1e9;
    for (let i = Math.max(0, this.idx - 5); i < Math.min(n - 1, this.idx + 200); i++) {
      const ax = P[i * 2], az = P[i * 2 + 1], bx = P[i * 2 + 2], bz = P[i * 2 + 3];
      const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1e-6;
      const t = Math.max(0, Math.min(1, ((player.cx - ax) * dx + (player.cz - az) * dz) / L2));
      const d = Math.hypot(ax + dx * t - player.cx, az + dz * t - player.cz);
      if (d < bd) { bd = d; bi = i; }
    }
    this.idx = bi;
    const done = this.cum[bi] + Math.hypot(player.cx - P[bi * 2], player.cz - P[bi * 2 + 1]);
    this.left = Math.max(0, this.cum[this.cum.length - 1] - done);
    if (Math.hypot(player.cx - this.dest.x, player.cz - this.dest.z) < 22 || this.left < 15) { this.arrived = true; this.active = false; this.instruction = ''; return 'arrived'; }
    if (bd > 35) { this.offT += dt; if (this.offT > 1.5) { this.offT = 0; return this.route(player) ? 'reroute' : ''; } } else this.offT = 0;
    const nxt = this.turns.find((t) => t.at > done + 3);
    const fmt = (m) => (m >= 1000 ? (m / 1000).toFixed(1).replace('.', ',') + ' km' : Math.max(10, Math.round(m / 10) * 10) + ' m');
    if (nxt && nxt.at - done < 1500) this.instruction = 'Om ' + fmt(nxt.at - done) + ': ' + nxt.txt.toLowerCase() + (nxt.road ? ' ad ' + nxt.road : '');
    else this.instruction = 'Følg vejen' + (this.dest.name ? ' mod ' + this.dest.name : '') + ' · ' + fmt(this.left);
    this.leftText = 'GPS: ' + fmt(this.left) + ' tilbage';
    return '';
  }
}
