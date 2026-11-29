import * as THREE from 'three';
import { C, MB, mulberry, clean, makePath, pathAt, offsetPts, subPts, pointInPoly, mergeColored, SNOW, snowUp, snowAll } from './geo.js';
import { signalStates } from './graph.js';
import { buildTrack } from './track.js';
import { SCHOOL, schoolRoof, schoolYard } from './school.js';
import { ROOF_COLORS, roofTone, wallTone, SPECIAL, HEDGE } from './christiansvej.js';

const COL = { road: '#3e4044', minor: '#5a5c60', paved: '#b7a88f', side: '#9d9d9a', mark: '#eeeeea', rail: '#6b6259', steel: '#26262a' };
const WALLS = ['#b5533c', '#a84f3b', '#c9a36a', '#d6b77f', '#e8e0d0', '#ded3bd', '#a8a29a', '#8f4a3a', '#cdbfae', '#b9674a', '#e4d9c6'];
const ROOFS = ['#8a3b2e', '#93422f', '#3a3a3f', '#4a4648', '#6d3a30', '#7c3427'];
const DARK_ROOFS = ['#3a3c40', '#2f3134', '#45474b', '#4d4a48', '#38383b'], RED_ROOFS = ['#9a4a30', '#a85534', '#8a3b2e', '#b05a38'];
const HOUSE_WALLS = ['#c9a45f', '#d2b06c', '#b5533c', '#a84f3b', '#9a4a36', '#e8e2d4', '#ddd5c4', '#c9a45f', '#8f8a82'];
export const LIFT = 0.2;      // vejbanens hoejde over terraenet

const _o = {}, _o2 = {};

const FLAT_MATS = [];
function flatMesh(mb, order) {
  const mat = snowAll(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), 0.8);
  const m = new THREE.Mesh(mb.geometry(), mat);
  m.renderOrder = order; m.receiveShadow = true; m.frustumCulled = false;
  FLAT_MATS.push(mat);
  return m;
}

