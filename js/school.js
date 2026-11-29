import * as THREE from 'three';
import { C, pointInPoly, mergeColored, snowUp } from './geo.js';
import { ROOF_MAP } from './schoolroofs.js';

// Soelystskolen efter Street View (Gran Allé 20): lave fløje med roede tegltage og graa gavle,
// lyse facader med vinduesbaand og en plads mod vejen med cykelskure, transformerskab og flagstang.
export const SCHOOL = { wall: '#cfd0cd', roof: '#bd5c35', roof2: '#4f5459', gable: '#6b7177' };

/** Hovedretningen i en (naesten) retvinklet grundplan: den vinkel (mod 90 grader), flest meter facade foelger. */
function mainAxis(p) {
  const n = p.length / 2, hist = new Map();
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, dx = p[j * 2] - p[i * 2], dz = p[j * 2 + 1] - p[i * 2 + 1];
    let a = Math.atan2(dz, dx) % (Math.PI / 2); if (a < 0) a += Math.PI / 2;
    const k = Math.round((a * 180) / Math.PI) % 90;
    hist.set(k, (hist.get(k) || 0) + Math.hypot(dx, dz));
  }
  let best = 0, bk = 0;
  for (const [k, L] of hist) if (L > best) { best = L; bk = k; }
  return (bk * Math.PI) / 180;
}

/**
 * Tag over hele skolen. Grundplanen deles i et gitter langs de to hovedretninger; i hver celle
 * loeber rygningen paa langs af den smalleste fløj, med graa gavle i enderne. Brede dele faar flere
 * parallelle sadeltage ved siden af hinanden.
 */
