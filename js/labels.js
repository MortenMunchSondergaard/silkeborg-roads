import * as THREE from 'three';
import { mergeColored } from './geo.js';

const CH = 200;

function textCanvas(text, { fg, bg, border, font = '600 40px "Helvetica Neue", Arial, sans-serif', pad = 18, radius = 10 }) {
  const cv = document.createElement('canvas'), x = cv.getContext('2d');
  x.font = font;
  const w = Math.ceil(x.measureText(text).width) + pad * 2;
  cv.width = w; cv.height = 64;
  x.font = font;
  if (bg) {
    x.fillStyle = bg;
    x.beginPath(); x.roundRect(1, 1, w - 2, 62, radius); x.fill();
    if (border) { x.strokeStyle = border; x.lineWidth = 3; x.stroke(); }
  }
  x.fillStyle = fg; x.textBaseline = 'middle'; x.textAlign = 'center';
  x.fillText(text, w / 2, 34);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return { tex: t, aspect: w / 64 };
}

/** Vejskilte ved kryds og navne paa kendte steder og butikker. Bygges efterhaanden som man kommer taet paa. */
export function buildLabels(map, g, scene, H) {
  const chunks = new Map();
  const chunk = (x, z) => {
    const k = Math.floor(x / CH) + ',' + Math.floor(z / CH);
    let c = chunks.get(k);
    if (!c) chunks.set(k, (c = { cx: (Math.floor(x / CH) + 0.5) * CH, cz: (Math.floor(z / CH) + 0.5) * CH, signs: [], big: [], small: [], gSign: null, gBig: null, gSmall: null }));
    return c;
  };

  // vejskilte: ved kryds hvor mindst to forskellige vejnavne moedes
  const poles = [];
  for (const n of g.nodes) {
    if (n.deg < 3) continue;
    const names = new Map();
    for (const { e, end } of n.edges) if (e.n && !names.has(e.n)) names.set(e.n, { e, end });
    if (names.size < 2) continue;
    for (const [name, { e, end }] of names) {
      const p = e.pts, m = p.length;
      let dx = end === 0 ? p[2] - p[0] : p[m - 4] - p[m - 2], dz = end === 0 ? p[3] - p[1] : p[m - 3] - p[m - 1];
      const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
      const along = n.r + 1.5, side = e.w / 2 + 1.3;
      const x = n.x + dx * along - dz * side, z = n.z + dz * along + dx * side;
      chunk(x, z).signs.push({ x, z, dx, dz, name });
      poles.push([new THREE.CylinderGeometry(0.045, 0.045, 3.3, 5).translate(x, H(x, z) + 1.65, z), '#70757a']);
    }
  }
  if (poles.length) {
    const pm = new THREE.Mesh(mergeColored(poles), new THREE.MeshLambertMaterial({ vertexColors: true }));
    pm.frustumCulled = false; pm.renderOrder = 20;
    scene.add(pm);
  }

  const placed = [];
  for (const b of [...map.buildings].sort((a, c) => c.a - a.a)) {
    if (!b.n) continue;
    let x = 0, z = 0;
    for (let i = 0; i < b.p.length; i += 2) { x += b.p[i]; z += b.p[i + 1]; }
    x /= b.p.length / 2; z /= b.p.length / 2;
    if (placed.some((q) => q.name === b.n && Math.hypot(q.x - x, q.z - z) < 220)) continue;
    placed.push({ name: b.n, x, z });
    chunk(x, z).big.push({ x, z, y: b.h + 5, name: b.n });
  }
  for (const [x, z, name] of map.pois) chunk(x, z).small.push({ x, z, y: 5.2, name });
  if (map.voel) chunk(map.voel[0], map.voel[1]).big.push({ x: map.voel[0], z: map.voel[1], y: 34, name: 'Voel' });

  // skilt med tekst paa begge sider
  const signGeo = new THREE.BufferGeometry();
  signGeo.setAttribute('position', new THREE.Float32BufferAttribute([
    -0.5, -0.5, 0.02, 0.5, -0.5, 0.02, 0.5, 0.5, 0.02, -0.5, 0.5, 0.02,
    0.5, -0.5, -0.02, -0.5, -0.5, -0.02, -0.5, 0.5, -0.02, 0.5, 0.5, -0.02], 3));
  signGeo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1], 2));
  signGeo.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);

  const signMats = new Map(), spriteMats = new Map();
  const signMat = (name) => {
    let m = signMats.get(name);
    if (!m) {
      const t = textCanvas(name, { fg: '#111', bg: '#ffffff', border: '#111', radius: 6 });
      m = { mat: new THREE.MeshBasicMaterial({ map: t.tex }), aspect: t.aspect };
      signMats.set(name, m);
    }
    return m;
  };
  const spriteMat = (name, big) => {
    const k = (big ? 'B' : 's') + name;
    let m = spriteMats.get(k);
    if (!m) {
      const t = textCanvas(name, big ? { fg: '#fff', bg: 'rgba(20,60,110,0.92)', border: '#fff' } : { fg: '#fff', bg: 'rgba(25,25,28,0.78)' });
      m = { mat: new THREE.SpriteMaterial({ map: t.tex, transparent: true, depthWrite: false }), aspect: t.aspect };
      spriteMats.set(k, m);
    }
    return m;
  };

  function build(c, kind) {
    const grp = new THREE.Group();
    if (kind === 'sign') {
      for (const s of c.signs) {
        const { mat, aspect } = signMat(s.name);
        const m = new THREE.Mesh(signGeo, mat);
        const h = 0.62;
        m.scale.set(h * aspect, h, 1);
        m.position.set(s.x + s.dx * (h * aspect / 2 + 0.05), H(s.x, s.z) + 3.05, s.z + s.dz * (h * aspect / 2 + 0.05));
        m.rotation.y = Math.atan2(-s.dz, s.dx);
        m.renderOrder = 22;
        grp.add(m);
      }
    } else {
      const big = kind === 'big';
      for (const s of big ? c.big : c.small) {
        const { mat, aspect } = spriteMat(s.name, big);
        const sp = new THREE.Sprite(mat);
        const h = big ? 5.5 : 1.7;
        sp.scale.set(h * aspect, h, 1);
        sp.position.set(s.x, H(s.x, s.z) + s.y, s.z);
        sp.renderOrder = 30;
        grp.add(sp);
      }
    }
    scene.add(grp);
    return grp;
  }

  return {
    update(px, pz) {
      for (const c of chunks.values()) {
        const d = Math.hypot(px - c.cx, pz - c.cz);
        const vs = d < 260, vb = d < 620, vm = d < 240;
        if (vs && !c.gSign && c.signs.length) c.gSign = build(c, 'sign');
        if (vb && !c.gBig && c.big.length) c.gBig = build(c, 'big');
        if (vm && !c.gSmall && c.small.length) c.gSmall = build(c, 'small');
        if (c.gSign) c.gSign.visible = vs;
        if (c.gBig) c.gBig.visible = vb;
        if (c.gSmall) c.gSmall.visible = vm;
      }
    },
  };
}
