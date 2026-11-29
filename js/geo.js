import * as THREE from 'three';

const _c = new THREE.Color();
export function C(hex) { _c.set(hex); return [_c.r, _c.g, _c.b]; }

export function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Fjerner sammenfaldende nabopunkter. */
export function clean(flat) {
  const out = [flat[0], flat[1]];
  for (let i = 2; i < flat.length; i += 2) {
    if (Math.hypot(flat[i] - out[out.length - 2], flat[i + 1] - out[out.length - 1]) > 0.05) out.push(flat[i], flat[i + 1]);
  }
  if (out.length < 4) out.push(flat[flat.length - 2] + 0.1, flat[flat.length - 1]);
  return Float32Array.from(out);
}

export function reversed(pts) {
  const n = pts.length / 2, out = new Float32Array(pts.length);
  for (let i = 0; i < n; i++) { out[i * 2] = pts[(n - 1 - i) * 2]; out[i * 2 + 1] = pts[(n - 1 - i) * 2 + 1]; }
  return out;
}

export function makePath(pts) {
  const n = pts.length / 2, cum = new Float32Array(n);
  for (let i = 1; i < n; i++) cum[i] = cum[i - 1] + Math.hypot(pts[i * 2] - pts[i * 2 - 2], pts[i * 2 + 1] - pts[i * 2 - 1]);
  return { pts, cum, n, len: cum[n - 1], cars: [] };
}

/** Punkt og retning i afstanden s langs stien. Returnerer segmentindeks (bruges som hint). */
export function pathAt(p, s, out, hint = 0) {
  const n = p.n, cum = p.cum;
  let i = hint | 0;
  if (i > n - 2) i = n - 2;
  if (i < 0) i = 0;
  while (i > 0 && cum[i] > s) i--;
  while (i < n - 2 && cum[i + 1] < s) i++;
  const x0 = p.pts[i * 2], z0 = p.pts[i * 2 + 1], x1 = p.pts[i * 2 + 2], z1 = p.pts[i * 2 + 3];
  const l = cum[i + 1] - cum[i];
  const t = l > 1e-6 ? (s - cum[i]) / l : 0;
  out.x = x0 + (x1 - x0) * t; out.z = z0 + (z1 - z0) * t;
  const L = Math.hypot(x1 - x0, z1 - z0) || 1;
  out.dx = (x1 - x0) / L; out.dz = (z1 - z0) / L;
  return i;
}

/** Forskyder en polylinje til hoejre (positiv) i koereretningen. */
export function offsetPts(pts, off) {
  const n = pts.length / 2, out = new Float32Array(pts.length);
  for (let i = 0; i < n; i++) {
    let ax = 0, az = 0, bx = 0, bz = 0;
    if (i > 0) {
      ax = pts[i * 2] - pts[i * 2 - 2]; az = pts[i * 2 + 1] - pts[i * 2 - 1];
      const L = Math.hypot(ax, az) || 1; ax /= L; az /= L;
    }
    if (i < n - 1) {
      bx = pts[i * 2 + 2] - pts[i * 2]; bz = pts[i * 2 + 3] - pts[i * 2 + 1];
      const L = Math.hypot(bx, bz) || 1; bx /= L; bz /= L;
    }
    if (i === 0) { ax = bx; az = bz; }
    if (i === n - 1) { bx = ax; bz = az; }
    let nx = -(az + bz), nz = ax + bx;
    const L = Math.hypot(nx, nz);
    if (L < 1e-5) { nx = -az; nz = ax; } else { nx /= L; nz /= L; }
    const cos = nx * -az + nz * ax;
    const k = off / Math.max(0.45, cos);
    out[i * 2] = pts[i * 2] + nx * k; out[i * 2 + 1] = pts[i * 2 + 1] + nz * k;
  }
  return out;
}

const _o = {};
export function subPts(path, s0, s1) {
  const res = [];
  pathAt(path, s0, _o); res.push(_o.x, _o.z);
  for (let i = 0; i < path.n; i++) {
    if (path.cum[i] > s0 + 0.05 && path.cum[i] < s1 - 0.05) res.push(path.pts[i * 2], path.pts[i * 2 + 1]);
  }
  pathAt(path, s1, _o); res.push(_o.x, _o.z);
  return Float32Array.from(res);
}

export function pointInPoly(x, z, p) {
  let inside = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    const xi = p[i], zi = p[i + 1], xj = p[j], zj = p[j + 1];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

/** Indsaetter punkter, saa intet stykke er laengere end step. */
export function densify(pts, step) {
  const out = [pts[0], pts[1]];
  for (let i = 2; i < pts.length; i += 2) {
    const ax = pts[i - 2], az = pts[i - 1], bx = pts[i], bz = pts[i + 1];
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / step));
    for (let k = 1; k <= n; k++) out.push(ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n);
  }
  return Float32Array.from(out);
}