export function schoolRoof(p, y1, mat) {
  const n = p.length / 2, ang = mainAxis(p), ux = Math.cos(ang), uz = Math.sin(ang);
  const S = [], T = [];
  for (let i = 0; i < n; i++) { const x = p[i * 2], z = p[i * 2 + 1]; S.push(x * ux + z * uz); T.push(-x * uz + z * ux); }
  const W = (s, t) => [s * ux - t * uz, s * uz + t * ux];
  const clus = (v, tol) => {
    const a = [...v].sort((q, r) => q - r), out = [[a[0]]];
    for (const x of a.slice(1)) { if (x - out[out.length - 1][out[out.length - 1].length - 1] < tol) out[out.length - 1].push(x); else out.push([x]); }
    return out.map((c) => c.reduce((q, r) => q + r, 0) / c.length);
  };
  // snit gennem grundplanen: intervaller i B, hvor A = v
  const cross = (A, B, v) => {
    const xs = [];
    for (let i = 0; i < n; i++) { const j = (i + 1) % n, a1 = A[i], a2 = A[j]; if ((a1 <= v) !== (a2 <= v)) xs.push(B[i] + ((v - a1) / (a2 - a1)) * (B[j] - B[i])); }
    xs.sort((q, r) => q - r);
    const out = []; for (let k = 0; k + 1 < xs.length; k += 2) out.push([xs[k], xs[k + 1]]);
    return out;
  };
  const prof = (u0, u1) => { const w = u1 - u0, k = w > 22 ? Math.round(w / 14) : 1, bw = w / k; return { u0, bw, k, hb: Math.min(4.2, (0.58 * bw) / 2) }; };
  const hAt = (P, u) => { const q = (u - P.u0) / P.bw, f = q - Math.floor(q); return Math.max(0, P.hb * (1 - Math.abs(f * 2 - 1))); };

  const pos = [], nor = [], col = [];
  const cRoof = C(SCHOOL.roof), cRoof2 = C(SCHOOL.roof2), cGable = C(SCHOOL.gable), cWall = C(SCHOOL.wall);
  const tri = (a, b, c, cl, both) => {
    let nx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]);
    let ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
    let nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    const L = Math.hypot(nx, ny, nz); if (L < 1e-6) return;
    nx /= L; ny /= L; nz /= L;
    if (!both && ny < 0) { [b, c] = [c, b]; nx = -nx; ny = -ny; nz = -nz; }
    const sh = both ? 0.9 : 0.8 + 0.2 * Math.max(0, nx * -0.45 + ny * 0.8 + nz * 0.35);
    pos.push(...a, ...b, ...c);
    for (let q = 0; q < 3; q++) { nor.push(nx, ny, nz); col.push(cl[0] * sh, cl[1] * sh, cl[2] * sh); }
    if (both) { pos.push(...a, ...c, ...b); for (let q = 0; q < 3; q++) { nor.push(-nx, -ny, -nz); col.push(cl[0] * sh, cl[1] * sh, cl[2] * sh); } }
  };
  // tagtype fra satellitbilledet: r = roedt sadeltag, v = gaard (intet tag), ellers fladt moerkegraat tag
  const RM = ROOF_MAP, memo = new Map(), dmemo = new Map();
  const raw = (s, t) => { const i = Math.round((s - RM.s0) / RM.step), j = Math.round((t - RM.t0) / RM.step), row = RM.rows[j]; return row && i >= 0 && i < row.length ? row[i] : '.'; };
  const kindAt = (s, t) => {
    const key = Math.round(s) + ',' + Math.round(t);
    let k = memo.get(key);
    if (k) return k;
    let r = 0, v = 0;
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) { const q = raw(s + dx * 2, t + dy * 2); if (q === 'r') r++; else if (q === 'v') v++; }
    k = r >= 4 ? 'r' : v >= 6 ? 'v' : 'g';
    memo.set(key, k);
    return k;
  };
  const inside = (s, t) => { const w = W(s, t); return pointInPoly(w[0], w[1], p); };
  // hvor langt samme tagtype straekker sig langs s (axis 0) eller t (axis 1), hoejst til bygningens kant
  const run = (s, t, axis, kind, lim) => {
    const c = axis ? t : s, at = (d) => (axis ? kindAt(s, t + d) : kindAt(s + d, t)) === kind;
    let lo = c, hi = c, miss = 0;
    for (let d = 1; d < 150; d++) { if (c - d <= lim[0]) { lo = lim[0]; break; } if (at(-d)) { lo = c - d; miss = 0; } else if (++miss > 1) break; }
    miss = 0;
    for (let d = 1; d < 150; d++) { if (c + d >= lim[1]) { hi = lim[1]; break; } if (at(d)) { hi = c + d; miss = 0; } else if (++miss > 1) break; }
    return [lo <= lim[0] ? lim[0] : Math.round(lo - 0.5), hi >= lim[1] ? lim[1] : Math.round(hi + 0.5)];
  };
  const desc = (s, t) => {
    const key = Math.round(s * 2) + ',' + Math.round(t * 2);
    if (dmemo.has(key)) return dmemo.get(key);
    let d = null;
    if (inside(s, t)) {
      const kind = kindAt(s, t);
      if (kind === 'v') d = { kind, key: 'v' };
      else {
        const ti = cross(S, T, s).find((q) => q[0] <= t && t <= q[1]) || [t - 1, t + 1];
        const si = cross(T, S, t).find((q) => q[0] <= s && s <= q[1]) || [s - 1, s + 1];
        // fløjens bredde maales flere steder langs den og der tages medianen, saa tagene bliver glatte
        const med = (arr) => { const a = [...arr].sort((q, r) => q - r); return a[a.length >> 1]; };
        const runs = (axis, lim) => {
          const lo = [], hi = [];
          for (let k = -4; k <= 4; k++) {
            const ss = axis ? s + k * 2 : s, tt = axis ? t : t + k * 2;
            if (kindAt(ss, tt) !== kind) continue;
            const r = run(ss, tt, axis, kind, lim); lo.push(r[0]); hi.push(r[1]);
          }
          if (!lo.length) return run(s, t, axis, kind, lim);
          return [Math.round(med(lo) / 2) * 2, Math.round(med(hi) / 2) * 2].map((v, i) => (i ? Math.min(lim[1], v) : Math.max(lim[0], v)));
        };
        const rs = runs(0, si), rt = runs(1, ti);
        if (kind === 'g') { const hh = rs[1] - rs[0] > 26 && rt[1] - rt[0] > 26 ? 4.2 : 1.8; d = { kind, hh, key: 'g' + hh }; }
        else {
          const alongS = rt[1] - rt[0] <= rs[1] - rs[0], I = alongS ? rt : rs;          // rygningen foelger den roede fløjs laengderetning
          d = { kind, alongS, P: prof(I[0], I[1]), key: 'r' + alongS + ':' + I[0] + ':' + I[1] };
        }
      }
    }
    dmemo.set(key, d);
    return d;
  };
  const hOf = (d, s, t) => (d.kind === 'g' ? d.hh : hAt(d.P, d.alongS ? t : s));
  const P3 = (s, t, h) => { const w = W(s, t); return [w[0], y1 + h, w[1]]; };
  const wallUp = (sA, tA, sB, tB, hA, hB, cl) => {
    if (hA + hB < 0.02) return;
    const a = P3(sA, tA, 0), b = P3(sB, tB, 0), c = P3(sB, tB, hB), e = P3(sA, tA, hA);
    tri(a, b, c, cl, true); tri(a, c, e, cl, true);
  };
  const sc = clus(S, 1.2), tc = clus(T, 1.2), STEP = 2;
  const split = (a, b) => { const out = [a]; for (let x = Math.ceil(a / STEP) * STEP; x < b - 0.3; x += STEP) if (x > a + 0.3) out.push(x); out.push(b); return out; };
  for (let i = 0; i + 1 < sc.length; i++) for (let j = 0; j + 1 < tc.length; j++) {
    const sa = sc[i], sb = sc[i + 1], ta = tc[j], tb = tc[j + 1];
    if (!inside((sa + sb) / 2, (ta + tb) / 2)) continue;
    const ss = split(sa, sb), ts = split(ta, tb);
    for (let a = 0; a + 1 < ss.length; a++) for (let b = 0; b + 1 < ts.length; b++) {
      const s0 = ss[a], s1 = ss[a + 1], t0 = ts[b], t1 = ts[b + 1], d = desc((s0 + s1) / 2, (t0 + t1) / 2);
      if (!d || d.kind === 'v') continue;
      const cr = d.kind === 'r' ? cRoof : cRoof2, cw = d.kind === 'r' ? cGable : cWall;
      // del feltet ved rygningerne, saa tagfladerne knaekker det rigtige sted
      let us = [0, 1];
      if (d.kind === 'r') {
        const u0 = d.alongS ? t0 : s0, u1 = d.alongS ? t1 : s1, P = d.P, cut = [u0];
        for (let q = 1; q < P.k * 2; q++) { const u = P.u0 + (q * P.bw) / 2; if (u > u0 + 0.01 && u < u1 - 0.01) cut.push(u); }
        cut.push(u1); us = cut.map((u) => (u - u0) / (u1 - u0));
      }
      for (let q = 0; q + 1 < us.length; q++) {
        let A, B;
        if (d.kind === 'r' && d.alongS) { A = [s0, t0 + (t1 - t0) * us[q]]; B = [s1, t0 + (t1 - t0) * us[q + 1]]; }
        else if (d.kind === 'r') { A = [s0 + (s1 - s0) * us[q], t0]; B = [s0 + (s1 - s0) * us[q + 1], t1]; }
        else { A = [s0, t0]; B = [s1, t1]; }
        const h00 = hOf(d, A[0], A[1]), h10 = hOf(d, B[0], A[1]), h11 = hOf(d, B[0], B[1]), h01 = hOf(d, A[0], B[1]);
        const c00 = P3(A[0], A[1], h00), c10 = P3(B[0], A[1], h10), c11 = P3(B[0], B[1], h11), c01 = P3(A[0], B[1], h01);
        tri(c00, c10, c11, cr); tri(c00, c11, c01, cr);
        // vaegge og gavle, hvor naboen er en anden tagtype eller udenfor bygningen
        const nb = (sx, tx) => { const e = desc(sx, tx); return !e || e.key !== d.key; };
        if (Math.abs(A[1] - t0) < 1e-6 && nb((A[0] + B[0]) / 2, t0 - 0.4)) wallUp(A[0], A[1], B[0], A[1], h00, h10, cw);
        if (Math.abs(B[1] - t1) < 1e-6 && nb((A[0] + B[0]) / 2, t1 + 0.4)) wallUp(A[0], B[1], B[0], B[1], h01, h11, cw);
        if (Math.abs(A[0] - s0) < 1e-6 && nb(s0 - 0.4, (A[1] + B[1]) / 2)) wallUp(A[0], A[1], A[0], B[1], h00, h01, cw);
        if (Math.abs(B[0] - s1) < 1e-6 && nb(s1 + 0.4, (A[1] + B[1]) / 2)) wallUp(B[0], A[1], B[0], B[1], h10, h11, cw);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0.03), 2));
  const m = new THREE.Mesh(g, mat);
  m.castShadow = m.receiveShadow = true; m.renderOrder = 20;
  return { mesh: m, ang };
}

