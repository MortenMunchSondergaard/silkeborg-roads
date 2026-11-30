const TILE = 800;

function bbox(p) {
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (let i = 0; i < p.length; i += 2) { if (p[i] < x0) x0 = p[i]; if (p[i] > x1) x1 = p[i]; if (p[i + 1] < z0) z0 = p[i + 1]; if (p[i + 1] > z1) z1 = p[i + 1]; }
  return [x0, z0, x1, z1];
}
function line(x, pts) {
  x.beginPath();
  x.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) x.lineTo(pts[i], pts[i + 1]);
}

export class Hud {
  constructor(map, g) {
    this.map = map; this.g = g;
    this.mini = document.getElementById('minimap');
    this.mx = this.mini.getContext('2d');
    this.el = (id) => document.getElementById(id);
    this.speedEl = this.el('speed'); this.gearEl = this.el('gear'); this.limitEl = this.el('limit');
    this.streetEl = this.el('street'); this.nextEl = this.el('next'); this.msgEl = this.el('msg');
    this.destEl = this.el('dest'); this.big = this.el('bigmap');
    this.msgT = 0;

    // kortlag med afgraensningsbokse, saa kun det synlige tegnes
    const F = (p, extra) => ({ p, b: bbox(p), ...extra });
    this.layers = {
      green: map.green.filter((a) => !a.i).map((a) => F(a.p, { forest: a.k === 'forest' })),
      water: map.water.map((p) => F(p)),
      isl: map.green.filter((a) => a.i).map((a) => F(a.p)),
      build: map.buildings.map((b) => F(b.p)),
      rails: map.rails.map((p) => F(p)),
      paths: map.paths.map((p) => F(p.p)),
      areas: map.areas.map((p) => F(p)),
      minor: map.minor.map((m) => F(m.p, { w: m.w, ped: m.k === 'p' })),
      roads: g.edges.map((e) => F(e.pts, { w: e.w, c: e.c })),
      race: (map.race ? map.race.ways : []).map((w) => F(w.p, { w: w.w })),
    };
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (const b of this.layers.build) { x0 = Math.min(x0, b.b[0]); x1 = Math.max(x1, b.b[2]); z0 = Math.min(z0, b.b[1]); z1 = Math.max(z1, b.b[3]); }
    this.bounds = [x0 - 250, z0 - 250, x1 + 250, z1 + 250];
    this.tiles = new Map();

    // navne til det store kort
    const best = new Map();
    for (const e of g.edges) if (e.n && e.c >= 3) { const b = best.get(e.n); if (!b || e.len > b.len) best.set(e.n, e); }
    this.roadLabels = [];
    for (const [name, e] of best) {
      const i = Math.floor(e.pts.length / 4) * 2, j = Math.min(e.pts.length - 2, i + 2), k = Math.max(0, j - 2);
      let ang = Math.atan2(e.pts[j + 1] - e.pts[k + 1], e.pts[j] - e.pts[k]);
      if (ang > Math.PI / 2) ang -= Math.PI; if (ang < -Math.PI / 2) ang += Math.PI;
      this.roadLabels.push({ name, x: e.pts[k], z: e.pts[k + 1], ang, c: e.c, len: e.len });
    }
    this.towns = [{ name: 'Silkeborg', x: 82, z: -255 }, { name: 'Voel', x: map.voel[0], z: map.voel[1] }];
    for (const [x, z, name] of map.places || []) if (!this.towns.some((t) => t.name === name)) this.towns.push({ name, x, z });
    if (map.race) this.towns.push({ name: 'Jyllandsringen', x: map.race.lap[0], z: map.race.lap[1] });
  }

