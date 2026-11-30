import * as THREE from 'three';

/** Hver bil har sin egen kabine: farver, luftdyser, skaerm, saeder, instrumenter og udstyr. */
const STYLE = {
  lambo:    { trim: '#121315', soft: '#1d1e21', accent: '#9bd40a', seat: '#17181a', vent: 'hex', screen: 'small', gauge: 'lambo', stitch: true, sport: true,
              paddles: 'big', toggles: true, topMark: true, console: true },
  m4:       { trim: '#17191c', soft: '#2a2d32', accent: '#2a6fd6', seat: '#303238', vent: 'slot', screen: 'wide', gauge: 'm4', stitch: true, sport: true,
              paddles: 'small', rear: true, mstripe: true, selector: true, cups: true, grab: true, console: true },
  c63:      { trim: '#141517', soft: '#2b2c30', accent: '#c8102e', seat: '#26272b', vent: 'round', screen: 'wide', gauge: 'amg', stitch: true, sport: true,
              paddles: 'small', rear: true, selector: true, cups: true, grab: true, console: true },
  gt3:      { trim: '#111111', soft: '#1f1f20', accent: '#f2c200', seat: '#1b1b1b', vent: 'round', screen: 'small', gauge: 'gt3', stitch: true, sport: true,
              paddles: 'small', cage: true, harness: '#c8141e', loops: true, topMark: true, shifter: true, console: true },
  roadster: { trim: '#18191b', soft: '#e7e3da', accent: '#c1121f', seat: '#ece8e0', vent: 'slit', screen: 'tall', gauge: 'tesla', pad: true, cups: true, console: true },
  one:      { trim: '#0f1011', soft: '#1b1c1f', accent: '#00d2be', seat: '#141517', vent: 'slit', screen: 'small', gauge: 'one', stitch: true, sport: true,
              paddles: 'big', harness: '#00d2be', topMark: true, toggles: true, console: true },
  panda:    { trim: '#3b3f45', soft: '#5a6068', accent: '#8f99a3', seat: '#4b5666', vent: 'round', screen: 'radio', gauge: 'panda',
              rear: true, dashLever: true, crank: true, grab: true, handbrake: true, cups: true },
};
export const cabinStyle = (kind) => STYLE[kind] || STYLE.m4;

const lam = (c) => new THREE.MeshLambertMaterial({ color: c });
function box(w, h, d, mat, x, y, z, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
  return m;
}
function cyl(r, h, seg, mat, x, y, z, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), mat);
  m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
  return m;
}
const _a = new THREE.Vector3(), _b = new THREE.Vector3();
function rod(x1, y1, z1, x2, y2, z2, t, mat) {
  _a.set(x1, y1, z1); _b.set(x2, y2, z2);
  const m = new THREE.Mesh(new THREE.BoxGeometry(t, t, _a.distanceTo(_b)), mat);
  m.position.copy(_a).add(_b).multiplyScalar(0.5); m.lookAt(_b);
  return m;
}
const flipU = (g) => { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i)); return g; };
/** Beskaerer en skaerms uv, saa et kvadratisk billede (minikortet) ikke bliver strakt. */
function cropUV(g, aspect) {
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    if (aspect >= 1) uv.setY(i, 0.5 + (uv.getY(i) - 0.5) / aspect);
    else uv.setX(i, 0.5 + (uv.getX(i) - 0.5) * aspect);
  }
  return g;
}

