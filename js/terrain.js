import * as THREE from 'three';
import { densify, snowAll } from './geo.js';

const CH = 25;                 // celler pr. terraenfelt (25 x 16 m = 400 m)
const GROUND = '#8d9c79';

function bbox(p) {
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (let i = 0; i < p.length; i += 2) { if (p[i] < x0) x0 = p[i]; if (p[i] > x1) x1 = p[i]; if (p[i + 1] < z0) z0 = p[i + 1]; if (p[i + 1] > z1) z1 = p[i + 1]; }
  return [x0, z0, x1, z1];
}
function trace(x, p) {
  x.beginPath(); x.moveTo(p[0], p[1]);
  for (let i = 2; i < p.length; i += 2) x.lineTo(p[i], p[i + 1]);
}

/** Hoejdemodel: gitter med rigtige koter, terraenflader og malet jordoverflade. */
export class Terrain {
  constructor(buf, meta, map) {
    Object.assign(this, meta);                      // x0, z0, cell, nx, nz
    const src = new Int16Array(buf);
    this.h = new Float32Array(src.length);
    for (let i = 0; i < src.length; i++) this.h[i] = src[i] / 10;
    this.H = this.H.bind(this);
    const F = (p, extra) => ({ p, b: bbox(p), ...extra });
    const GC = { forest: '#557f43', scrub: '#779660', pitch: '#62a650', grass: '#7fae5a' };
    this.layers = {
      green: map.green.filter((a) => !a.i).map((a) => F(a.p, { col: GC[a.k] || GC.grass })),
      water: map.water.map((p) => F(p)),
      isl: map.green.filter((a) => a.i).map((a) => F(a.p)),
      streams: map.streams.map((p) => F(p)),
      paths: map.paths.map((p) => F(p.p, { w: p.w })),
      areas: map.areas.map((p) => F(p)),
      sand: (map.race ? map.race.sand : []).map((p) => F(p)),
    };
  }

  /** Terraenhoejde; interpolerer praecis som terraenets trekanter. */
  H(x, z) {
    let fx = (x - this.x0) / this.cell, fz = (z - this.z0) / this.cell;
    if (fx < 0) fx = 0; else if (fx > this.nx - 1.001) fx = this.nx - 1.001;
    if (fz < 0) fz = 0; else if (fz > this.nz - 1.001) fz = this.nz - 1.001;
    const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * this.nx + i, h = this.h;
    const h00 = h[k], h10 = h[k + 1], h01 = h[k + this.nx], h11 = h[k + this.nx + 1];
    return u > v ? h00 + (h10 - h00) * u + (h11 - h10) * v : h00 + (h11 - h01) * u + (h01 - h00) * v;
  }

  /** Planerer terraenet langs vejene, saa vejbanen ligger vandret paa tvaers som en rigtig vej. */
  flatten(lines) {
    const n = this.h.length, sumW = new Float32Array(n), sumH = new Float32Array(n), maxW = new Float32Array(n);
    const FALL = 22;
    for (const { pts, w } of lines) {
      const d = densify(pts, 8), m = d.length / 2;
      let hs = new Float32Array(m);
      for (let i = 0; i < m; i++) hs[i] = this.H(d[i * 2], d[i * 2 + 1]);
      for (let pass = 0; pass < 2; pass++) {
        const t = new Float32Array(m);
        for (let i = 0; i < m; i++) {
          let s = 0, c = 0;
          for (let k = Math.max(0, i - 3); k <= Math.min(m - 1, i + 3); k++) { s += hs[k]; c++; }
          t[i] = s / c;
        }
        t[0] = hs[0]; t[m - 1] = hs[m - 1];
        hs = t;
      }
      const R = w / 2 + FALL;
      for (let i = 0; i < m; i++) {
        const x = d[i * 2], z = d[i * 2 + 1];
        const i0 = Math.max(0, Math.ceil((x - R - this.x0) / this.cell)), i1 = Math.min(this.nx - 1, Math.floor((x + R - this.x0) / this.cell));
        const j0 = Math.max(0, Math.ceil((z - R - this.z0) / this.cell)), j1 = Math.min(this.nz - 1, Math.floor((z + R - this.z0) / this.cell));
        for (let j = j0; j <= j1; j++) for (let ii = i0; ii <= i1; ii++) {
          const dd = Math.hypot(this.x0 + ii * this.cell - x, this.z0 + j * this.cell - z);
          if (dd > R) continue;
          const f = 1 - Math.max(0, dd - w / 2) / FALL, wt = f * f, k = j * this.nx + ii;
          sumW[k] += wt; sumH[k] += wt * hs[i];
          if (wt > maxW[k]) maxW[k] = wt;
        }
      }
    }
    for (let k = 0; k < n; k++) if (sumW[k] > 0) this.h[k] += (sumH[k] / sumW[k] - this.h[k]) * Math.min(1, maxW[k] * 1.3);
  }