/** Samler vejflader m.m. med farver pr. vertex. Fladerne laegges oven paa terraenet (MB.H) i fine masker. */
export class MB {
  constructor() { this.p = []; this.c = []; this.i = []; this.count = 0; }
  v(x, y, z, col) { this.p.push(x, MB.H(x, z) + y, z); this.c.push(col[0], col[1], col[2]); return this.count++; }
  ribbon(pts, w, col, y = 0) {
    if (pts.length < 4) return;
    pts = densify(pts, 4);
    const n = pts.length / 2;
    const l = offsetPts(pts, -w / 2), r = offsetPts(pts, w / 2), b = this.count;
    const cols = Math.max(2, Math.ceil(w / 5) + 1);
    for (let i = 0; i < n; i++) for (let c = 0; c < cols; c++) {
      const t = c / (cols - 1);
      this.v(l[i * 2] + (r[i * 2] - l[i * 2]) * t, y, l[i * 2 + 1] + (r[i * 2 + 1] - l[i * 2 + 1]) * t, col);
    }
    for (let i = 0; i < n - 1; i++) for (let c = 0; c < cols - 1; c++) {
      const a = b + i * cols + c;
      this.i.push(a, a + 1, a + cols + 1, a, a + cols + 1, a + cols);
    }
  }
  disc(x, z, r, col, y = 0, seg = 14) {
    const b = this.count, rings = r > 4.5 ? 2 : 1;
    this.v(x, y, z, col);
    for (let k = 1; k <= rings; k++) for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2, rr = (r * k) / rings;
      this.v(x + Math.cos(a) * rr, y, z + Math.sin(a) * rr, col);
    }
    for (let i = 0; i < seg; i++) this.i.push(b, b + 1 + i, b + 1 + ((i + 1) % seg));
    if (rings === 2) for (let i = 0; i < seg; i++) {
      const a = b + 1 + i, a2 = b + 1 + ((i + 1) % seg);
      this.i.push(a, a + seg, a2 + seg, a, a2 + seg, a2);
    }
  }
  quad(ax, az, bx, bz, cx, cz, dx, dz, col, y = 0) {
    // a-b og d-c er de lange sider; deles op saa fladen foelger terraenet
    const n = Math.max(1, Math.ceil(Math.max(Math.hypot(bx - ax, bz - az), Math.hypot(cx - dx, cz - dz)) / 4));
    const m = Math.max(1, Math.ceil(Math.hypot(dx - ax, dz - az) / 4));
    const b = this.count;
    for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) {
      const u = i / n, w = j / m;
      const px = (ax + (bx - ax) * u) * (1 - w) + (dx + (cx - dx) * u) * w, pz = (az + (bz - az) * u) * (1 - w) + (dz + (cz - dz) * u) * w;
      this.v(px, y, pz, col);
    }
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
      const a = b + j * (n + 1) + i;
      this.i.push(a, a + 1, a + n + 2, a, a + n + 2, a + n + 1);
    }
  }
  tri3(ax, az, bx, bz, cx, cz, col, y = 0) {
    const b = this.count;
    this.v(ax, y, az, col); this.v(bx, y, bz, col); this.v(cx, y, cz, col);
    this.i.push(b, b + 1, b + 2);
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    const nrm = new Float32Array(this.p.length);
    for (let i = 1; i < nrm.length; i += 3) nrm[i] = 1;
    g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    // ens omloebsretning, saa alle flader vender opad (ellers bliver de moerke)
    const P = this.p, I = this.i;
    for (let t = 0; t < I.length; t += 3) {
      const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
      const ny = (P[b + 2] - P[a + 2]) * (P[c] - P[a]) - (P[b] - P[a]) * (P[c + 2] - P[a + 2]);
      if (ny < 0) { const tmp = I[t + 1]; I[t + 1] = I[t + 2]; I[t + 2] = tmp; }
    }
    g.setIndex(I);
    return g;
  }
}

/** Slaar ikke-indekserede geometrier sammen og giver hver en fast farve. */
export function mergeColored(parts) {
  const pos = [], nor = [], col = [];
  for (const [geo, hex] of parts) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const p = g.attributes.position.array, n = g.attributes.normal.array, c = C(hex);
    for (let i = 0; i < p.length; i += 3) { pos.push(p[i], p[i + 1], p[i + 2]); nor.push(n[i], n[i + 1], n[i + 2]); col.push(c[0], c[1], c[2]); }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return out;
}

// sne: uSnow er 1, naar det sner. snowUp goer flader, der vender opad (tage, traekroner), hvide; snowAll daekker hele fladen (vej, jord)
export const SNOW = { value: 0 };
export function snowUp(mat) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uSnow = SNOW;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vUp;').replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvUp = normal.y;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uSnow; varying float vUp;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.95, 0.98), uSnow * smoothstep(0.2, 0.55, vUp));');
  };
  return mat;
}
export function snowAll(mat, amount) {
  const amt = { value: amount };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uSnow = SNOW; sh.uniforms.uSnowAmt = amt;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uSnow; uniform float uSnowAmt;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.94, 0.96, 0.99), uSnow * uSnowAmt);');
  };
  return mat;
}