/** Forruden med regn, sne og vinduesviskere. Tegnes i rudens eget plan (x paa tvaers, y op ad ruden). */
class Shield {
  constructor(cab, ytI, mat) {
    const dyv = ytI - cab.yb, dzv = cab.zt - cab.zb, W = cab.wb, wt = cab.wt;
    const L = Math.hypot(dyv, dzv);
    this.W = W; this.L = L;
    this.grp = new THREE.Group();
    this.grp.position.set(0, cab.yb, cab.zb); this.grp.rotation.x = Math.atan2(dzv, dyv);
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 256;
    this.x = cv.getContext('2d');
    this.tex = new THREE.CanvasTexture(cv); this.tex.colorSpace = THREE.SRGBColorSpace;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-W, 0, 0, W, 0, 0, wt, L, 0, -wt, L, 0], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0.5 + wt / (2 * W), 1, 0.5 - wt / (2 * W), 1], 2));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.glass = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    this.grp.add(this.glass);
    // to viskere, der parkerer vandret ved rudens bund og fejer op mod venstre stolpe
    this.R = Math.min(0.78 * W, 0.64 * L); this.max = 1.42;
    this.wipers = [];
    for (const px of [-0.78 * W, 0.0]) {
      const p = new THREE.Group(); p.position.set(px, 0.035, -0.016);
      p.add(new THREE.Mesh(new THREE.BoxGeometry(this.R, 0.014, 0.014).translate(this.R / 2, 0, 0), mat));
      p.add(new THREE.Mesh(new THREE.BoxGeometry(this.R * 0.85, 0.009, 0.018).translate(this.R * 0.42, 0, -0.013), mat));
      this.grp.add(p); this.wipers.push({ p, x: px });
    }
    this.t = 0; this.phi = 0; this.run = false; this.wetT = 0; this.dirty = true;
  }

  toC(x, y) { return [(x / (2 * this.W) + 0.5) * 512, (1 - y / this.L) * 256]; }

  drop(sp) {
    const x = this.x, cx = Math.random() * 512, cy = Math.random() * 256, r = 1.2 + Math.random() * 3.2;
    if (sp > 12) {
      // i fart presser vinden draaberne op ad ruden i striber
      const len = Math.min(42, sp * 0.8) * (0.5 + Math.random());
      x.strokeStyle = 'rgba(210,222,235,0.3)'; x.lineWidth = r * 0.8; x.lineCap = 'round';
      x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + (Math.random() - 0.5) * 6, cy - len); x.stroke();
    } else {
      x.fillStyle = 'rgba(170,185,200,0.3)'; x.beginPath(); x.arc(cx, cy, r, 0, 6.283); x.fill();
      x.fillStyle = 'rgba(255,255,255,0.55)'; x.beginPath(); x.arc(cx - r * 0.3, cy - r * 0.3, r * 0.32, 0, 6.283); x.fill();
    }
  }

  flake() {
    const x = this.x, cx = Math.random() * 512, cy = Math.random() * 256, r = 1.4 + Math.random() * 2.4;
    x.fillStyle = 'rgba(250,252,255,0.8)';
    for (let k = 0; k < 3; k++) { x.beginPath(); x.arc(cx + (Math.random() - 0.5) * r * 1.6, cy + (Math.random() - 0.5) * r * 1.6, r * (0.5 + Math.random() * 0.5), 0, 6.283); x.fill(); }
  }

  /** Fjerner vand og sne i det stykke, viskerne har fejet over siden sidst. */
  wipe(a0, a1) {
    if (Math.abs(a1 - a0) < 1e-4) return;
    const x = this.x, lo = Math.min(a0, a1) - 0.03, hi = Math.max(a0, a1) + 0.03, R = this.R + 0.02;
    x.globalCompositeOperation = 'destination-out'; x.fillStyle = '#000';
    for (const w of this.wipers) {
      x.beginPath();
      const c = this.toC(w.x, 0.035); x.moveTo(c[0], c[1]);
      for (let k = 0; k <= 6; k++) { const a = lo + ((hi - lo) * k) / 6, q = this.toC(w.x + Math.cos(a) * R, 0.035 + Math.sin(a) * R); x.lineTo(q[0], q[1]); }
      x.closePath(); x.fill();
    }
    x.globalCompositeOperation = 'source-over';
    this.dirty = true;
  }

  update(dt, w, sp) {
    const x = this.x, wet = !!(w.rain || w.snow);
    if (wet) { this.run = true; this.wetT = 12; }
    const spawn = (rate, fn) => { let n = rate * dt; while (n >= 1) { fn(); n--; } if (Math.random() < n) fn(); this.dirty = true; };
    if (w.rain) spawn(30 + sp * 2.5, () => this.drop(sp));
    else if (w.snow) spawn(14 + sp * 1.3, () => this.flake());
    // ruden toerrer, naar det holder op; sne smelter langsomt
    if (this.wetT > 0) {
      this.wetT -= w.rain || w.snow ? 0 : dt;
      x.globalCompositeOperation = 'destination-out';
      x.fillStyle = 'rgba(0,0,0,' + (w.rain ? 0.08 : w.snow ? 0.05 : 0.45) * dt + ')';
      x.fillRect(0, 0, 512, 256);
      x.globalCompositeOperation = 'source-over';
      this.dirty = true;
    }
    // viskerne koerer i regn og sne, hurtigere i fart; holder det op, gør de fejet faerdigt og parkerer
    let phi = 0;
    if (this.run) {
      const T = w.rain ? (sp > 14 ? 0.95 : 1.25) : 1.7;
      this.t += dt;
      if (this.t >= T) { this.t -= T; if (!wet) { this.run = false; this.t = 0; } }
      if (this.run) phi = (this.max * (1 - Math.cos((this.t / T) * Math.PI * 2))) / 2;
      this.wipe(this.phi, phi);
    }
    for (const wp of this.wipers) wp.p.rotation.z = phi;
    this.phi = phi;
    if (this.dirty) { this.tex.needsUpdate = true; this.dirty = false; }
  }
}