  /** Maler jordoverfladen (graes, skov, vand, stier) i verdenskoordinater. */
  paint(x, r, detail) {
    const hit = (f) => f.b[2] >= r[0] && f.b[0] <= r[2] && f.b[3] >= r[1] && f.b[1] <= r[3];
    const L = this.layers;
    x.fillStyle = GROUND; x.fillRect(r[0] - 2, r[1] - 2, r[2] - r[0] + 4, r[3] - r[1] + 4);
    for (const f of L.green) if (hit(f)) { x.fillStyle = f.col; trace(x, f.p); x.closePath(); x.fill(); }
    x.fillStyle = '#c7b68a';
    for (const f of L.sand) if (hit(f)) { trace(x, f.p); x.closePath(); x.fill(); }
    x.fillStyle = '#3f7099';
    for (const f of L.water) if (hit(f)) { trace(x, f.p); x.closePath(); x.fill(); }
    x.fillStyle = '#7fae5a';
    for (const f of L.isl) if (hit(f)) { trace(x, f.p); x.closePath(); x.fill(); }
    x.lineCap = 'round'; x.lineJoin = 'round';
    x.strokeStyle = '#3f7099'; x.lineWidth = 2.4;
    for (const f of L.streams) if (hit(f)) { trace(x, f.p); x.stroke(); }
    if (detail) {
      x.fillStyle = '#b7a88f';
      for (const f of L.areas) if (hit(f)) { trace(x, f.p); x.closePath(); x.fill(); }
      x.strokeStyle = '#aaa08c';
      for (const f of L.paths) if (hit(f)) { x.lineWidth = f.w; trace(x, f.p); x.stroke(); }
      if (!this.noise) {
        const n = document.createElement('canvas'); n.width = n.height = 96;
        const c = n.getContext('2d'), im = c.createImageData(96, 96);
        for (let i = 0; i < im.data.length; i += 4) { const v = Math.random() < 0.5 ? 0 : 255; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = Math.random() * 26; }
        c.putImageData(im, 0, 0);
        this.noise = n;
      }
      x.save();
      x.scale(0.25, 0.25);                           // stoejkorn paa 25 cm
      x.fillStyle = x.createPattern(this.noise, 'repeat');
      x.fillRect(r[0] * 4, r[1] * 4, (r[2] - r[0]) * 4, (r[3] - r[1]) * 4);
      x.restore();
    }
  }

