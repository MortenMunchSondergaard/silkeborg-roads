import * as THREE from 'three';
import { C, MB, clean, makePath, pathAt, offsetPts, densify, pointInPoly, mergeColored } from './geo.js';

const _o = {};
const fmt = (t) => (t == null ? '–:––.–' : Math.floor(t / 60) + ':' + (t % 60 < 10 ? '0' : '') + (t % 60).toFixed(2));

/** Jyllandsringen: asfalt, kantlinjer, kerbs, start/maal, startgitter, pitmur, hegn og omgangstider. */
export function buildTrack(map, world, scene, T) {
  const R = map.race;
  if (!R) return null;
  const { flatMesh, LIFT, H, addWall } = T;
  const asphalt = C('#2c2e31'), white = C('#f2f2ee'), red = C('#c8102e'), dark = C('#17181a');
  const mbA = new MB(), mbM = new MB();
  const ways = R.ways.map((w) => ({ pts: clean(w.p), w: w.w }));

  for (const w of ways) {
    mbA.ribbon(w.pts, w.w, asphalt, LIFT);
    mbA.disc(w.pts[0], w.pts[1], w.w / 2, asphalt, LIFT, 10);
    mbA.disc(w.pts[w.pts.length - 2], w.pts[w.pts.length - 1], w.w / 2, asphalt, LIFT, 10);
  }
  scene.add(flatMesh(mbA, 7));

  // kantlinjer og roed/hvide kerbs i svingene
  const MY = LIFT + 0.02;
  for (const w of ways) {
    if (w.w < 9) continue;
    const d = densify(w.pts, 2.5), n = d.length / 2, path = makePath(d);
    const hd = new Float32Array(n);
    for (let i = 0; i < n - 1; i++) hd[i] = Math.atan2(d[i * 2 + 2] - d[i * 2], -(d[i * 2 + 3] - d[i * 2 + 1]));
    hd[n - 1] = hd[n - 2];
    for (const side of [-1, 1]) {
      mbM.ribbon(offsetPts(d, side * (w.w / 2 - 0.3)), 0.15, white, MY);
      const a = offsetPts(d, side * (w.w / 2 - 0.05)), b = offsetPts(d, side * (w.w / 2 + 1.15));
      for (let i = 0; i < n - 1; i++) {
        const i0 = Math.max(0, i - 5), i1 = Math.min(n - 1, i + 5);
        const dh = Math.atan2(Math.sin(hd[i1] - hd[i0]), Math.cos(hd[i1] - hd[i0]));
        const curv = Math.abs(dh) / Math.max(1, path.cum[i1] - path.cum[i0]);
        if (curv < 1 / 115) continue;
        const mx = (b[i * 2] + b[i * 2 + 2]) / 2, mz = (b[i * 2 + 1] + b[i * 2 + 3]) / 2;
        if (world.nearestRoad(mx, mz) && world._over < -0.2) continue;        // ligger inde paa et andet banestykke
        const col = Math.floor(path.cum[i] / 2.5) % 2 ? red : white;
        mbM.quad(a[i * 2], a[i * 2 + 1], a[i * 2 + 2], a[i * 2 + 3], b[i * 2 + 2], b[i * 2 + 3], b[i * 2], b[i * 2 + 1], col, MY + 0.02);
      }
    }
  }

  // omgangen som lukket sti; start/maal ud for pitmuren
  const lapPts = Array.from(R.lap);
  lapPts.push(lapPts[0], lapPts[1]);
  const lap = makePath(clean(lapPts));
  pathAt(lap, 0.5, _o);
  const sx = _o.x, sz = _o.z, sdx = _o.dx, sdz = _o.dz, rx = -sdz, rz = sdx;
  world.nearestRoad(sx, sz);
  const sw = Math.max(9, ...ways.filter((w) => { let m = 1e9; for (let i = 0; i < w.pts.length; i += 2) m = Math.min(m, Math.hypot(w.pts[i] - sx, w.pts[i + 1] - sz)); return m < 12; }).map((w) => w.w));
  // ternet maallinje
  const sq = 0.55, cols = Math.floor(sw / sq);
  for (let r = 0; r < 2; r++) for (let c = 0; c < cols; c++) {
    const lat = -sw / 2 + (c + 0.5) * (sw / cols), al = (r - 0.5) * sq;
    const cx = sx + rx * lat + sdx * al, cz = sz + rz * lat + sdz * al, hx = rx * sq / 2, hz = rz * sq / 2, fx = sdx * sq / 2, fz = sdz * sq / 2;
    mbM.quad(cx - hx - fx, cz - hz - fz, cx + hx - fx, cz + hz - fz, cx + hx + fx, cz + hz + fz, cx - hx + fx, cz - hz + fz, (r + c) % 2 ? white : dark, MY + 0.02);
  }
  // startgitter: forskudte startbokse bag linjen
  for (let i = 0; i < 16; i++) {
    pathAt(lap, lap.len - 9 - i * 8, _o);
    const lat = i % 2 ? 2.4 : -2.4, gx = _o.x + -_o.dz * lat, gz = _o.z + _o.dx * lat, qx = -_o.dz, qz = _o.dx;
    mbM.quad(gx - qx * 1.3, gz - qz * 1.3, gx + qx * 1.3, gz + qz * 1.3, gx + qx * 1.3 + _o.dx * 0.14, gz + qz * 1.3 + _o.dz * 0.14, gx - qx * 1.3 + _o.dx * 0.14, gz - qz * 1.3 + _o.dz * 0.14, white, MY);
    for (const s of [-1.3, 1.3]) mbM.quad(gx + qx * s - _o.dx * 1.6, gz + qz * s - _o.dz * 1.6, gx + qx * s, gz + qz * s, gx + qx * (s + 0.12) , gz + qz * (s + 0.12), gx + qx * (s + 0.12) - _o.dx * 1.6, gz + qz * (s + 0.12) - _o.dz * 1.6, white, MY);
  }
  scene.add(flatMesh(mbM, 9));

  // startportal med lyssignal
  const parts = [];
  const yaw = Math.atan2(-rz, rx);
  const gy = Math.max(H(sx + rx * (sw / 2 + 1.5), sz + rz * (sw / 2 + 1.5)), H(sx - rx * (sw / 2 + 1.5), sz - rz * (sw / 2 + 1.5))) + LIFT;
  for (const s of [-1, 1]) parts.push([new THREE.BoxGeometry(0.3, 6.4, 0.3).translate(sx + rx * s * (sw / 2 + 1.5), gy + 3.2, sz + rz * s * (sw / 2 + 1.5)), '#2a2d31']);
  parts.push([new THREE.BoxGeometry(sw + 3.3, 0.5, 0.4).rotateY(yaw).translate(sx, gy + 6.3, sz), '#2a2d31']);
  parts.push([new THREE.BoxGeometry(3.4, 0.8, 0.5).rotateY(yaw).translate(sx, gy + 5.6, sz), '#0c0d0e']);
  for (let i = 0; i < 5; i++) parts.push([new THREE.SphereGeometry(0.17, 8, 6).translate(sx + rx * (i - 2) * 0.62 - sdx * 0.28, gy + 5.6, sz + rz * (i - 2) * 0.62 - sdz * 0.28), '#5a0d0d']);

  // pitmur og hegn (med aabninger hvor veje og bane gaar igennem)
  const wallPos = [], wallCol = [], fencePos = [];
  const cw = C('#b9b9b2');
  for (const b of R.barriers) {
    const d = densify(clean(b.p), 3), wall = b.k === 'wall', h = wall ? 1.05 : 2.3;
    for (let i = 0; i + 3 < d.length; i += 2) {
      const ax = d[i], az = d[i + 1], bx = d[i + 2], bz = d[i + 3], mx = (ax + bx) / 2, mz = (az + bz) / 2;
      if (world.nearestRoad(mx, mz) && world._over < 1.3) continue;
      const ya = H(ax, az) + LIFT - 0.2, yb = H(bx, bz) + LIFT - 0.2;
      const arr = wall ? wallPos : fencePos;
      arr.push(ax, ya, az, bx, yb, bz, bx, yb + h, bz, ax, ya, az, bx, yb + h, bz, ax, ya + h, az);
      if (wall) for (let q = 0; q < 6; q++) wallCol.push(cw[0], cw[1], cw[2]);
      else if ((i / 2) % 2 === 0) parts.push([new THREE.BoxGeometry(0.08, h, 0.08).translate(ax, ya + h / 2, az), '#555a60']);
      addWall(ax, az, bx, bz);
    }
  }
  const mkQuads = (pos, mat, col) => {
    if (!pos.length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    if (col) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat);
    m.renderOrder = 22; m.frustumCulled = false; m.castShadow = !!col;
    scene.add(m);
  };
  mkQuads(wallPos, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), wallCol);
  mkQuads(fencePos, new THREE.MeshLambertMaterial({ color: '#3b4046', side: THREE.DoubleSide, transparent: true, opacity: 0.28, depthWrite: false }));
  const pm = new THREE.Mesh(mergeColored(parts), new THREE.MeshLambertMaterial({ vertexColors: true }));
  pm.castShadow = true; pm.frustumCulled = false; pm.renderOrder = 20;
  scene.add(pm);

  // ---------------------------------------------------------------- omgangstider
  let best = null;
  try { const v = parseFloat(localStorage.getItem('jyllandsringen-best')); if (v > 20) best = v; } catch (e) { /* ingen lagring */ }
  const st = { s: 0, timing: false, t: 0, last: null, best, laps: 0, cp: 0, off: 0, invalid: false, near: false, text: '' };
  const cxm = sx, czm = sz;
  function locate(x, z, from, span) {
    let bs = 0, bd = 1e9;
    for (let k = -30; k <= span; k += 2) {
      let s = from + k;
      s = ((s % lap.len) + lap.len) % lap.len;
      pathAt(lap, s, _o);
      const dd = Math.hypot(_o.x - x, _o.z - z);
      if (dd < bd) { bd = dd; bs = s; }
    }
    return [bs, bd];
  }
  const track = {
    lap, len: lap.len, state: st,
    dist(x, z) { return locate(x, z, 0, lap.len)[1]; },
    /** Position og retning paa banen naermest (x, z). */
    nearest(x, z) { const [s] = locate(x, z, 0, lap.len); pathAt(lap, s, _o); return { x: _o.x, z: _o.z, h: Math.atan2(_o.dx, -_o.dz) }; },
    /** Startboks forrest paa gitteret. */
    grid() { pathAt(lap, lap.len - 9, _o); return { x: _o.x + _o.dz * 2.4, z: _o.z - _o.dx * 2.4, h: Math.atan2(_o.dx, -_o.dz) }; },
    update(dt, player) {
      st.near = Math.abs(player.cx - cxm) < 900 && Math.abs(player.cz - czm) < 900;
      if (!st.near) { st.timing = false; st.text = ''; return st; }
      let [s, d] = locate(player.cx, player.cz, st.s, 70);
      if (d > 25) [s, d] = locate(player.cx, player.cz, 0, lap.len);
      const prev = st.s;
      st.s = s;
      const onTrack = d < 30;
      if (st.timing) {
        st.t += dt;
        if (s > lap.len * (st.cp + 1) / 4 && s < lap.len * (st.cp + 1) / 4 + 200 && st.cp < 3) st.cp++;
        if (player.surface !== 'road') { st.off += dt; if (st.off > 1.5) st.invalid = true; } else st.off = 0;
      }
      // maallinjen: s springer fra slutningen af omgangen til starten, mens man koerer fremad
      if (onTrack && prev > lap.len - 60 && s < 60 && player.v > 1) {
        if (st.timing && st.cp >= 3) {
          st.laps++;
          st.last = st.invalid ? null : st.t;
          st.lastInvalid = st.invalid;
          if (!st.invalid && (st.best == null || st.t < st.best)) {
            st.best = st.t; st.newBest = true;
            try { localStorage.setItem('jyllandsringen-best', String(st.t)); } catch (e) { /* ingen lagring */ }
          } else st.newBest = false;
          st.finished = true;
        }
        st.timing = true; st.t = 0; st.cp = 0; st.off = 0; st.invalid = false;
      }
      if (!onTrack && st.timing && d > 120) st.timing = false;
      st.text = `Jyllandsringen · ${(lap.len / 1000).toFixed(2).replace('.', ',')} km\nOmgang ${st.laps + 1}: ${st.timing ? fmt(st.t) + (st.invalid ? ' (ugyldig)' : '') : 'kør over startlinjen'}\nSidste: ${st.lastInvalid ? 'ugyldig' : fmt(st.last)}\nBedste: ${fmt(st.best)}`;
      return st;
    },
    fmt,
  };
  return track;
}