  /** Tegner kortudsnittet [x0,z0,x1,z1]; konteksten skal allerede vaere transformeret til verdenskoordinater. */
  drawRegion(x, r, detail) {
    const hit = (f) => f.b[2] >= r[0] && f.b[0] <= r[2] && f.b[3] >= r[1] && f.b[1] <= r[3];
    const L = this.layers;
    x.fillStyle = '#e4e7dc'; x.fillRect(r[0], r[1], r[2] - r[0], r[3] - r[1]);
    for (const f of L.green) if (hit(f)) { x.fillStyle = f.forest ? '#a9cf9a' : '#c6e2b0'; line(x, f.p); x.closePath(); x.fill(); }
    x.fillStyle = '#9cc3e6';
    for (const f of L.water) if (hit(f)) { line(x, f.p); x.closePath(); x.fill(); }
    x.fillStyle = '#c6e2b0';
    for (const f of L.isl) if (hit(f)) { line(x, f.p); x.closePath(); x.fill(); }
    x.fillStyle = '#cfc8bd';
    for (const f of L.build) if (hit(f)) { line(x, f.p); x.closePath(); x.fill(); }
    x.lineCap = 'round'; x.lineJoin = 'round';
    x.strokeStyle = '#8a8a8a'; x.lineWidth = detail ? 2.5 : 6; x.setLineDash(detail ? [8, 6] : [24, 18]);
    for (const f of L.rails) if (hit(f)) { line(x, f.p); x.stroke(); }
    x.setLineDash([]);
    if (detail) {
      x.strokeStyle = '#f3efe6'; x.lineWidth = 1.5;
      for (const f of L.paths) if (hit(f)) { line(x, f.p); x.stroke(); }
      x.fillStyle = '#efe6d4';
      for (const f of L.areas) if (hit(f)) { line(x, f.p); x.closePath(); x.fill(); }
      for (const f of L.minor) if (hit(f)) { x.strokeStyle = f.ped ? '#efe6d4' : '#ffffff'; x.lineWidth = Math.max(2.5, f.w * 0.8); line(x, f.p); x.stroke(); }
    }
    const grow = detail ? 0 : 9;
    x.strokeStyle = '#4a4d52';
    for (const f of L.race) if (hit(f)) { x.lineWidth = f.w + (detail ? 0 : 8); line(x, f.p); x.stroke(); }
    for (let pass = 0; pass < 2; pass++) for (let c = 1; c <= 5; c++) for (const f of L.roads) {
      if (f.c !== c || !hit(f)) continue;
      if (!detail && c < 2) continue;
      const big = c >= 3 ? grow : grow * 0.3;
      if (pass === 0) { x.strokeStyle = '#9a9a9a'; x.lineWidth = f.w + 5 + big; }
      else { x.strokeStyle = c >= 4 ? '#f7d488' : c === 3 ? '#fff3b8' : '#ffffff'; x.lineWidth = f.w + 2.5 + big; }
      line(x, f.p); x.stroke();
    }
  }

  tile(tx, tz) {
    const k = tx + ',' + tz;
    let t = this.tiles.get(k);
    if (!t) {
      t = document.createElement('canvas');
      t.width = t.height = TILE;
      const x = t.getContext('2d');
      x.translate(-tx * TILE, -tz * TILE);
      this.drawRegion(x, [tx * TILE, tz * TILE, (tx + 1) * TILE, (tz + 1) * TILE], true);
      this.tiles.set(k, t);
      if (this.tiles.size > 14) this.tiles.delete(this.tiles.keys().next().value);
    }
    return t;
  }

  /** Omregner et klik paa det store kort til verdenskoordinater (null uden for kortet). */
  mapToWorld(ev) {
    const v = this.view;
    if (!v) return null;
    const r = this.big.getBoundingClientRect();
    const x = v.B[0] + ((ev.clientX - r.left) * v.dpr - v.ox) / v.k, z = v.B[1] + ((ev.clientY - r.top) * v.dpr - v.oy) / v.k;
    return x < v.B[0] || x > v.B[2] || z < v.B[1] || z > v.B[3] ? null : [x, z];
  }

  message(text, secs = 4) { this.msgEl.textContent = text; this.msgEl.classList.remove('bad'); this.msgEl.classList.add('show'); this.msgT = secs; }

  /** Balancemaaler under stejl: markoeren skal holdes i det groenne felt ved balancepunktet. */
  wheelie(th, bal, fall) {
    const el = this.el('wheelie');
    el.classList.toggle('hidden', th < 0.03);
    if (th < 0.03) return;
    this.el('wmark').style.left = Math.min(100, (th / fall) * 100) + '%';
    const z = this.el('wzone');
    z.style.left = ((bal - 0.13) / fall) * 100 + '%'; z.style.width = (0.26 / fall) * 100 + '%';
    this.el('wdeg').textContent = Math.round((th * 180) / Math.PI) + '°';
  }