  build(scene) {
    const { nx, nz, cell, x0, z0, h } = this;
    const W = (nx - 1) * cell, Hh = (nz - 1) * cell, S = 0.16;
    const ov = document.createElement('canvas');
    ov.width = Math.ceil(W * S); ov.height = Math.ceil(Hh * S);
    const ox = ov.getContext('2d');
    ox.scale(ov.width / W, ov.height / Hh); ox.translate(-x0, -z0);
    this.paint(ox, [x0, z0, x0 + W, z0 + Hh], false);
    const ovTex = new THREE.CanvasTexture(ov);
    ovTex.colorSpace = THREE.SRGBColorSpace; ovTex.anisotropy = 4;
    this.chunks = [];
    const size = CH * cell;
    for (let cj = 0; cj * CH < nz - 1; cj++) for (let ci = 0; ci * CH < nx - 1; ci++) {
      const ni = Math.min(CH, nx - 1 - ci * CH), nj = Math.min(CH, nz - 1 - cj * CH);
      const pos = [], nor = [], uv = [], idx = [];
      for (let j = 0; j <= nj; j++) for (let i = 0; i <= ni; i++) {
        const gi = ci * CH + i, gj = cj * CH + j, k = gj * nx + gi;
        pos.push(x0 + gi * cell, h[k], z0 + gj * cell);
        const hl = h[gj * nx + Math.max(0, gi - 1)], hr = h[gj * nx + Math.min(nx - 1, gi + 1)];
        const hu = h[Math.max(0, gj - 1) * nx + gi], hd = h[Math.min(nz - 1, gj + 1) * nx + gi];
        const nxv = hl - hr, nzv = hu - hd, ny = 2 * cell, L = Math.hypot(nxv, ny, nzv);
        nor.push(nxv / L, ny / L, nzv / L);
        uv.push(i / CH, 1 - j / CH);
      }
      for (let j = 0; j < nj; j++) for (let i = 0; i < ni; i++) {
        const a = j * (ni + 1) + i, b = a + 1, c = a + ni + 1, d = c + 1;
        idx.push(a, d, b, a, c, d);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      g.computeBoundingSphere();
      const cx0 = x0 + ci * size, cz0 = z0 + cj * size;
      const tex = ovTex.clone();
      tex.repeat.set(size / W, size / Hh);
      tex.offset.set((cx0 - x0) / W, 1 - (cz0 - z0 + size) / Hh);
      tex.needsUpdate = true;
      const far = snowAll(new THREE.MeshLambertMaterial({ map: tex }), 0.93);
      const mesh = new THREE.Mesh(g, far);
      mesh.receiveShadow = true; mesh.renderOrder = 0;
      scene.add(mesh);
      this.chunks.push({ mesh, far, hi: null, cx0, cz0, mx: cx0 + size / 2, mz: cz0 + size / 2, size });
    }
    // flad bund uden for hoejdemodellen
    const skirt = new THREE.Mesh(new THREE.PlaneGeometry(120000, 120000).rotateX(-Math.PI / 2), snowAll(new THREE.MeshLambertMaterial({ color: GROUND }), 0.93));
    skirt.position.y = 12; skirt.renderOrder = 0;
    scene.add(skirt);
  }

  /** Lysner eller moerkner jorden (sne, regn). */
  setTint(v) {
    this.tint = v;
    for (const c of this.chunks) { c.far.color.setScalar(v); if (c.hi) c.hi.color.setScalar(v); }
  }

  /** Skarp jordtekstur taet paa spilleren, grov laengere vaek. Hoejst ét nyt felt pr. kald. */
  update(px, pz) {
    let made = false;
    for (const c of this.chunks) {
      const d = Math.hypot(px - c.mx, pz - c.mz);
      if (!c.hi && !made && d < 560) {
        const cv = document.createElement('canvas');
        cv.width = cv.height = 1024;
        const x = cv.getContext('2d');
        x.scale(1024 / c.size, 1024 / c.size); x.translate(-c.cx0, -c.cz0);
        this.paint(x, [c.cx0, c.cz0, c.cx0 + c.size, c.cz0 + c.size], true);
        const t = new THREE.CanvasTexture(cv);
        t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
        c.hi = snowAll(new THREE.MeshLambertMaterial({ map: t }), 0.93);
        if (this.tint) c.hi.color.setScalar(this.tint);
        c.mesh.material = c.hi;
        made = true;
      } else if (c.hi && d > 900) {
        c.hi.map.dispose(); c.hi.dispose(); c.hi = null;
        c.mesh.material = c.far;
      }
    }
  }
}