/**
 * Pladsen mellem den lange fløj og Gran Allé. Koordinater i skolens akser: s langs fløjen, t paa tvaers
 * (vejen ligger ved t = -1658, fløjens facade ved ca. t = -1703).
 */
export function schoolYard(ang, H, addWall, sheds = []) {
  const ux = Math.cos(ang), uz = Math.sin(ang), W = (s, t) => [s * ux - t * uz, s * uz + t * ux];
  const parts = [];
  const put = (geo, hex, s, t, y, rotY = 0) => {
    const [x, z] = W(s, t);
    geo.rotateY(-ang + rotY); geo.translate(x, H(x, z) + y, z);
    parts.push([geo, hex]);
  };
  const solid = (s0, s1, t0, t1) => {          // man kan ikke koere igennem
    const c = [W(s0, t0), W(s1, t0), W(s1, t1), W(s0, t1)];
    for (let k = 0; k < 4; k++) addWall(c[k][0], c[k][1], c[(k + 1) % 4][0], c[(k + 1) % 4][1]);
  };
  // cykelskurene fra kortet: tag af boelgeplader paa stolper, cykelstativ og nogle cykler
  const toS = (x, z) => x * ux + z * uz, toT = (x, z) => -x * uz + z * ux;
  sheds.forEach((sp, si) => {
    let s0 = 1e9, s1 = -1e9, t0 = 1e9, t1 = -1e9;
    for (let i = 0; i < sp.length; i += 2) { const s = toS(sp[i], sp[i + 1]), t = toT(sp[i], sp[i + 1]); s0 = Math.min(s0, s); s1 = Math.max(s1, s); t0 = Math.min(t0, t); t1 = Math.max(t1, t); }
    const sm = (s0 + s1) / 2, tm = (t0 + t1) / 2, ls = s1 - s0, lt = t1 - t0, alongS = ls >= lt;
    const L = Math.max(ls, lt), D = Math.min(ls, lt);
    // tag og stolper
    put(new THREE.BoxGeometry(ls + 0.3, 0.06, lt + 0.3).rotateX(alongS ? 0.1 : 0).rotateZ(alongS ? 0 : 0.1), '#9aa3a8', sm, tm, 2.3);
    put(new THREE.BoxGeometry(ls + 0.34, 0.12, 0.06), '#5d6266', sm, t0 - 0.15, 2.24);
    put(new THREE.BoxGeometry(ls + 0.34, 0.12, 0.06), '#5d6266', sm, t1 + 0.15, 2.24);
    const nPost = Math.max(1, Math.round(L / 2.6));
    for (let k = 0; k <= nPost; k++) for (const side of [0, 1]) {
      const f = k / nPost, ps = alongS ? s0 + f * ls : side ? s1 : s0, pt = alongS ? (side ? t1 : t0) : t0 + f * lt;
      put(new THREE.BoxGeometry(0.08, 2.3, 0.08), '#5d6266', ps, pt, 1.15);
    }
    // cykler i stativet, parkeret paa tvaers af skuret
    const nb = Math.floor(L / 0.75);
    for (let k = 0; k < nb; k++) {
      if ((k * 5 + si * 3) % 4 === 0) continue;
      const f = (k + 0.5) / nb, bs = alongS ? s0 + f * ls : sm, bt = alongS ? tm : t0 + f * lt;
      const rot = alongS ? Math.PI / 2 : 0, off = Math.min(0.55, D / 2 - 0.3);
      const w1 = alongS ? [bs, bt - off] : [bs - off, bt], w2 = alongS ? [bs, bt + off] : [bs + off, bt];
      put(new THREE.TorusGeometry(0.32, 0.03, 5, 12), '#202326', w1[0], w1[1], 0.34, rot);
      put(new THREE.TorusGeometry(0.32, 0.03, 5, 12), '#202326', w2[0], w2[1], 0.34, rot);
      put(new THREE.BoxGeometry(alongS ? 0.05 : off * 2, 0.05, alongS ? off * 2 : 0.05), ['#2b4f8c', '#9c1f24', '#1f1f1f', '#e8e8e8', '#2f7a43'][(k + si) % 5], bs, bt, 0.6);
    }
  });
  // flisebelagt plads fra fortovet hen til facaden, lagt hen over terraenet
  {
    const s0 = 8, s1 = 96, t0 = -1697, t1 = -1665, ns = 22, nt = 8, pos = [], nor = [];
    const v = (i, j) => { const s = s0 + ((s1 - s0) * i) / ns, t = t0 + ((t1 - t0) * j) / nt, [x, z] = W(s, t); return [x, H(x, z) + 0.06, z]; };
    for (let i = 0; i < ns; i++) for (let j = 0; j < nt; j++) {
      const a = v(i, j), b = v(i + 1, j), c = v(i + 1, j + 1), d = v(i, j + 1);
      for (const q of [a, d, c, a, c, b]) { pos.push(...q); nor.push(0, 1, 0); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    parts.push([g, '#bdb8ad']);
  }
  // transformerskabet paa pladsen ved fodgaengerfeltet
  put(new THREE.BoxGeometry(2.6, 2.1, 1.7), '#7f8d92', 34, -1680, 1.05);
  put(new THREE.BoxGeometry(2.7, 0.08, 1.8), '#5f6b70', 34, -1680, 2.13);
  solid(32.7, 35.3, -1680.85, -1679.15);
  // flagstang foran bygningen, pullert, lygtepaele og fodgaengersignal ved feltet
  put(new THREE.CylinderGeometry(0.05, 0.07, 10, 6), '#f2f2f2', -30, -1694, 5);
  put(new THREE.CylinderGeometry(0.09, 0.09, 1.0, 8), '#2a2c2f', 36, -1673, 0.5);
  put(new THREE.CylinderGeometry(0.095, 0.095, 0.12, 8), '#c8141e', 36, -1673, 0.94);
  for (const s of [-2, -32, 46, 92, 125, 168]) {
    put(new THREE.CylinderGeometry(0.06, 0.08, 4.5, 6), '#8a9096', s, -1666, 2.25);
    put(new THREE.CylinderGeometry(0.28, 0.2, 0.18, 10), '#c9ced3', s, -1666, 4.55);
  }
  put(new THREE.CylinderGeometry(0.06, 0.06, 3.6, 6), '#8a9096', 17, -1662.3, 1.8);
  put(new THREE.BoxGeometry(0.62, 0.62, 0.05), '#1f63c8', 17, -1662.3, 3.4);
  put(new THREE.BoxGeometry(0.25, 0.25, 0.2), '#2a2c2f', 17, -1662.3, 2.7);
  const mat = snowUp(new THREE.MeshLambertMaterial({ vertexColors: true }));
  const m = new THREE.Mesh(mergeColored(parts), mat);
  m.castShadow = true; m.receiveShadow = true; m.renderOrder = 20;
  return m;
}