function windowTexture() {
  // ét facadefelt (ca. 3,4 x 3 m): murvaerk med skifter og et sprossevindue med karm, saalbaenk og stik
  const S = 256, cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const x = cv.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, S, S);
  // mursten: svage fuger, forskudt i hvert andet skifte, og enkelte moerkere sten
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let r = 0; r < 16; r++) {
    const y = r * 16, off = r % 2 ? 16 : 0;
    for (let c = -1; c < 8; c++) {
      const bx = c * 32 + off;
      if (bx < 16 && y > 232) continue;                           // hjoernet bruges som ensfarvet flade til sokkel og tag
      const d = rnd();
      if (d < 0.3) { x.fillStyle = 'rgba(0,0,0,' + (0.03 + d * 0.22).toFixed(3) + ')'; x.fillRect(bx + 1, y + 1, 30, 14); }
      x.fillStyle = 'rgba(0,0,0,0.13)'; x.fillRect(bx, y, 1, 16);
    }
    if (y < 232) { x.fillStyle = 'rgba(0,0,0,0.13)'; x.fillRect(0, y, S, 1); } else { x.fillStyle = 'rgba(0,0,0,0.13)'; x.fillRect(16, y, S - 16, 1); }
  }
  // vindue
  const wx = 82, wy = 52, ww = 92, wh = 132;
  x.fillStyle = '#c9c9c9'; x.fillRect(wx - 6, wy - 12, ww + 12, 12);            // stik over vinduet
  x.fillStyle = '#f4f4f2'; x.fillRect(wx - 4, wy - 4, ww + 8, wh + 8);           // karm
  const g = x.createLinearGradient(0, wy, 0, wy + wh);
  g.addColorStop(0, '#7d93ad'); g.addColorStop(0.45, '#465a72'); g.addColorStop(1, '#2c3a4c');
  x.fillStyle = g; x.fillRect(wx, wy, ww, wh);
  x.fillStyle = 'rgba(255,255,255,0.16)'; x.beginPath(); x.moveTo(wx, wy + 60); x.lineTo(wx + 60, wy); x.lineTo(wx + 84, wy); x.lineTo(wx, wy + 84); x.fill();   // genskin
  x.fillStyle = '#f4f4f2'; x.fillRect(wx + ww / 2 - 2, wy, 4, wh); x.fillRect(wx, wy + 42, ww, 4);   // sprosser
  x.fillStyle = '#b9b9b6'; x.fillRect(wx - 10, wy + wh + 4, ww + 20, 7);          // saalbaenk
  x.fillStyle = 'rgba(0,0,0,0.18)'; x.fillRect(wx - 10, wy + wh + 11, ww + 20, 3);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function buildWorld(map, g, scene, terrain) {
  const rng = mulberry(52);
  const world = { g, map, terrain };

  // ------------------------------------------------------------ vej-opslag (gitter)
  const CELL = 25, grid = new Map();
  const key = (cx, cz) => (cx + 2048) * 4096 + (cz + 2048);
  function addSegs(pts, hw, edge, name, kind, rail = false) {
    for (let i = 0; i + 3 < pts.length; i += 2) {
      const s = { x1: pts[i], z1: pts[i + 1], x2: pts[i + 2], z2: pts[i + 3], hw, edge, name, kind, rail };
      const pad = hw + 3;
      const cx0 = Math.floor((Math.min(s.x1, s.x2) - pad) / CELL), cx1 = Math.floor((Math.max(s.x1, s.x2) + pad) / CELL);
      const cz0 = Math.floor((Math.min(s.z1, s.z2) - pad) / CELL), cz1 = Math.floor((Math.max(s.z1, s.z2) + pad) / CELL);
      for (let cx = cx0; cx <= cx1; cx++) for (let cz = cz0; cz <= cz1; cz++) {
        const k = key(cx, cz);
        let a = grid.get(k);
        if (!a) grid.set(k, (a = []));
        a.push(s);
      }
    }
  }
  for (const e of g.edges) addSegs(e.pts, e.w / 2, e.i, e.n, 'r');
  for (const m of map.minor) addSegs(m.p, m.w / 2, -1, m.n, 'm');
  for (const p of map.paths) addSegs(p.p, p.w / 2, -1, '', 'p');
  for (const r of map.rails) addSegs(r, 2.2, -1, '', 'p', true);      // togskinner: giver turbo
  const raceWays = map.race ? map.race.ways.map((w) => ({ pts: clean(w.p), w: w.w })) : [];
  for (const w of raceWays) addSegs(w.pts, w.w / 2, -1, 'Jyllandsringen', 't');

  /** Naermeste vej. world._over = afstand ud over vejkanten (<=0 betyder paa vejen). */
  world.nearestRoad = (x, z) => {
    const a = grid.get(key(Math.floor(x / CELL), Math.floor(z / CELL)));
    let best = null, bo = 1e9;
    if (a) for (const s of a) {
      const dx = s.x2 - s.x1, dz = s.z2 - s.z1, L2 = dx * dx + dz * dz || 1e-6;
      let t = ((x - s.x1) * dx + (z - s.z1) * dz) / L2;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const d = Math.hypot(x - s.x1 - dx * t, z - s.z1 - dz * t) - s.hw;
      const pen = s.kind === 'r' || s.kind === 't' ? d : d + 0.3;
      if (pen < bo) { bo = pen; best = s; world._over = d; }
    }
    // vendepladserne er ogsaa vej
    if (best && world.turns) for (const [tx, tz] of world.turns) {
      const d = Math.hypot(x - tx, z - tz) - 9.5;
      if (d < world._over) world._over = d;
    }
    return best;
  };

  // ------------------------------------------------------------ vand
  const waters = map.water.map((p) => {
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); z0 = Math.min(z0, p[i + 1]); z1 = Math.max(z1, p[i + 1]); }
    return { p, x0, x1, z0, z1 };
  });
  world.inWater = (x, z) => {
    for (const w of waters) {
      if (x < w.x0 || x > w.x1 || z < w.z0 || z > w.z1) continue;
      if (pointInPoly(x, z, w.p)) {
        for (const isl of map.islands) if (pointInPoly(x, z, isl)) return false;
        return true;
      }
    }
    return false;
  };

  // grusfelter (afkoerselszoner paa banen)
  const sands = (map.race ? map.race.sand : []).map((p) => {
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); z0 = Math.min(z0, p[i + 1]); z1 = Math.max(z1, p[i + 1]); }
    return { p, x0, x1, z0, z1 };
  });
  world.inSand = (x, z) => {
    for (const w of sands) if (x >= w.x0 && x <= w.x1 && z >= w.z0 && z <= w.z1 && pointInPoly(x, z, w.p)) return true;
    return false;
  };

  // ------------------------------------------------------------ terraen
  const minorPts = map.minor.map((m) => ({ pts: clean(m.p), w: m.w, k: m.k }));
  const railPts = map.rails.map((r) => clean(r));
  terrain.flatten([
    ...g.edges.map((e) => ({ pts: e.pts, w: e.w + 4 })),
    ...minorPts.map((m) => ({ pts: m.pts, w: m.w })),
    ...railPts.map((pts) => ({ pts, w: 5 })),
    ...raceWays.map((w) => ({ pts: w.pts, w: w.w + 8 })),
  ]);
  terrain.build(scene);
  const H = (world.H = terrain.H);
  MB.H = H;

  // ------------------------------------------------------------ vejflader (ligger oven paa terraenet)
  const cPaved = C(COL.paved), cMinor = C(COL.minor);
  const mbMinor = new MB();
  for (const m of minorPts) {
    const col = m.k === 'p' ? cPaved : cMinor;
    mbMinor.ribbon(m.pts, m.w, col, LIFT - 0.06);
    mbMinor.disc(m.pts[0], m.pts[1], m.w / 2, col, LIFT - 0.06, 8);
    mbMinor.disc(m.pts[m.pts.length - 2], m.pts[m.pts.length - 1], m.w / 2, col, LIFT - 0.06, 8);
  }
  scene.add(flatMesh(mbMinor, 5));

  const nodeR = (n) => (n.deg >= 3 ? n.maxW / 2 : n.minW / 2);
  // vendepladser med graesoe for enden af Christiansvejs blinde veje, som paa satellitbilledet
  const turns = [];
  for (const n of g.nodes) {
    if (n.deg !== 1 || !n.edges.length) continue;
    const o = n.edges[0], e = o.e;
    if (e.n !== 'Christiansvej') continue;
    const P = e.pts, L = P.length;
    const [ex, ez, qx, qz] = o.end === 0 ? [P[0], P[1], P[2], P[3]] : [P[L - 2], P[L - 1], P[L - 4], P[L - 3]];
    const d = Math.hypot(ex - qx, ez - qz) || 1;
    turns.push([ex + ((ex - qx) / d) * 5, ez + ((ez - qz) / d) * 5]);
  }
  const mbSide = new MB(), cSide = C(COL.side);
  for (const e of g.edges) if (!e.br) mbSide.ribbon(e.pts, e.w + 4.2, cSide, LIFT - 0.04);
  for (const n of g.nodes) if (n.deg) mbSide.disc(n.x, n.z, nodeR(n) + 2.1, cSide, LIFT - 0.04);
  for (const [x, z] of turns) mbSide.disc(x, z, 11.5, cSide, LIFT - 0.04, 20);
  scene.add(flatMesh(mbSide, 6));

  const mbRoad = new MB(), cRoad = C(COL.road);
  for (const e of g.edges) mbRoad.ribbon(e.pts, e.w, cRoad, LIFT);
  for (const n of g.nodes) if (n.deg) mbRoad.disc(n.x, n.z, nodeR(n) * (n.deg >= 3 ? 1.08 : 1), cRoad, LIFT);
  for (const [x, z] of turns) mbRoad.disc(x, z, 9.5, cRoad, LIFT, 20);
  scene.add(flatMesh(mbRoad, 7));
  const mbIsle = new MB(), cIsle = C('#6f9a4a');
  for (const [x, z] of turns) mbIsle.disc(x, z, 4.2, cIsle, LIFT + 0.03, 16);
  scene.add(flatMesh(mbIsle, 8));
  world.turns = turns;

  const mbRail = new MB(), cRail = C(COL.rail), cSteel = C(COL.steel);
  for (const pts of railPts) {
    mbRail.ribbon(pts, 3.2, cRail, LIFT);
    mbRail.ribbon(offsetPts(pts, -0.72), 0.14, cSteel, LIFT + 0.02);
    mbRail.ribbon(offsetPts(pts, 0.72), 0.14, cSteel, LIFT + 0.02);
  }
  scene.add(flatMesh(mbRail, 8));

  // ------------------------------------------------------------ afmaerkning
  const mbMark = new MB(), cMark = C(COL.mark), MY = LIFT + 0.02;
  function dashes(path, s0, s1, on, gap, w) {
    for (let s = s0; s + on <= s1; s += on + gap) {
      pathAt(path, s, _o); pathAt(path, s + on, _o2);
      const nx = -_o.dz * w / 2, nz = _o.dx * w / 2;
      mbMark.quad(_o.x - nx, _o.z - nz, _o2.x - nx, _o2.z - nz, _o2.x + nx, _o2.z + nz, _o.x + nx, _o.z + nz, cMark, MY);
    }
  }
  for (const e of g.edges) {
    if (!e.mk || e.nl < 2 || e.len < 14) continue;
    const ta = Math.min(g.nodes[e.a].r, e.len * 0.4) + 1, tb = Math.min(g.nodes[e.b].r, e.len * 0.4) + 1;
    for (let k = 1; k < e.nl; k++) {
      const p = makePath(offsetPts(e.pts, -e.w / 2 + k * e.lw));
      if (k === e.lb && e.nl >= 3) mbMark.ribbon(subPts(p, ta, p.len - tb), 0.16, cMark, MY);
      else if (k === e.lb) dashes(p, ta, p.len - tb, 2.5, 5, 0.12);
      else dashes(p, ta, p.len - tb, 2.5, 2.5, 0.12);
    }
  }
  // stoplinjer og hajtaender
  for (const e of g.edges) for (let d = 0; d < 2; d++) {
    const lanes = e.lanes[d];
    if (!lanes.length) continue;
    const de = e.i * 2 + d;
    if (g.sig[de]) {
      const a = lanes[0], b = lanes[lanes.length - 1], h = e.lw / 2;
      pathAt(a, a.stopS + 0.5, _o, a.n); pathAt(b, b.stopS + 0.5, _o2, b.n);
      const rx = -_o.dz, rz = _o.dx, fx = _o.dx * 0.45, fz = _o.dz * 0.45;
      const lx = _o.x - rx * h, lz = _o.z - rz * h, qx = _o2.x + rx * h, qz = _o2.z + rz * h;
      mbMark.quad(lx, lz, qx, qz, qx + fx, qz + fz, lx + fx, lz + fz, cMark, MY);
    } else if (d === 0 ? e.yb : e.ya) {
      for (const p of lanes) {
        pathAt(p, p.len - 0.3, _o, p.n);
        const rx = -_o.dz, rz = _o.dx, n = 4, tw = e.lw / n;
        for (let i = 0; i < n; i++) {
          const c = -e.lw / 2 + (i + 0.5) * tw;
          const bx = _o.x + rx * c, bz = _o.z + rz * c;
          mbMark.tri3(bx - rx * tw * 0.38, bz - rz * tw * 0.38, bx + rx * tw * 0.38, bz + rz * tw * 0.38, bx - _o.dx * 0.7, bz - _o.dz * 0.7, cMark, MY);
        }
      }
    }
  }
  // fodgaengerfelter
  for (const [x, z, dx, dz, w] of map.cross) {
    const rx = -dz, rz = dx, n = Math.max(3, Math.floor(w / 1.0));
    for (let i = 0; i < n; i++) {
      const c = -w / 2 + (i + 0.5) * (w / n);
      const cx = x + rx * c, cz = z + rz * c, hx = rx * 0.25, hz = rz * 0.25, fx = dx * 1.6, fz = dz * 1.6;
      mbMark.quad(cx - hx - fx, cz - hz - fz, cx - hx + fx, cz - hz + fz, cx + hx + fx, cz + hz + fz, cx + hx - fx, cz + hz - fz, cMark, MY);
    }
  }
  scene.add(flatMesh(mbMark, 9));

  // ------------------------------------------------------------ bygninger (delt i felter paa 400 m)
  const segs = [];
  const BC = 16, bgrid = new Map(), built = new Set();
  const bchunks = new Map();
  let school = null;
  const cGab = C(SCHOOL.gable), sheds = [];
  let bIdx = -1;
  for (const b of map.buildings) {
    bIdx++;
    const p = b.p, n = p.length / 2;
    if (n < 3) continue;
    const ck = Math.floor(p[0] / 400) + ',' + Math.floor(p[1] / 400);
    let B = bchunks.get(ck);
    if (!B) bchunks.set(ck, (B = { pos: [], nor: [], col: [], uv: [], idx: [], vc: 0 }));
    let A = 0, lo = 1e9, hi = -1e9;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      A += p[i * 2] * -p[j * 2 + 1] - p[j * 2] * -p[i * 2 + 1];
      const hh = H(p[i * 2], p[i * 2 + 1]);
      if (hh < lo) lo = hh; if (hh > hi) hi = hh;
    }
    const ord = [];
    for (let i = 0; i < n; i++) ord.push(A > 0 ? i : n - 1 - i);
    const y0 = lo - 0.4, h = b.h, y1 = hi + h, windows = b.a >= 45 && h > 2.8;
    let wc = C(windows ? WALLS[Math.floor(rng() * WALLS.length)] : '#8c8a84');
    let rc = C(b.a > 900 ? '#5c5f63' : ROOFS[Math.floor(rng() * ROOFS.length)]);
    let campus = false, shed = false;
    // Voel og kvarteret om Soelystskolen: farver sat efter luftfotos (mest moerke tage, en del roede tegltage)
    {
      const dSol = Math.hypot(p[0] - 922, p[1] + 1490), dVoel = Math.hypot(p[0] - map.voel[0], p[1] - map.voel[1]);
      const sS = p[0] * 0.8572 + p[1] * 0.515, tS = -p[0] * 0.515 + p[1] * 0.8572;             // skolens akser (31 grader)
      campus = b.a < 900 && tS > -1700 && tS < -1655 && sS > -60 && sS < 175;
      if (campus && b.a < 50 && b.h <= 2.6) { shed = true; sheds.push(p); }                       // aabne cykelskure: tegnes i school.js
      if (b.a > 5000 && dSol < 230) { wc = C(SCHOOL.wall); rc = C(SCHOOL.gable); school = { p, y1 }; }      // Soelystskolen: lyse facader; tagene bygges i school.js
      else if (campus) { wc = C(SCHOOL.wall); rc = C(SCHOOL.roof); }                            // skolens mindre bygninger: samme stil
      else if (/Kirke/.test(b.n)) { wc = C('#efece4'); rc = C('#9a4a30'); }                          // hvidkalket kirke med roedt tag
      else if (b.n === 'Voelhallen') { wc = C('#cfc9bd'); rc = C('#3f4246'); }
      else if ((dSol < 650 || dVoel < 1300) && b.a < 900) {
        const r = rng();
        rc = C(r < 0.72 ? DARK_ROOFS[Math.floor(r * 97) % DARK_ROOFS.length] : RED_ROOFS[Math.floor(r * 97) % RED_ROOFS.length]);
        if (windows) wc = C(HOUSE_WALLS[Math.floor(rng() * HOUSE_WALLS.length)]);
      }
    }
    if (ROOF_COLORS[bIdx]) { rc = C(roofTone(ROOF_COLORS[bIdx])); if (windows) wc = C(wallTone(bIdx)); }   // Christiansvej: tag efter satellitbilledet
    const sp = SPECIAL[bIdx];
    if (sp) { wc = C(sp.wall); if (sp.roof) rc = C(sp.roof); }
    for (let k = 0; k < n; k++) {
      const i = ord[k], j = ord[(k + 1) % n];
      const ax = p[i * 2], az = p[i * 2 + 1], bx = p[j * 2], bz = p[j * 2 + 1];
      const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz);
      if (L < 0.05) continue;
      const nx = -dz / L, nz = dx / L;
      const nu = windows ? Math.max(1, Math.round(L / 3.4)) : 0, nv = windows ? Math.max(1, Math.round(h / 3.0)) : 0;
      const u0 = windows ? 0 : 0.03, v0 = windows ? 0 : 0.03;
      const sh = 0.86 + 0.14 * Math.abs(nx * 0.6 + nz * 0.8);
      // sokkel fra terraen til gulv, derefter facade med vinduer
      if (!shed) {
        B.pos.push(ax, y0, az, bx, y0, bz, bx, hi, bz, ax, hi, az, ax, hi, az, bx, hi, bz, bx, y1, bz, ax, y1, az);
        B.uv.push(0.03, 0.03, 0.03, 0.03, 0.03, 0.03, 0.03, 0.03, u0, v0, u0 + nu, v0, u0 + nu, v0 + nv, u0, v0 + nv);
        for (let q = 0; q < 8; q++) { const s2 = q < 4 ? sh * 0.8 : sh; B.nor.push(nx, 0, nz); B.col.push(wc[0] * s2, wc[1] * s2, wc[2] * s2); }
        B.idx.push(B.vc, B.vc + 1, B.vc + 2, B.vc, B.vc + 2, B.vc + 3, B.vc + 4, B.vc + 5, B.vc + 6, B.vc + 4, B.vc + 6, B.vc + 7);
        B.vc += 8;
        if (sp && sp.fascia) {                     // moerk tagkant oeverst paa facaden
          const fc = C(sp.fascia), ox = nx * 0.04, oz = nz * 0.04, f0 = y1 - 0.38, f1 = y1 + 0.12;
          B.pos.push(ax + ox, f0, az + oz, bx + ox, f0, bz + oz, bx + ox, f1, bz + oz, ax + ox, f1, az + oz);
          B.uv.push(0.03, 0.03, 0.03, 0.03, 0.03, 0.03, 0.03, 0.03);
          for (let q = 0; q < 4; q++) { B.nor.push(nx, 0, nz); B.col.push(fc[0], fc[1], fc[2]); }
          B.idx.push(B.vc, B.vc + 1, B.vc + 2, B.vc, B.vc + 2, B.vc + 3);
          B.vc += 4;
        }
      }
      const si = segs.length;
      segs.push(ax, az, bx, bz);
      const cx0 = Math.floor(Math.min(ax, bx) / BC), cx1 = Math.floor(Math.max(ax, bx) / BC);
      const cz0 = Math.floor(Math.min(az, bz) / BC), cz1 = Math.floor(Math.max(az, bz) / BC);
      for (let cx = cx0; cx <= cx1; cx++) for (let cz = cz0; cz <= cz1; cz++) {
        const kk = key(cx, cz);
        let a = bgrid.get(kk);
        if (!a) bgrid.set(kk, (a = []));
        a.push(si);
      }
    }
    // groft raster over bebyggede felter (bruges naar der plantes traeer)
    let bx0 = 1e9, bx1 = -1e9, bz0 = 1e9, bz1 = -1e9;
    for (let i = 0; i < p.length; i += 2) { bx0 = Math.min(bx0, p[i]); bx1 = Math.max(bx1, p[i]); bz0 = Math.min(bz0, p[i + 1]); bz1 = Math.max(bz1, p[i + 1]); }
    for (let cx = Math.floor(bx0 / 4); cx <= Math.floor(bx1 / 4); cx++) for (let cz = Math.floor(bz0 / 4); cz <= Math.floor(bz1 / 4); cz++) {
      if (pointInPoly(cx * 4 + 2, cz * 4 + 2, p)) built.add(key(cx, cz));
    }

    // tag: saddeltag/valmtag paa almindelige huse, fladt tag paa store og hoeje bygninger
    let pitched = !shed && !(sp && sp.flat) && !b.f && b.a < 900 && b.a >= 30 && n <= 14 && h < 13;
    if (pitched) {
      let ax0 = 1, az0 = 0, best = 0;
      for (let k = 0; k < n; k++) {
        const i = ord[k], j = ord[(k + 1) % n], dx = p[j * 2] - p[i * 2], dz = p[j * 2 + 1] - p[i * 2 + 1], L = Math.hypot(dx, dz);
        if (L > best) { best = L; ax0 = dx / L; az0 = dz / L; }
      }
      let s0 = 1e9, s1 = -1e9, t0 = 1e9, t1 = -1e9;
      for (let i = 0; i < n; i++) {
        const s = p[i * 2] * ax0 + p[i * 2 + 1] * az0, t = -p[i * 2] * az0 + p[i * 2 + 1] * ax0;
        s0 = Math.min(s0, s); s1 = Math.max(s1, s); t0 = Math.min(t0, t); t1 = Math.max(t1, t);
      }
      let wid = t1 - t0, len = s1 - s0;
      if (wid > len) { const tmp = ax0; ax0 = -az0; az0 = tmp; [s0, s1, t0, t1] = [t0, t1, -s1, -s0]; wid = t1 - t0; len = s1 - s0; }
      if (wid < 3 || b.a < wid * len * 0.55) pitched = false;
      else {
        const inset = campus ? 0 : Math.min(wid * 0.3, len * 0.3), tm = (t0 + t1) / 2, ra = s0 + inset, rb = Math.max(ra, s1 - inset);
        const rh = Math.min(4.6, Math.max(1.3, wid * 0.32)), ry = y1 + rh;
        const ridge = (x, z) => { const s = Math.min(rb, Math.max(ra, x * ax0 + z * az0)); return [s * ax0 - tm * az0, s * az0 + tm * ax0]; };
        const tri = (x1, yy1, z1, x2, yy2, z2, x3, yy3, z3) => {
          let nx = (yy2 - yy1) * (z3 - z1) - (z2 - z1) * (yy3 - yy1), ny = (z2 - z1) * (x3 - x1) - (x2 - x1) * (z3 - z1), nz = (x2 - x1) * (yy3 - yy1) - (yy2 - yy1) * (x3 - x1);
          const L = Math.hypot(nx, ny, nz);
          if (L < 1e-6) return;
          nx /= L; ny /= L; nz /= L;
          const flip = ny < 0;
          if (flip) { nx = -nx; ny = -ny; nz = -nz; }
          const sh = 0.8 + 0.2 * Math.max(0, nx * -0.45 + ny * 0.8 + nz * 0.35);
          B.pos.push(x1, yy1, z1, x2, yy2, z2, x3, yy3, z3);
          const tc = campus && Math.abs(ny) < 0.2 ? cGab : rc;           // gavle i graa plader
          for (let q = 0; q < 3; q++) { B.nor.push(nx, ny, nz); B.col.push(tc[0] * sh, tc[1] * sh, tc[2] * sh); B.uv.push(0.03, 0.03); }
          if (flip) B.idx.push(B.vc, B.vc + 2, B.vc + 1); else B.idx.push(B.vc, B.vc + 1, B.vc + 2);
          B.vc += 3;
        };
        for (let k = 0; k < n; k++) {
          const i = ord[k], j = ord[(k + 1) % n];
          const [rx1, rz1] = ridge(p[i * 2], p[i * 2 + 1]), [rx2, rz2] = ridge(p[j * 2], p[j * 2 + 1]);
          tri(p[i * 2], y1, p[i * 2 + 1], p[j * 2], y1, p[j * 2 + 1], rx2, ry, rz2);
          tri(p[i * 2], y1, p[i * 2 + 1], rx2, ry, rz2, rx1, ry, rz1);
        }
      }
    }
    if (!pitched && !shed) {
      const contour = ord.map((i) => new THREE.Vector2(p[i * 2], -p[i * 2 + 1]));
      let tris = [];
      try { tris = THREE.ShapeUtils.triangulateShape(contour, []); } catch (e) { /* springes over */ }
      for (const i of ord) { B.pos.push(p[i * 2], y1, p[i * 2 + 1]); B.nor.push(0, 1, 0); B.col.push(rc[0], rc[1], rc[2]); B.uv.push(0.03, 0.03); }
      for (const t of tris) B.idx.push(B.vc + t[0], B.vc + t[1], B.vc + t[2]);
      B.vc += n;
    }
  }
  const bmat = snowUp(new THREE.MeshLambertMaterial({ vertexColors: true, map: windowTexture() }));
  for (const B of bchunks.values()) {
    const bg = new THREE.BufferGeometry();
    bg.setAttribute('position', new THREE.Float32BufferAttribute(B.pos, 3));
    bg.setAttribute('normal', new THREE.Float32BufferAttribute(B.nor, 3));
    bg.setAttribute('color', new THREE.Float32BufferAttribute(B.col, 3));
    bg.setAttribute('uv', new THREE.Float32BufferAttribute(B.uv, 2));
    bg.setIndex(B.idx);
    bg.computeBoundingSphere();
    const bm = new THREE.Mesh(bg, bmat);
    bm.castShadow = true; bm.receiveShadow = true; bm.renderOrder = 20;
    scene.add(bm);
  }

  const addWall = (ax, az, bx, bz) => {
    const si = segs.length;
    segs.push(ax, az, bx, bz);
    const cx0 = Math.floor(Math.min(ax, bx) / BC), cx1 = Math.floor(Math.max(ax, bx) / BC), cz0 = Math.floor(Math.min(az, bz) / BC), cz1 = Math.floor(Math.max(az, bz) / BC);
    for (let cx = cx0; cx <= cx1; cx++) for (let cz = cz0; cz <= cz1; cz++) {
      const kk = key(cx, cz);
      let a = bgrid.get(kk);
      if (!a) bgrid.set(kk, (a = []));
      a.push(si);
    }
  };
  // Christiansvej: indkoersel i lys belaegning fra hvert hus ud til vejen
  {
    const mbDrive = new MB(), cDrive = C('#bdbdc0'), hedges = [];
    map.buildings.forEach((b, i) => {
      if (!ROOF_COLORS[i] || b.a > 450 || b.a < 60) return;
      const p = b.p, n = p.length / 2;
      let cx = 0, cz = 0;
      for (let k = 0; k < n; k++) { cx += p[k * 2]; cz += p[k * 2 + 1]; }
      cx /= n; cz /= n;
      const s = world.nearestRoad(cx, cz);
      if (!s || s.kind === 'p') return;
      const dx = s.x2 - s.x1, dz = s.z2 - s.z1, L2 = dx * dx + dz * dz || 1e-6;
      const t = Math.max(0, Math.min(1, ((cx - s.x1) * dx + (cz - s.z1) * dz) / L2)), rx = s.x1 + dx * t, rz = s.z1 + dz * t;
      // husets naermeste punkt paa vejen
      let qx = cx, qz = cz, qb = 1e9;
      for (let k = 0; k < n; k++) {
        const ax = p[k * 2], az = p[k * 2 + 1], bx = p[((k + 1) % n) * 2], bz = p[((k + 1) % n) * 2 + 1];
        const ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez || 1e-6, u = Math.max(0, Math.min(1, ((rx - ax) * ex + (rz - az) * ez) / l2));
        const px = ax + ex * u, pz = az + ez * u, d = Math.hypot(px - rx, pz - rz);
        if (d < qb) { qb = d; qx = px; qz = pz; }
      }
      const L = Math.hypot(rx - qx, rz - qz);
      if (L < 2 || L > 30) return;
      const ux = (rx - qx) / L, uz = (rz - qz) / L, wx = -uz * 1.6, wz = ux * 1.6, ex = rx - ux * s.hw, ez = rz - uz * s.hw;
      mbDrive.quad(qx - wx, qz - wz, ex - wx, ez - wz, ex + wx, ez + wz, qx + wx, qz + wz, cDrive, LIFT - 0.08);
      // boegehaek langs vejen foran grunden, med aabning til indkoerslen
      if (!HEDGE.has(i)) return;
      const sl = Math.sqrt(L2), ax = dx / sl, az = dz / sl, side = (cx - rx) * -az + (cz - rz) * ax > 0 ? 1 : -1;
      const off = s.hw + 2.0, hx = rx + -az * side * off, hz = rz + ax * side * off;
      let u0 = 1e9, u1 = -1e9;
      for (let k = 0; k < n; k++) { const u = (p[k * 2] - rx) * ax + (p[k * 2 + 1] - rz) * az; u0 = Math.min(u0, u); u1 = Math.max(u1, u); }
      u0 -= 3; u1 += 3;
      for (const [a0, a1] of [[u0, -2.4], [2.4, u1]]) {
        if (a1 - a0 < 1) continue;
        const len = a1 - a0, mu = (a0 + a1) / 2, mx = hx + ax * mu, mz = hz + az * mu;
        const gh = new THREE.BoxGeometry(len, 1.5, 0.9);
        gh.rotateY(-Math.atan2(az, ax)); gh.translate(mx, H(mx, mz) + 0.75, mz);
        hedges.push([gh, (i % 3) ? '#55702f' : '#5d7834']);
      }
    });
    scene.add(flatMesh(mbDrive, 5));
    if (hedges.length) {
      const hm = new THREE.Mesh(mergeColored(hedges), snowUp(new THREE.MeshLambertMaterial({ vertexColors: true })));
      hm.castShadow = hm.receiveShadow = true; hm.renderOrder = 20;
      scene.add(hm);
    }
  }
  // Soelystskolen: sadeltage med graa gavle og pladsen mod Gran Allé
  if (school) {
    const sr = schoolRoof(school.p, school.y1, bmat);
    scene.add(sr.mesh, schoolYard(sr.ang, H, addWall, sheds));
  }
  world.track = buildTrack(map, world, scene, { flatMesh, LIFT, H, addWall });

  /** Skubber en cirkel ud af bygningsvaegge. */
  world.collide = (x, z, r, out) => {
    out.px = 0; out.pz = 0; out.hit = false;
    const cx0 = Math.floor((x - r) / BC), cx1 = Math.floor((x + r) / BC), cz0 = Math.floor((z - r) / BC), cz1 = Math.floor((z + r) / BC);
    for (let cx = cx0; cx <= cx1; cx++) for (let cz = cz0; cz <= cz1; cz++) {
      const a = bgrid.get(key(cx, cz));
      if (!a) continue;
      for (const si of a) {
        const x1 = segs[si], z1 = segs[si + 1], dx = segs[si + 2] - x1, dz = segs[si + 3] - z1;
        let t = ((x + out.px - x1) * dx + (z + out.pz - z1) * dz) / (dx * dx + dz * dz);
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const ex = x + out.px - x1 - dx * t, ez = z + out.pz - z1 - dz * t, d = Math.hypot(ex, ez);
        if (d < r && d > 1e-4) { out.px += (ex / d) * (r - d); out.pz += (ez / d) * (r - d); out.hit = true; }
      }
    }
    return out.hit;
  };

  // ------------------------------------------------------------ traeer
  const treePos = [];
  for (let i = 0; i < map.trees.length; i += 2) treePos.push(map.trees[i], map.trees[i + 1], 0.8 + rng() * 0.5);
  for (const a of map.green) {
    if (a.k !== 'forest' && a.k !== 'grass') continue;
    const p = a.p;
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); z0 = Math.min(z0, p[i + 1]); z1 = Math.max(z1, p[i + 1]); }
    const box = (x1 - x0) * (z1 - z0);
    if (a.k === 'grass' && box < 2500) continue;
    const tries = Math.min(2200, Math.floor(box / (a.k === 'forest' ? 120 : 900)));
    for (let t = 0; t < tries && treePos.length < 3 * 64000; t++) {
      const x = x0 + rng() * (x1 - x0), z = z0 + rng() * (z1 - z0);
      if (x < -4300 || x > 14300 || z < -8300 || z > 4500) continue;
      if (!pointInPoly(x, z, p)) continue;
      if (world.nearestRoad(x, z) && world._over < 2.5) continue;
      if (world.inSand(x, z)) continue;
      treePos.push(x, z, a.k === 'forest' ? 1.0 + rng() * 0.9 : 0.8 + rng() * 0.5);
    }
  }
  // havetraeer og bytraeer paa ubebyggede pletter
  const _cc = {};
  const gardens = [[-1700, -1500, 3500, 2900, 9000], [map.voel[0] - 800, map.voel[1] - 700, 1600, 1400, 3500], [-1900, -4300, 5200, 2800, 13000]];
  for (const [gx, gz, gw, gh, gn] of gardens) for (let t = 0; t < gn; t++) {
    const x = gx + rng() * gw, z = gz + rng() * gh;
    if (built.has(key(Math.floor(x / 4), Math.floor(z / 4)))) continue;
    if (world.collide(x, z, 3.2, _cc)) continue;
    if (world.nearestRoad(x, z) && world._over < 3.5) continue;
    if (world.inWater(x, z)) continue;
    treePos.push(x, z, 0.65 + rng() * 0.55);
  }
  const trunk = new THREE.CylinderGeometry(0.18, 0.26, 2.8, 5, 1, true).translate(0, 1.0, 0);
  const crown = new THREE.IcosahedronGeometry(2.1, 0).scale(1, 1.25, 1).translate(0, 4.4, 0);
  const tgeo = mergeColored([[trunk, '#5a4632'], [crown, '#4f8a3c']]);
  const tmat = snowUp(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  const dummy = new THREE.Object3D(), tc = new THREE.Color();
  const tcells = new Map();
  for (let i = 0; i < treePos.length / 3; i++) {
    const k = Math.floor(treePos[i * 3] / 600) + ',' + Math.floor(treePos[i * 3 + 1] / 600);
    let a = tcells.get(k);
    if (!a) tcells.set(k, (a = []));
    a.push(i);
  }
  for (const ids of tcells.values()) {
    const tmesh = new THREE.InstancedMesh(tgeo, tmat, ids.length);
    ids.forEach((i, j) => {
      const s = treePos[i * 3 + 2];
      dummy.position.set(treePos[i * 3], H(treePos[i * 3], treePos[i * 3 + 1]), treePos[i * 3 + 1]);
      dummy.rotation.set(0, rng() * 6.28, 0);
      dummy.scale.set(s, s * (0.9 + rng() * 0.3), s);
      dummy.updateMatrix();
      tmesh.setMatrixAt(j, dummy.matrix);
      tc.setHSL(0.27 + rng() * 0.06, 0.25 + rng() * 0.3, 0.72 + rng() * 0.28);
      tmesh.setColorAt(j, tc);
    });
    tmesh.computeBoundingSphere();
    tmesh.castShadow = true; tmesh.renderOrder = 20;
    scene.add(tmesh);
  }
  world.treeCount = treePos.length / 3;

  // ------------------------------------------------------------ raekvaerk paa broer og hvor vejen loeber helt ud til vandet
  {
    const rail = [];
    for (const e of g.edges) {
      // daemning: vand taet paa begge sider af vejen (som Viborgbroen over Langsoeen)
      const oL = offsetPts(e.pts, -(e.w / 2 + 15)), oR = offsetPts(e.pts, e.w / 2 + 15);
      for (const sd of [-1, 1]) {
        const inn = offsetPts(e.pts, sd * (e.w / 2 + 2.0));
        for (let i = 0; i + 3 < inn.length; i += 2) {
          const ax = inn[i], az = inn[i + 1], bx = inn[i + 2], bz = inn[i + 3], L = Math.hypot(bx - ax, bz - az);
          if (L < 0.5 || L > 80) continue;
          if (!e.br && !(world.inWater((oL[i] + oL[i + 2]) / 2, (oL[i + 1] + oL[i + 3]) / 2) && world.inWater((oR[i] + oR[i + 2]) / 2, (oR[i + 1] + oR[i + 3]) / 2))) continue;
          const cx = (ax + bx) / 2, cz = (az + bz) / 2, y = (H(ax, az) + H(bx, bz)) / 2 + LIFT, ry = Math.atan2(bx - ax, bz - az);
          rail.push([new THREE.BoxGeometry(0.1, 0.1, L).rotateY(ry).translate(cx, y + 1.05, cz), '#c9ced3']);
          rail.push([new THREE.BoxGeometry(0.07, 0.07, L).rotateY(ry).translate(cx, y + 0.6, cz), '#c9ced3']);
          rail.push([new THREE.BoxGeometry(0.28, 0.22, L).rotateY(ry).translate(cx, y + 0.11, cz), '#9a9d9f']);
          for (let d = 0; d < L; d += 2.5) rail.push([new THREE.BoxGeometry(0.1, 1.05, 0.1).translate(ax + ((bx - ax) * d) / L, y + 0.52, az + ((bz - az) * d) / L), '#aeb4ba']);
        }
      }
    }
    if (rail.length) {
      const rm = new THREE.Mesh(mergeColored(rail), new THREE.MeshLambertMaterial({ vertexColors: true }));
      rm.frustumCulled = false; rm.renderOrder = 20; scene.add(rm);
      world.railCount = rail.length;
    }
  }

  // ------------------------------------------------------------ lyssignaler
  const poleParts = [], heads = [];
  const addHead = (ctrl, ph, x, z, dx, dz) => {
    const y = H(x, z) + LIFT, ry = Math.atan2(-dx, -dz);
    poleParts.push([new THREE.CylinderGeometry(0.07, 0.07, 3.6, 6).translate(x, y + 1.8, z), '#3b3f42']);
    poleParts.push([new THREE.BoxGeometry(0.42, 1.25, 0.3).rotateY(ry).translate(x, y + 3.1, z), '#16181a']);
    heads.push({ ctrl, ph, x: x - dx * 0.165, y, z: z - dz * 0.165, ry });
  };
  for (const ctrl of g.ctrls) for (const ap of ctrl.ap) {
    const lanes = g.lanes(ap.de), p = lanes[lanes.length - 1], e = p.edge;
    pathAt(p, p.stopS + 0.4, _o, p.n);
    const rx = -_o.dz, rz = _o.dx;
    addHead(ctrl, ap.ph, _o.x + rx * (e.lw / 2 + 1.3), _o.z + rz * (e.lw / 2 + 1.3), _o.dx, _o.dz);
    if (lanes.length >= 2 || e.ow) {           // ekstra signal paa venstre side ved brede tilfarter
      const q = lanes[0];
      pathAt(q, q.stopS + 0.4, _o2, q.n);
      addHead(ctrl, ap.ph, _o2.x - rx * (e.lw / 2 + 1.0), _o2.z - rz * (e.lw / 2 + 1.0), _o.dx, _o.dz);
    }
  }
  if (poleParts.length) {
    const pm = new THREE.Mesh(mergeColored(poleParts), new THREE.MeshLambertMaterial({ vertexColors: true }));
    pm.castShadow = true; pm.frustumCulled = false; pm.renderOrder = 20;
    scene.add(pm);
  }
  const lamps = new THREE.InstancedMesh(new THREE.CircleGeometry(0.155, 14), new THREE.MeshBasicMaterial({ fog: false }), Math.max(1, heads.length * 3));
  lamps.frustumCulled = false; lamps.renderOrder = 21;
  heads.forEach((h, i) => {
    for (let k = 0; k < 3; k++) {
      dummy.position.set(h.x, h.y + 3.48 - k * 0.38, h.z); dummy.rotation.set(0, h.ry, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix();
      lamps.setMatrixAt(i * 3 + k, dummy.matrix);
    }
  });
  scene.add(lamps);
  const ON = [new THREE.Color('#ff2b1c'), new THREE.Color('#ffc31f'), new THREE.Color('#25ff6a')];
  const OFF = [new THREE.Color('#3a0f0c'), new THREE.Color('#3a2c08'), new THREE.Color('#0b3317')];
  world.updateSignals = (t) => {
    for (const c of g.ctrls) signalStates(c, t);
    heads.forEach((h, i) => {
      const st = h.ctrl.st[h.ph];
      if (h.last === st) return;
      h.last = st;
      lamps.setColorAt(i * 3, st === 'R' || st === 'RY' ? ON[0] : OFF[0]);
      lamps.setColorAt(i * 3 + 1, st === 'Y' || st === 'RY' ? ON[1] : OFF[1]);
      lamps.setColorAt(i * 3 + 2, st === 'G' ? ON[2] : OFF[2]);
      lamps.instanceColor.needsUpdate = true;
    });
  };
  world.updateSignals(0);
  world.flatMats = FLAT_MATS; world.snow = SNOW;

  return world;
}