  /** Banner under politijagt (tom tekst skjuler det). */
  chase(text) {
    const el = this.el('chase');
    if (el.textContent !== text) el.textContent = text;
    el.classList.toggle('hidden', !text);
  }

  /** Kørefejl: roed besked og liste over de seneste fejl. */
  fault(text, count, log) {
    this.message('Kørefejl: ' + text, 4.5);
    this.msgEl.classList.add('bad');
    const el = this.el('faults');
    el.classList.remove('hidden');
    el.innerHTML = '';
    const h = document.createElement('b'); h.textContent = 'Kørefejl: ' + count; el.appendChild(h);
    for (const t of log) { const d = document.createElement('div'); d.textContent = t; el.appendChild(d); }
  }

  update(dt, player, info) {
    if (this.msgT > 0) { this.msgT -= dt; if (this.msgT <= 0) this.msgEl.classList.remove('show'); }
    this.speedEl.textContent = Math.round(Math.abs(player.v) * 3.6);
    this.el('blL').classList.toggle('on', player.blinkOn && player.blink < 0);
    this.el('blR').classList.toggle('on', player.blinkOn && player.blink > 0);
    this.gearEl.textContent = !player.cfg.car && !player.cfg.motor ? 'EL' : player.gear === 'R' ? 'R' : player.gear === 'N' ? 'N' : player.cfg.ev ? 'D · EL' : (player.manual ? 'M' : 'D') + (player.gearNo || 1);
    if (info) {
      this.streetEl.textContent = info.street || '';
      this.streetEl.style.visibility = info.street ? 'visible' : 'hidden';
      this.nextEl.textContent = info.navi || (info.next ? 'Næste kryds: ' + info.next : '');
      this.nextEl.classList.toggle('navi', !!info.navi);
      this.limitEl.textContent = info.limit || '';
      this.limitEl.style.visibility = info.limit ? 'visible' : 'hidden';
      this.limitEl.classList.toggle('over', !!info.limit && Math.abs(player.v) * 3.6 > info.limit + 4);
      this.destEl.textContent = info.dest || '';
      const lapEl = this.el('lap');
      lapEl.textContent = info.lap || '';
      lapEl.classList.toggle('hidden', !info.lap);
    }
  }

  drawMini(player, lists) {
    const x = this.mx, W = this.mini.width, R = W / 2, zoom = 1.25 * (W / 220), py = R * 1.3;
    x.save();
    x.clearRect(0, 0, W, W);
    x.beginPath(); x.arc(R, R, R - 2, 0, Math.PI * 2); x.clip();
    x.fillStyle = '#e4e7dc'; x.fillRect(0, 0, W, W);
    x.translate(R, py); x.rotate(-player.h); x.scale(zoom, zoom);
    x.translate(-player.cx, -player.cz);
    const rr = 200;
    for (let tx = Math.floor((player.cx - rr) / TILE); tx <= Math.floor((player.cx + rr) / TILE); tx++)
      for (let tz = Math.floor((player.cz - rr) / TILE); tz <= Math.floor((player.cz + rr) / TILE); tz++)
        x.drawImage(this.tile(tx, tz), tx * TILE, tz * TILE, TILE + 0.5, TILE + 0.5);
    for (const [cars, col, r] of lists) {
      x.fillStyle = col;
      for (const c of cars) {
        if (!c.seg || Math.abs(c.rx - player.cx) > 150 || Math.abs(c.rz - player.cz) > 170) continue;
        x.beginPath(); x.arc(c.rx, c.rz, r, 0, 6.3); x.fill();
      }
    }
    // GPS-ruten
    const gps = this.gps;
    if (gps && gps.active) {
      const P = gps.pts;
      x.strokeStyle = 'rgba(30,110,255,.85)'; x.lineWidth = 5; x.lineCap = 'round'; x.lineJoin = 'round';
      x.beginPath(); x.moveTo(player.cx, player.cz);
      for (let i = (gps.idx + 1) * 2; i < P.length; i += 2) x.lineTo(P[i], P[i + 1]);
      x.stroke();
      x.fillStyle = '#d0142c'; x.beginPath(); x.arc(gps.dest.x, gps.dest.z, 5, 0, 6.3); x.fill();
    }
    for (const ctrl of this.g.ctrls) {
      if (Math.abs(ctrl.x - player.cx) > 150 || Math.abs(ctrl.z - player.cz) > 170) continue;
      x.fillStyle = '#111'; x.beginPath(); x.arc(ctrl.x, ctrl.z, 5.5, 0, 6.3); x.fill();
      x.fillStyle = '#ffcf33'; x.beginPath(); x.arc(ctrl.x, ctrl.z, 3.2, 0, 6.3); x.fill();
    }
    x.restore();
    const s = W / 220;
    x.fillStyle = '#d0142c'; x.strokeStyle = '#fff'; x.lineWidth = 2 * s;
    x.beginPath(); x.moveTo(R, py - 10 * s); x.lineTo(R + 7 * s, py + 8 * s); x.lineTo(R, py + 4 * s); x.lineTo(R - 7 * s, py + 8 * s); x.closePath(); x.fill(); x.stroke();
    x.font = `700 ${13 * s}px Helvetica, Arial`; x.textAlign = 'center'; x.textBaseline = 'middle';
    // nord
    const nx = R - Math.sin(player.h) * (R - 15 * s), ny = R - Math.cos(player.h) * (R - 15 * s);
    x.fillStyle = '#fff'; x.beginPath(); x.arc(nx, ny, 10 * s, 0, 6.3); x.fill();
    x.fillStyle = '#c0102a'; x.fillText('N', nx, ny + 1);
    // retning mod Voel
    const vx = this.map.voel[0] - player.cx, vz = this.map.voel[1] - player.cz;
    if (Math.hypot(vx, vz) > 250) {
      const a = Math.atan2(vx, -vz) - player.h;
      const mx = R + Math.sin(a) * (R - 15 * s), my = R - Math.cos(a) * (R - 15 * s);
      x.fillStyle = '#1c4f8f'; x.beginPath(); x.arc(mx, my, 10 * s, 0, 6.3); x.fill();
      x.fillStyle = '#fff'; x.fillText('V', mx, my + 1);
    }
    x.strokeStyle = 'rgba(20,20,20,.75)'; x.lineWidth = 4 * s; x.beginPath(); x.arc(R, R, R - 2 * s, 0, 6.3); x.stroke();
  }