/**
 * Bygger kabinens detaljer oven paa grundkabinen i player.js.
 * P: { interior, fpOnly, bodyGrp, swp, swheel, ytI, dark, bodyMat, backWall, oldMirror, screen, screenTex, mirrorTex }
 */
export function buildCabin(kind, K, P) {
  const S = cabinStyle(kind);
  const { interior, fpOnly, bodyGrp, swp, swheel, ytI } = P;
  const cab = K.cab, ex = K.eye[0], px = -ex, dy = K.dash[0], dz = K.dash[1], ey = K.eye[1], ez = K.eye[2], fy = ey - 0.72;
  const trim = lam(S.trim), soft = lam(S.soft), acc = lam(S.accent), seatM = lam(S.seat);
  const chrome = lam('#aeb3b9'), black = lam('#08090a'), grill = lam('#26282c');
  const harn = S.harness ? lam(S.harness) : acc;
  const face = dz + 0.152;           // instrumentbraettets bagside, der vender mod foereren

  // ---- instrumentbraettet: luftdyser, syning, handskerum
  for (const x of [ex - 0.34, -0.19, 0.21, px + 0.34]) {
    if (S.vent === 'slit') break;
    const y = dy - 0.06;
    if (S.vent === 'hex' || S.vent === 'round') {
      const seg = S.vent === 'hex' ? 6 : 18;
      interior.add(cyl(0.048, 0.02, seg, grill, x, y, face, Math.PI / 2));
      interior.add(cyl(0.035, 0.024, seg, black, x, y, face + 0.002, Math.PI / 2));
      interior.add(box(0.07, 0.006, 0.006, S.vent === 'hex' ? acc : grill, x, y, face + 0.016));
    } else {
      interior.add(box(0.15, 0.05, 0.02, grill, x, y, face));
      for (const k of [-1, 0, 1]) interior.add(box(0.14, 0.005, 0.01, chrome, x, y + k * 0.014, face + 0.012));
    }
  }
  if (S.vent === 'slit') {
    interior.add(box(cab.wb * 2 - 0.2, 0.012, 0.01, black, 0, dy + 0.035, face));
    interior.add(box(cab.wb * 2 - 0.1, 0.04, 0.012, soft, 0, dy - 0.03, face));        // lys liste paa tvaers
  }
  if (S.stitch) interior.add(box(cab.wb * 2 - 0.12, 0.006, 0.006, acc, 0, dy + 0.07, face));
  if (kind !== 'roadster') {
    interior.add(box(0.4, 0.1, 0.008, soft, px, dy - 0.065, face));
    interior.add(box(0.07, 0.012, 0.014, chrome, px, dy - 0.03, face + 0.008));
  }

  // ---- infotainment: minikortet vises paa skaermen
  const scr = P.screen;
  const fit = (w, h, x, y, z, rx) => {
    scr.geometry.dispose(); scr.geometry = cropUV(new THREE.PlaneGeometry(w, h), w / h);
    scr.position.set(x, y, z); scr.rotation.set(rx, 0, 0);
    scr.material = new THREE.MeshBasicMaterial({ map: P.screenTex, fog: false });
  };
  if (S.screen === 'small') fit(0.22, 0.13, 0.02, dy + 0.02, dz + 0.26, -0.5);
  else if (S.screen === 'wide') {
    fit(0.44, 0.15, 0.1, dy + 0.17, dz + 0.0, -0.12);
    interior.add(box(0.46, 0.17, 0.025, black, 0.1, dy + 0.17, dz - 0.016, -0.12));
  } else if (S.screen === 'tall') {
    // sidder lavt foran instrumentbraettet, saa den ikke tager udsynet gennem forruden
    fit(0.24, 0.24, 0.03, dy - 0.03, dz + 0.24, -0.38);
    interior.add(box(0.26, 0.26, 0.03, black, 0.03, dy - 0.03, dz + 0.22, -0.38));
  } else {
    // Pandaen har en enkel radio med ravgult display og to drejeknapper
    scr.geometry.dispose(); scr.geometry = new THREE.PlaneGeometry(0.16, 0.045);
    scr.material = new THREE.MeshBasicMaterial({ color: '#ffb347', fog: false });
    scr.position.set(0.02, dy - 0.04, face + 0.012); scr.rotation.set(0, 0, 0);
    interior.add(box(0.26, 0.09, 0.02, black, 0.02, dy - 0.04, face));
    for (const s of [-1, 1]) interior.add(cyl(0.016, 0.02, 14, chrome, 0.02 + s * 0.105, dy - 0.04, face + 0.014, Math.PI / 2));
  }

  // ---- midterkonsollen
  if (S.console) interior.add(box(0.24, 0.06, 0.38, soft, 0, dy - 0.02, ez + 0.05));       // armlaen mellem saederne
  if (S.selector) {
    interior.add(box(0.06, 0.07, 0.12, trim, 0, dy - 0.015, dz + 0.6));
    interior.add(box(0.062, 0.008, 0.05, acc, 0, dy + 0.022, dz + 0.6));
    interior.add(cyl(0.034, 0.025, 20, chrome, 0, dy - 0.035, dz + 0.84));
  }
  if (S.shifter) {
    interior.add(rod(0, dy - 0.05, dz + 0.55, 0, dy + 0.06, dz + 0.6, 0.016, chrome));
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.032, 14, 10), trim); knob.position.set(0, dy + 0.075, dz + 0.6);
    interior.add(knob, cyl(0.026, 0.008, 16, acc, 0, dy + 0.05, dz + 0.598));
  }
  if (S.toggles) {
    // vippekontakter paa raekke og en roed klap over startknappen
    for (let i = 0; i < 6; i++) interior.add(box(0.008, 0.032, 0.008, chrome, -0.1 + i * 0.04, dy - 0.03, dz + 0.32, -0.3));
    interior.add(box(0.04, 0.022, 0.055, lam('#d01020'), 0, dy - 0.035, dz + 0.42));
  }
  if (S.pad) interior.add(box(0.18, 0.006, 0.13, black, 0, dy - 0.045, dz + 0.45));
  if (S.cups) for (const s of [-1, 1]) interior.add(cyl(0.038, 0.012, 16, black, s * 0.05, dy - 0.045, dz + 0.98));
  if (S.dashLever) {
    // Pandaens gearstang sidder hoejt paa midterkonsollen
    interior.add(rod(0.13, dy - 0.17, face, 0.13, dy - 0.1, face + 0.17, 0.018, black));
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 9), black); knob.position.set(0.13, dy - 0.095, face + 0.18);
    interior.add(knob);
  }
  if (S.handbrake) interior.add(box(0.045, 0.045, 0.3, black, 0, dy - 0.02, ez - 0.15, 0.3));

  // ---- ratstamme, gearskiftepaddles og kontaktarme (blink til venstre, viskere til hoejre)
  swp.add(box(0.07, 0.07, 0.3, trim, 0, -0.01, -0.18));
  if (S.paddles) {
    const big = S.paddles === 'big';
    for (const s of [-1, 1]) swp.add(box(big ? 0.09 : 0.065, big ? 0.15 : 0.1, 0.008, big ? chrome : black, s * (big ? 0.19 : 0.17), 0.02, -0.04));
  }
  const stalk = (s) => {
    const g = new THREE.Group(); g.position.set(s * 0.05, -0.03, -0.075);
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.016, 0.016).translate(s * 0.065, 0, 0), black));
    g.add(box(0.03, 0.022, 0.022, grill, s * 0.13, 0, 0));
    swp.add(g); return g;
  };
  const stalks = { blink: stalk(-1), wipe: stalk(1) };
  // rattet: nav, markering kl. 12 og M-striber
  swheel.add(cyl(0.05, 0.03, 16, trim, 0, 0, 0.01, Math.PI / 2));
  if (S.topMark) swheel.add(box(0.024, 0.032, 0.022, acc, 0, 0.155, 0));
  if (S.mstripe) [['#5aa0ff', -0.01], ['#1b2f7a', 0], ['#d01818', 0.01]].forEach(([c, x]) => swheel.add(box(0.008, 0.05, 0.02, lam(c), x, -0.1, 0.004)));

  // ---- doersider: indlaeg, armlaen, haandtag, hoejttaler
  for (const sx of [-1, 1]) {
    const xi = sx * (cab.wb - 0.006);
    interior.add(box(0.012, 0.2, 1.05, soft, xi, dy - 0.17, dz + 0.9));
    interior.add(box(0.09, 0.05, 0.45, soft, sx * (cab.wb - 0.045), dy - 0.29, ez - 0.12));
    interior.add(box(0.07, 0.022, 1.7, S.stitch ? trim : soft, sx * cab.wb, dy + 0.06, dz + 0.95));
    if (S.loops) interior.add(box(0.014, 0.12, 0.035, harn, sx * (cab.wb - 0.014), dy - 0.06, dz + 0.55));       // stofstrop som doeraabner
    else interior.add(box(0.018, 0.03, 0.12, chrome, sx * (cab.wb - 0.014), dy - 0.07, dz + 0.5));
    interior.add(cyl(0.07, 0.01, 16, grill, sx * (cab.wb - 0.008), dy - 0.42, dz + 0.55, 0, 0, Math.PI / 2));
    if (S.crank) {
      interior.add(box(0.015, 0.012, 0.09, chrome, sx * (cab.wb - 0.02), dy - 0.22, dz + 0.75));
      interior.add(cyl(0.012, 0.035, 10, black, sx * (cab.wb - 0.04), dy - 0.22, dz + 0.79, 0, 0, Math.PI / 2));
    }
  }

  // ---- saeder med ryglaen og nakkestoette; bagsaede i M4 og Panda
  const backrest = (x, z, w) => {
    const g = new THREE.Group(); g.position.set(x, fy + 0.27, z); g.rotation.x = 0.2;
    g.add(box(w, 0.66, 0.1, seatM, 0, 0.33, 0));
    if (S.sport) for (const s of [-1, 1]) g.add(box(0.07, 0.56, 0.17, seatM, s * (w / 2 + 0.02), 0.3, -0.03));
    g.add(box(S.sport ? 0.3 : 0.24, 0.2, 0.1, seatM, 0, 0.8, 0.01));
    if (S.stitch) g.add(box(0.1, 0.5, 0.004, acc, 0, 0.3, -0.052));
    if (S.harness) for (const s of [-1, 1]) g.add(box(0.045, 0.62, 0.006, harn, s * 0.1, 0.36, -0.056));
    fpOnly.add(g);          // ryglaenene er hoejere end taget paa de lave biler, saa de vises kun indefra
  };
  interior.add(box(0.5, 0.14, 0.55, seatM, px, fy + 0.2, ez + 0.12));
  backrest(ex, ez + 0.4, 0.46); backrest(px, ez + 0.4, 0.46);
  if (S.harness) interior.add(box(0.46, 0.006, 0.045, harn, px, fy + 0.272, ez + 0.05));
  if (S.rear) {
    interior.add(box(cab.wb * 2 - 0.2, 0.14, 0.45, seatM, 0, fy + 0.26, ez + 0.85));
    const g = new THREE.Group(); g.position.set(0, fy + 0.33, ez + 1.07); g.rotation.x = 0.18;
    g.add(box(cab.wb * 2 - 0.2, 0.55, 0.1, seatM, 0, 0.27, 0));
    for (const s of [-1, 1]) g.add(box(0.22, 0.16, 0.08, seatM, s * 0.38, 0.62, 0.01));
    fpOnly.add(g);
  }

  // ---- loftet: solskaerme, loftlampe og haandtag over passagerdoeren
  for (const s of [-1, 1]) fpOnly.add(box(0.34, 0.02, 0.15, soft, s * 0.37, ytI - 0.02, cab.zt + 0.14));
  fpOnly.add(box(0.22, 0.035, 0.14, trim, 0, ytI - 0.01, cab.zt + 0.42));
  if (S.grab) fpOnly.add(box(0.03, 0.03, 0.24, trim, cab.wt - 0.05, ytI - 0.06, ez + 0.02));

  // ---- bagvaeg med bagrude og bagkappe i bilens farve, saa man kan se bagud
  P.backWall.visible = false;
  const zw = cab.zt + 1.85, wTop = ytI - 0.1, wBot = Math.max(ey - 0.12, fy + 0.6);
  fpOnly.add(box(cab.wb * 2 + 0.16, wBot - fy, 0.05, P.dark, 0, (wBot + fy) / 2, zw));
  fpOnly.add(box(cab.wb * 2 + 0.16, ytI - wTop, 0.05, P.dark, 0, (ytI + wTop) / 2, zw));
  for (const s of [-1, 1]) fpOnly.add(box(0.3, wTop - wBot, 0.05, P.dark, s * (cab.wb - 0.07), (wTop + wBot) / 2, zw));
  const rearEnd = K.bl ? K.bl[4] : zw + 1, deck = rearEnd - zw;
  if (deck > 0.2) fpOnly.add(box(cab.wb * 2 + 0.1, 0.03, deck, P.bodyMat, 0, wBot - 0.06, zw + deck / 2));

  // ---- styrbur i Porschen
  if (S.cage) {
    const cg = lam('#c9ccd1'), t = 0.04, zc = ez + 0.66, X = cab.wt - 0.04, X2 = cab.wb - 0.08, Xa = cab.wt - 0.06, top = ytI - 0.04;
    for (const s of [-1, 1]) {
      fpOnly.add(rod(s * X, fy + 0.05, zc, s * X, top, zc, t, cg));
      fpOnly.add(rod(s * X, top, zc, s * X, fy + 0.3, zc + 0.55, t, cg));
      fpOnly.add(rod(s * X2, dy - 0.22, zc, s * X2, dy - 0.18, cab.zb + 0.45, t, cg));
      fpOnly.add(rod(s * X, top, zc, s * Xa, top, cab.zt + 0.06, t, cg));
      fpOnly.add(rod(s * Xa, top, cab.zt + 0.06, s * (cab.wb - 0.09), cab.yb + 0.05, cab.zb + 0.1, t, cg));
    }
    fpOnly.add(rod(-X, top, zc, X, top, zc, t, cg), rod(-X, fy + 0.12, zc, X, top - 0.02, zc, t, cg));
  }

  // ---- spejle: bakspejlet og to sidespejle. Billedet tegnes af et kamera bag bilen og spejlvendes
  if (P.oldMirror) P.oldMirror.visible = false;
  const mirMat = (i) => new THREE.MeshBasicMaterial({ map: P.mirrorTex[i], fog: false });
  const rm = new THREE.Group(); rm.position.set(0, ytI - 0.13, cab.zt + 0.12); rm.rotation.set(0.12, -0.28, 0);
  rm.add(box(0.25, 0.078, 0.03, trim, 0, 0, 0));
  const rs = new THREE.Mesh(flipU(new THREE.PlaneGeometry(0.234, 0.064)), mirMat(0)); rs.position.z = 0.016; rm.add(rs);
  fpOnly.add(rm, box(0.025, 0.11, 0.025, trim, 0, ytI - 0.06, cab.zt + 0.11));
  const my = Math.max(cab.yb + 0.1, dy + 0.05), mz = cab.zb + 0.24, sides = [];
  for (const [i, sx] of [[1, -1], [2, 1]]) {
    const g = new THREE.Group(); g.position.set(sx * (cab.wb + 0.2), my, mz); g.rotation.y = sx < 0 ? 0.22 : -0.4;
    g.add(box(0.2, 0.125, 0.09, P.bodyMat, 0, 0, -0.01));
    const s = new THREE.Mesh(flipU(new THREE.PlaneGeometry(0.175, 0.1)), mirMat(i)); s.position.z = 0.037; g.add(s);
    bodyGrp.add(g, rod(sx * (cab.wb + 0.02), my - 0.04, mz + 0.03, sx * (cab.wb + 0.12), my - 0.02, mz, 0.035, P.bodyMat));
    sides.push(s);
  }
  const rz = (K.bl ? K.bl[4] : 2.3) + 0.3, mx = cab.wb + 0.26;
  const mirrors = [
    { surf: rs, rt: 0, pos: [0, ey + 0.12, rz], tgt: [0, ey - 0.6, rz + 40], fov: 11, aspect: 0.234 / 0.064 },
    { surf: sides[0], rt: 1, pos: [-mx, my + 0.05, mz + 0.1], tgt: [-mx - 7, my - 0.9, mz + 40], fov: 17, aspect: 1.75 },
    { surf: sides[1], rt: 2, pos: [mx, my + 0.05, mz + 0.1], tgt: [mx + 7, my - 0.9, mz + 40], fov: 17, aspect: 1.75 },
  ];

  // ---- forruden med viskere
  const shield = new Shield(cab, ytI, black);
  fpOnly.add(shield.grp);

  return { mirrors, shield, stalks };
}