  showBig(player, show) {
    const cv = this.big;
    cv.style.display = show ? 'block' : 'none';
    if (!show) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = innerWidth * dpr; cv.height = innerHeight * dpr;
    const x = cv.getContext('2d');
    x.fillStyle = 'rgba(15,20,25,.92)'; x.fillRect(0, 0, cv.width, cv.height);
    const B = this.bounds, bw = B[2] - B[0], bh = B[3] - B[1];
    const k = Math.min(cv.width / bw, (cv.height - 40 * dpr) / bh) * 0.97;
    const ox = (cv.width - bw * k) / 2, oy = (cv.height - 30 * dpr - bh * k) / 2;
    x.save();
    x.beginPath(); x.rect(ox, oy, bw * k, bh * k); x.clip();
    x.translate(ox, oy); x.scale(k, k); x.translate(-B[0], -B[1]);
    this.drawRegion(x, B, false);
    x.restore();
    const P = (wx, wz) => [ox + (wx - B[0]) * k, oy + (wz - B[1]) * k];
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
    for (const l of this.roadLabels) {
      if (l.c < 4 && l.len < 420) continue;
      const [sx, sy] = P(l.x, l.z);
      x.save(); x.translate(sx, sy); x.rotate(l.ang);
      x.font = `${l.c >= 4 ? 600 : 400} ${(l.c >= 4 ? 10 : 8.5) * dpr}px Helvetica, Arial`;
      x.strokeStyle = 'rgba(255,255,255,.9)'; x.lineWidth = 3 * dpr; x.strokeText(l.name, 0, 0);
      x.fillStyle = '#222'; x.fillText(l.name, 0, 0);
      x.restore();
    }
    x.font = `800 ${17 * dpr}px Helvetica, Arial`;
    for (const p of this.towns) {
      const [sx, sy] = P(p.x, p.z);
      x.strokeStyle = 'rgba(255,255,255,.95)'; x.lineWidth = 4 * dpr; x.strokeText(p.name, sx, sy - 14 * dpr);
      x.fillStyle = '#1c4f8f'; x.fillText(p.name, sx, sy - 14 * dpr);
    }
    const gps = this.gps;
    if (gps && gps.active) {
      x.strokeStyle = 'rgba(30,110,255,.9)'; x.lineWidth = 4 * dpr; x.lineCap = 'round'; x.lineJoin = 'round';
      x.beginPath();
      for (let i = gps.idx * 2; i < gps.pts.length; i += 2) { const [sx, sy] = P(gps.pts[i], gps.pts[i + 1]); if (i === gps.idx * 2) x.moveTo(sx, sy); else x.lineTo(sx, sy); }
      x.stroke();
      const [dx, dy] = P(gps.dest.x, gps.dest.z);
      x.fillStyle = '#d0142c'; x.strokeStyle = '#fff'; x.lineWidth = 2 * dpr;
      x.beginPath(); x.moveTo(dx, dy); x.lineTo(dx, dy - 22 * dpr); x.stroke();
      x.beginPath(); x.moveTo(dx, dy - 22 * dpr); x.lineTo(dx + 14 * dpr, dy - 17 * dpr); x.lineTo(dx, dy - 12 * dpr); x.closePath(); x.fill(); x.stroke();
    }
    const [px, py] = P(player.cx, player.cz);
    x.save(); x.translate(px, py); x.rotate(player.h);
    x.fillStyle = '#d0142c'; x.strokeStyle = '#fff'; x.lineWidth = 2.5 * dpr;
    const s = dpr * 1.3;
    x.beginPath(); x.moveTo(0, -11 * s); x.lineTo(8 * s, 9 * s); x.lineTo(0, 4 * s); x.lineTo(-8 * s, 9 * s); x.closePath(); x.fill(); x.stroke();
    x.restore();
    x.fillStyle = '#fff'; x.font = `600 ${14 * dpr}px Helvetica, Arial`;
    x.fillText('Klik: bliv sendt derhen  ·  Højreklik: sæt GPS-rute (højreklik på flaget fjerner den)  ·  M lukker kortet', cv.width / 2, cv.height - 18 * dpr);
    this.view = { ox, oy, k, dpr, B };
  }
}

/**
 * Syntetisk motorlyd. Motoren bygges som en hel arbejdscyklus (to krumtapomdrejninger): grundtonen er
 * omdr/120 Hz, og overtonerne ved cylinderantallet og dets multipla er taendingerne. Faste resonanser
 * (udstoedning og karrosseri) giver klangen, saa tonehoejden tydeligt foelger omdrejningerne.
 */
import { LoopEngine } from './samples.js';

export class EngineSound {
  constructor() { this.on = true; this.ctx = null; this.prevThr = 0; this.crackle = 0; this.cyl = 0; }

  wave(cyl, bright) {
    const N = 128, re = new Float32Array(N), im = new Float32Array(N);
    let seed = cyl * 7 + (bright ? 3 : 1);
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let k = 1; k < N; k++) {
      const m = k / cyl, roll = Math.pow(m + 0.35, bright ? 0.75 : 1.5);
      let a;
      if (k % cyl === 0) a = 1.0 / roll;                         // taendingsfrekvensen og dens overtoner
      else if (k % (cyl / 2) === 0) a = 0.5 / roll;              // halv taendingsfrekvens: den dybe brummen
      else if (cyl >= 12 && k % (cyl / 4) === 0) a = 0.2 / roll;
      else a = (bright ? 0.07 : 0.04) / roll;                    // ujaevnheder mellem cylindrene
      const ph = rnd() * Math.PI * 2;
      re[k] = a * Math.cos(ph); im[k] = a * Math.sin(ph);
    }
    return this.ctx.createPeriodicWave(re, im);
  }

  start() {
    if (this.ctx) return;
    try {
      const ctx = (this.ctx = new (window.AudioContext || window.webkitAudioContext)());
      this.waves = { 12: [this.wave(12, true), this.wave(12, false)], 6: [this.wave(6, true), this.wave(6, false)] };
      const osc = (gain) => { const o = ctx.createOscillator(), g = ctx.createGain(); g.gain.value = gain; o.connect(g); o.start(); return { o, g }; };
      this.oOn = osc(0); this.oOn2 = osc(0); this.oOff = osc(0);
      const pre = ctx.createGain(); pre.gain.value = 1;
      for (const p of [this.oOn, this.oOn2, this.oOff]) p.g.connect(pre);
      this.lp = ctx.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.Q.value = 0.9;
      const f1 = ctx.createBiquadFilter(); f1.type = 'peaking'; f1.frequency.value = 310; f1.Q.value = 1.1; f1.gain.value = 7;
      const f2 = ctx.createBiquadFilter(); f2.type = 'peaking'; f2.frequency.value = 880; f2.Q.value = 1.4; f2.gain.value = 5;
      const f3 = ctx.createBiquadFilter(); f3.type = 'peaking'; f3.frequency.value = 2300; f3.Q.value = 1.6; f3.gain.value = 3;
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 55;
      const shaper = ctx.createWaveShaper(), curve = new Float32Array(1024);
      for (let i = 0; i < 1024; i++) curve[i] = Math.tanh((i / 512 - 1) * 1.6);
      shaper.curve = curve; shaper.oversample = '2x';
      this.eng = ctx.createGain(); this.eng.gain.value = 0;
      pre.connect(this.lp); this.lp.connect(f1); f1.connect(f2); f2.connect(f3); f3.connect(hp); hp.connect(shaper); shaper.connect(this.eng);
      // stoej: indsugning/turbo, knald i udstoedningen og daekhvin
      const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const noise = ctx.createBufferSource(); noise.buffer = buf; noise.loop = true; noise.start();
      this.nbp = ctx.createBiquadFilter(); this.nbp.type = 'bandpass'; this.nbp.frequency.value = 1800; this.nbp.Q.value = 0.7;
      this.hiss = ctx.createGain(); this.hiss.gain.value = 0;
      noise.connect(this.nbp); this.nbp.connect(this.hiss);
      this.pbp = ctx.createBiquadFilter(); this.pbp.type = 'bandpass'; this.pbp.frequency.value = 420; this.pbp.Q.value = 0.9;
      this.pop = ctx.createGain(); this.pop.gain.value = 0;
      noise.connect(this.pbp); this.pbp.connect(this.pop);
      // det skarpe smaeld i hvert knald (burble-tune)
      const cbp = ctx.createBiquadFilter(); cbp.type = 'bandpass'; cbp.frequency.value = 2300; cbp.Q.value = 0.7;
      this.crack = ctx.createGain(); this.crack.gain.value = 0;
      noise.connect(cbp); cbp.connect(this.crack);
      const sbp = ctx.createBiquadFilter(); sbp.type = 'bandpass'; sbp.frequency.value = 1250; sbp.Q.value = 4;
      this.screech = ctx.createGain(); this.screech.gain.value = 0;
      noise.connect(sbp); sbp.connect(this.screech);
      // elmotor
      const mk = (type) => { const o = ctx.createOscillator(); o.type = type; const g = ctx.createGain(); g.gain.value = 0; o.connect(g); o.start(); return { o, g }; };
      this.el = mk('sine'); this.el2 = mk('triangle');
      this.master = ctx.createGain(); this.master.gain.value = 0.8;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14; comp.ratio.value = 4;
      for (const n of [this.eng, this.hiss, this.pop, this.crack, this.screech, this.el.g, this.el2.g]) n.connect(this.master);
      this.grains = {};
      this.master.connect(comp); comp.connect(ctx.destination);
    } catch (e) { this.ctx = null; }
  }

  /** Horn: to toner som et rigtigt bilhorn. */
  horn(on) {
    if (!this.ctx || on === this.hornOn) return;
    this.hornOn = on;
    if (!this.hornG) {
      const ctx = this.ctx;
      this.hornG = ctx.createGain(); this.hornG.gain.value = 0;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400;
      for (const f of [415, 520]) { const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = f; o.connect(lp); o.start(); }
      lp.connect(this.hornG); this.hornG.connect(ctx.destination);
    }
    this.hornG.gain.setTargetAtTime(on && this.on ? 0.11 : 0, this.ctx.currentTime, 0.015);
  }
  /** Klik fra blinklysrelaeet. */
  tick(high) {
    if (!this.ctx || !this.on) return;
    const ctx = this.ctx, t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'square'; o.frequency.value = high ? 1900 : 1400;
    g.gain.setValueAtTime(0.05, t); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.03);
    o.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + 0.04);
  }

  update(player, active, dt) {
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') this.ctx.resume();
    const t = this.ctx.currentTime, on = this.on && active, ev = !!player.cfg.ev, bike = (!player.cfg.car && !player.cfg.motor) || ev;
    const K = player.cfg, S = K.snd || { ord: 1, scream: 0, lp: 3000, gain: 0, popRpm: 1e9, popLen: 0, popRate: 0, popF: 500, popGain: 0, turbo: 0 };
    const cyl = S.cyl || (S.ord < 1 ? 6 : 12);
    if (!this.waves[cyl]) this.waves[cyl] = [this.wave(cyl, true), this.wave(cyl, false)];
    if (cyl !== this.cyl) {
      this.cyl = cyl;
      this.oOn.o.setPeriodicWave(this.waves[cyl][0]); this.oOn2.o.setPeriodicWave(this.waves[cyl][0]); this.oOff.o.setPeriodicWave(this.waves[cyl][1]);
    }
    const thr = player.throttle, rpm = player.rpm, rn = Math.min(1, Math.max(0, (rpm - K.idle) / Math.max(1, K.red - K.idle)));
    const f0 = rpm / 120;                                         // én arbejdscyklus = to omdrejninger
    this.oOn.o.frequency.setTargetAtTime(f0, t, 0.025);
    this.oOn2.o.frequency.setTargetAtTime(f0 * 1.004, t, 0.025);
    this.oOff.o.frequency.setTargetAtTime(f0, t, 0.025);
    // paa gas: lys og hidsig klang. Uden gas: daempet og rund
    this.oOn.g.gain.setTargetAtTime(0.25 + thr * 0.75, t, 0.05);
    this.oOn2.g.gain.setTargetAtTime(thr * 0.45, t, 0.05);
    this.oOff.g.gain.setTargetAtTime(1 - thr * 0.6, t, 0.05);
    this.lp.frequency.setTargetAtTime(700 + rn * S.lp * 1.3 + thr * 2600, t, 0.05);
    // optagede motorloekker i stedet for den udregnede motor, naar bilen har dem
    let sampled = false;
    if (S.loops) {
      let G = this.grains[S.loops];
      if (!G) G = this.grains[S.loops] = new LoopEngine(this.ctx, this.master, S.loops, S.loopN || 10);
      sampled = G.ready;
    }
    for (const k in this.grains) {
      const g = this.grains[k];
      if (k === S.loops) g.update(rpm * (S.pitch || 1), on ? (0.34 + thr * 0.5 + rn * 0.16) * (S.lgain || 1) * (this.crackle > 0 ? S.duck || 1 : 1) : 0, thr, rn, S.lope || 0, S.lopeV2 ? rpm / 120 : 0, S.lopeFade);   // motoren daempes lidt, mens det knalder
      else g.update(1000, 0, 0, 0);
    }
    this.eng.gain.setTargetAtTime(on && !bike && !sampled ? (S.dyn ? 0.09 + thr * 0.3 + rn * 0.1 : 0.16 + thr * 0.2 + rn * 0.12) * S.gain : 0, t, 0.06);
    this.nbp.frequency.setTargetAtTime(S.turbo ? 3200 + rn * 3500 : 1800 + rn * 1500, t, 0.1);
    this.nbp.Q.value = S.turboQ || 0.7;                           // hoej Q: turboen fløjter i stedet for at suse
    this.hiss.gain.setTargetAtTime(on && !bike ? thr * rn * (0.05 + S.turbo * 1.2) : 0, t, 0.08);
    this.pbp.frequency.setTargetAtTime(S.popF, t, 0.05);
    this.pbp.Q.value = S.popQ || 0.9;
    // knald og burble naar man slipper speederen
    const bang = (a, len, big) => {
      this.pop.gain.cancelScheduledValues(t);
      this.pop.gain.setValueAtTime(a * S.popGain, t);
      this.pop.gain.exponentialRampToValueAtTime(0.001, t + len);
      if (S.crack) {
        this.crack.gain.cancelScheduledValues(t);
        this.crack.gain.setValueAtTime(a * S.crack * (big ? 1.5 : 1), t);
        this.crack.gain.exponentialRampToValueAtTime(0.001, t + len * 0.45);
      }
      if (S.thump) {
        const o = this.ctx.createOscillator(), g = this.ctx.createGain();
        o.frequency.setValueAtTime(S.popF * (big ? 0.5 : 0.55 + Math.random() * 0.25), t);
        o.frequency.exponentialRampToValueAtTime(S.popF * 0.2, t + len * 1.4);
        g.gain.setValueAtTime(a * S.thump * (big ? 1.6 : 1), t); g.gain.exponentialRampToValueAtTime(0.001, t + len * 1.5);
        o.connect(g); g.connect(this.master); o.start(t); o.stop(t + len * 1.6);
      }
    };
    // slip af speederen: ogsaa naar en pedal slippes gradvist over op til et halvt sekund (ikke kun tastaturets brat fra 1 til 0)
    this.hiThrT = thr > 0.5 ? 0.5 : Math.max(0, (this.hiThrT || 0) - dt);
    const lifted = !bike && this.hiThrT > 0 && thr < 0.12 && this.prevThr >= 0.12;
    if (lifted) this.hiThrT = 0;
    if (lifted && rpm > S.popRpm) { this.crackle = S.popLen; if (S.backfire && on && rn > 0.45) bang(S.backfire, 0.11, true); }
    // turboen blaeser af, naar man slipper gassen under ladetryk
    if (lifted && S.bov && rn > 0.3 && on) { this.bovT = 0.28; }
    if (this.bovT > 0) { this.bovT -= dt; this.hiss.gain.setTargetAtTime(S.bov * Math.max(0, this.bovT / 0.28), t, 0.02); }
    // smaeld ved gearskift under fuld gas
    const gn = player.gearNo || 1;
    if (S.shift && on && !bike && gn > (this.prevGear || 1) && thr > 0.6) {
      bang(0.5 * S.shift, 0.07, false);
    }
    this.prevGear = gn;
    if (thr > 0.3) this.crackle = Math.min(this.crackle, 0);
    this.prevThr = thr;
    if (this.crackle > 0) {
      this.crackle -= dt;
      // taet som et maskingevaer ved hoeje omdrejninger, mere spredt naar de falder
      const rate = S.rpmRate ? Math.max(5, (rpm - 1500) / S.rpmRate) : S.popRate;
      if (S.rpmRate && rpm < S.popRpm - 600) this.crackle = 0;
      if (on && !bike && Math.random() < dt * rate) {
        const big = Math.random() < (S.bigP || 0.18);
        bang((0.35 + Math.random() * 0.65) * (big ? 1.7 : 1), (S.rpmRate ? 0.022 + Math.random() * 0.04 : 0.035 + Math.random() * 0.07) * (big ? 2.2 : 1), big);
      }
    }
    this.screech.gain.setTargetAtTime(on && (!bike || ev) ? Math.max(player.spin || 0, (player.skid || 0) * 0.85) * 0.16 : 0, t, 0.08);      // hjulspin og daek, der ikke kan holde i svinget
    const sp = Math.abs(player.v);
    // elbilen hviner dybere og kraftigere end cyklen, og der kommer vindsus ved hoej fart
    // hybrid (AMG ONE): elmotoren hviner hoejt og stiger med farten, kraftigst paa gas og naar den genvinder energi under opbremsning
    const hy = S.hybrid && !bike ? S.hybrid : 0;
    this.el.o.frequency.setTargetAtTime(hy ? Math.min(2800, 380 + sp * 38) : ev ? 210 + sp * 26 : 160 + sp * 55, t, 0.05);
    this.el2.o.frequency.setTargetAtTime(hy ? Math.min(5600, 760 + sp * 76) : ev ? 420 + sp * 52 : 320 + sp * 110, t, 0.05);
    this.el.g.gain.setTargetAtTime(on && bike ? (ev ? 0.035 + thr * 0.12 : 0.02 + thr * 0.05) * Math.min(1, sp / 3 + 0.3) : on && hy ? hy * (0.012 + thr * 0.03 + (player.braking ? 0.025 : 0)) * Math.min(1, sp / 4) : 0, t, 0.08);
    this.el2.g.gain.setTargetAtTime(on && bike ? thr * (ev ? 0.05 : 0.015) : on && hy ? hy * thr * 0.012 * Math.min(1, sp / 4) : 0, t, 0.08);
    if (ev) { this.nbp.frequency.setTargetAtTime(900 + sp * 14, t, 0.1); this.hiss.gain.setTargetAtTime(on ? Math.min(0.16, sp * sp * 0.00003) : 0, t, 0.1); }
  }
}
