import * as THREE from 'three';
import { pathAt } from './geo.js';
import { LIFT } from './world.js';
import { vehicleGeometries, bikeGeometries } from './carmodel.js';

// andel af hver slags koeretoej i biltrafikken
const MIX = [['car', 0.37], ['hatch', 0.2], ['suv', 0.13], ['van', 0.12], ['truck', 0.09], ['bus', 0.06], ['police', 0.03]];

const A = 1.9, B = 2.6, S0 = 2.2, TH = 1.3;
const BIKE_COLORS = ['#e8e8e8', '#d23b3b', '#2f6fd0', '#f0c330', '#2b2b2e', '#3fa66b', '#e07b2a', '#8a4fc7'];
const COLORS = ['#e9e9e9', '#e9e9e9', '#1d1f22', '#1d1f22', '#8b8f94', '#8b8f94', '#5c6166', '#22406e', '#7a1620', '#b9b4a6', '#2f4f3a', '#3a6ea5', '#a34b1e'];
const _o = {};

/** Oevrige trafikanter: foelger vognbanerne, holder afstand, vigepligt og roedt lys. */
export class Traffic {
  constructor(g, scene, count, rng, kind = 'car') {
    this.g = g; this.rng = rng; this.cars = []; this.kind = kind;
    this.limit = count; this.speedMul = 1;
    const bike = (this.bike = kind === 'bike');
    this.lk = bike ? 'bikes' : 'cars'; this.rk = bike ? 'resB' : 'res';
    
    this.spawnable = [];
    for (const e of g.edges) {
      if (bike && e.ms > 60) continue;
      for (const d of [0, 1]) for (const p of e.lanes[d]) if (p.len > 25) {
        if (bike && p.lane !== e.lanes[d].length - 1) continue;
        const o = {}; pathAt(p, p.len / 2, o); p.mx = o.x; p.mz = o.z;
        this.spawnable.push(p);
      }
    }
    this.dummy = new THREE.Object3D();
    this.dummy.rotation.order = 'YXZ';
    this.H = () => 0;
    this.cOn = new THREE.Color('#ff2a1a'); this.cOff = new THREE.Color('#5a0a0a');
    // fordel koeretoejerne paa typer; hver type har sit eget saet instansierede masker
    const defs = bike ? [['bike', 1]] : MIX, per = defs.map(() => []);
    for (let i = 0; i < count; i++) {
      let r = rng(), ti = 0;
      while (ti < defs.length - 1 && r > defs[ti][1]) { r -= defs[ti][1]; ti++; }
      const c = { i, v: 0, s: 0, x: 0, z: 0, rx: 0, rz: 0, off: 0, dx: 0, dz: 1, hint: 0, temper: 0.88 + rng() * 0.2, stuck: 0, hitT: 0, brake: false };
      c.mi = per[ti].length; per[ti].push(c);
      this.cars.push(c);
    }
    this.types = [];
    const col = new THREE.Color();
    defs.forEach(([name], ti) => {
      const n = per[ti].length;
      if (!n) return;
      const geo = bike ? { ...bikeGeometries(), hl: 1.15, rad: 0.55 } : vehicleGeometries(name);
      const T = { name, hl: geo.hl, rad: geo.rad, vmax: (geo.vmax || 130) / 3.6, big: !!geo.big, meshes: [] };
      T.body = new THREE.InstancedMesh(geo.body, new THREE.MeshLambertMaterial(), n);
      T.detail = new THREE.InstancedMesh(geo.detail, new THREE.MeshLambertMaterial({ vertexColors: true }), n);
      T.meshes.push(T.body, T.detail);
      if (!bike) { T.lights = new THREE.InstancedMesh(geo.lights, new THREE.MeshBasicMaterial(), n); T.meshes.push(T.lights); }
      for (const m of T.meshes) { m.frustumCulled = false; m.renderOrder = 20; scene.add(m); }
      T.body.castShadow = T.detail.castShadow = true;
      // kollisionscirkler langs koeretoejet
      T.offs = [];
      const span = bike ? 0.45 : Math.max(0.3, geo.hl - geo.rad), k = Math.max(1, Math.ceil(span / geo.rad));
      for (let q = -k; q <= k; q++) T.offs.push((span * q) / k);
      const pal = geo.pal || (bike ? BIKE_COLORS : COLORS);
      for (const c of per[ti]) {
        c.T = T; c.hl = T.hl;
        col.set(pal[Math.floor(rng() * pal.length)]);
        T.body.setColorAt(c.mi, col);
        if (T.lights) T.lights.setColorAt(c.mi, this.cOff);
      }
      this.types.push(T);
    });
  }

  L(p) { return p[this.lk] || (p[this.lk] = []); }
  R(n) { return n[this.rk] || (n[this.rk] = []); }

  init(player) { for (const c of this.cars) this.spawn(c, player, 40); }

  chooseNext(de) {
    const g = this.g, node = g.nodes[g.to(de)];
    const pin = g.lanes(de)[0];
    let tot = 0;
    const opts = [];
    for (const o of node.out) {
      if (o === (de ^ 1)) continue;
      const po = g.lanes(o)[0];
      if (!po) continue;
      const dot = pin.edx * po.sdx + pin.edz * po.sdz;
      let w = g.edges[o >> 1].c ** 2;
      if (this.bike && g.edges[o >> 1].ms > 60) w *= 0.001;
      if (dot > 0.85) w *= 2.2; else if (dot < -0.8) w *= 0.03;
      opts.push(o, w); tot += w;
    }
    if (!opts.length) return -1;
    let r = this.rng() * tot;
    for (let i = 0; i < opts.length; i += 2) { r -= opts[i + 1]; if (r <= 0) return opts[i]; }
    return opts[opts.length - 2];
  }

  laneFor(de, next, cur) {
    const g = this.g, lanes = g.lanes(de), n = lanes.length;
    if (n <= 1) return 0;
    if (this.bike) return n - 1;
    if (next < 0) return cur !== undefined ? Math.min(cur, n - 1) : Math.floor(this.rng() * n);
    const pi = lanes[0], po = g.lanes(next)[0];
    const turn = Math.atan2(pi.edx * po.sdz - pi.edz * po.sdx, pi.edx * po.sdx + pi.edz * po.sdz);
    if (turn < -0.6) return 0;
    if (turn > 0.6) return n - 1;
    // ligeud: bliv i banen; skift kun en sjaelden gang
    if (cur !== undefined && this.rng() > 0.12) return Math.min(cur, n - 1);
    return Math.floor(this.rng() * n);
  }

  enterLane(c, p, s) {
    const g = this.g;
    c.seg = p; c.onLane = true; c.de = p.de; c.s = s; c.hint = 0; c.granted = false;
    c.node = g.nodes[g.to(p.de)];
    this.L(p).push(c);
    const e = p.edge;
    c.vmax = this.bike ? 7.6 * c.temper : Math.min(c.T.vmax, (Math.min(e.ms, e.c <= 2 ? 42 : 120) / 3.6) * c.temper);
    c.off = this.bike ? Math.max(0.7, e.lw / 2 - 0.45) : 0; if (c.lo === undefined) { c.lo = 0; c.lv = 0; c.loBase = 0; }
    const nxt = c.nn !== undefined && c.nn !== null ? c.nn : this.chooseNext(p.de);
    c.nn = null;
    if (nxt < 0) { c.conn = null; c.nextLane = null; return; }
    const nn = this.chooseNext(nxt);
    c.nextLane = g.lanes(nxt)[this.laneFor(nxt, nn, p.lane)];
    c.conn = g.connector(p, c.nextLane);
    c.nn = nn;
  }

  leave(c) {
    if (c.seg) { const a = this.L(c.seg), i = a.indexOf(c); if (i >= 0) a.splice(i, 1); }
    if (c.granted && c.node) { const a = this.R(c.node), i = a.indexOf(c); if (i >= 0) a.splice(i, 1); }
    c.seg = null; c.granted = false;
  }

  spawn(c, player, minDist) {
    this.leave(c);
    for (let t = 0; t < 250; t++) {
      const p = this.spawnable[Math.floor(this.rng() * this.spawnable.length)];
      const pd = Math.hypot(p.mx - player.cx, p.mz - player.cz);
      if (pd > 950 && this.rng() > 0.01) continue;      // hold trafikken omkring spilleren
      if (!this.bike && this.rng() > (p.edge.c / 5) ** 1.5 + 0.12) continue;
      if (c.T.big && (p.edge.c < 3 || p.stopS < 40)) continue;                 // lastbiler og busser holder sig til de stoerre veje
      const s = 3 + this.rng() * (p.stopS - 12);
      pathAt(p, s, _o);
      if (Math.hypot(_o.x - player.cx, _o.z - player.cz) < minDist) continue;
      let ok = true;
      for (const o of this.L(p)) if (Math.abs(o.s - s) < 10 + o.hl + c.hl) ok = false;
      if (!ok) continue;
      c.nn = null;
      this.enterLane(c, p, s);
      c.v = c.vmax * 0.7; c.stuck = 0; c.hitT = 0;
      c.x = _o.x; c.z = _o.z; c.dx = _o.dx; c.dz = _o.dz; c.lo = 0; c.lv = 0; c.loBase = 0; c.rx = c.x - c.dz * c.off; c.rz = c.z + c.dx * c.off;
      return;
    }
    // fandt ingen plads: proev igen naeste billede
    c.seg = null;
  }

  tryEnter(c, node, rem, player) {
    const g = this.g, de = c.de, sig = g.sig[de];
    c.red = false;
    if (sig && !(c.honked > 0)) {           // dyttet ad: koerer frem, selv om der er roedt
      const st = sig.ctrl.st[sig.ph];
      if (st !== 'G' && !(st === 'Y' && rem < (c.v * c.v) / 6.5)) { c.red = true; return false; }
    }
    for (const o of this.L(c.nextLane)) if (o.s < o.hl + c.hl * 2 + 3.2 && o.v < 1.5) return false;
    for (const o of this.L(c.conn)) if (o.v < 0.5) return false;
    for (const o of this.R(node)) if (o.de !== de && g.conflict(o.conn, c.conn)) return false;
    // spilleren i krydset
    const pd = Math.hypot(player.cx - node.x, player.cz - node.z);
    if (pd < node.r + 4) {
      for (let i = 0; i <= 6; i++) {
        pathAt(c.conn, (c.conn.len * i) / 6, _o);
        if (Math.hypot(_o.x - player.cx, _o.z - player.cz) < 3.4) return false;
      }
    }
    if (!sig && g.yield[de]) {
      for (const d2 of node.inc) {
        if (d2 === de || g.yield[d2]) continue;
        for (const p2 of g.lanes(d2)) {
          let lead = null, bs = -1;
          for (const o of this.L(p2)) if (!o.granted && o.s > bs) { bs = o.s; lead = o; }
          if (!lead || !lead.conn) continue;
          const r2 = p2.len - lead.s;
          if ((r2 < 9 || r2 / Math.max(lead.v, 2) < 4.2) && g.conflict(lead.conn, c.conn)) return false;
        }
      }
      // spilleren paa vej mod krydset
      const sp = Math.hypot(player.vx, player.vz);
      if (sp > 2 && pd < 8 + sp * 3.5 && pd > node.r) {
        const toward = ((node.x - player.cx) * player.vx + (node.z - player.cz) * player.vz) / (pd * sp);
        const mine = Math.abs((player.cx - c.x) * c.dz - (player.cz - c.z) * c.dx) < 3 ;
        if (toward > 0.8 && !mine) return false;
      }
    }
    return true;
  }

  /** Spilleren dytter: biler lige foran i samme retning flytter sig (koerer frem ved roedt lys og skynder sig). */
  honk(player) {
    const fx = Math.sin(player.h), fz = -Math.cos(player.h);
    let n = 0;
    for (const c of this.cars) {
      if (!c.seg) continue;
      const dx = c.rx - player.cx, dz = c.rz - player.cz, along = dx * fx + dz * fz, lat = Math.abs(dz * fx - dx * fz);
      if (along > 1 && along < 32 && lat < 3.2 && c.dx * fx + c.dz * fz > 0.6) { c.honked = 5; n++; }
    }
    return n;
  }

  update(dt, player) {
    const g = this.g, sqAB = 2 * Math.sqrt(A * B);
    for (const c of this.cars) {
      if (c.i >= this.limit) { if (c.seg) this.leave(c); continue; }       // trafiktaethed: resten holder pause
      if (!c.seg) { this.spawn(c, player, 150); continue; }
      const seg = c.seg;
      if (Math.abs(c.x - player.cx) > 1500 || Math.abs(c.z - player.cz) > 1500) { this.spawn(c, player, 150); continue; }
      let v0 = c.onLane ? c.vmax : Math.min(c.vmax, seg.vturn);
      if (seg.vp) {
        const vi = Math.min(c.hint + 1, seg.n - 1);
        v0 = Math.min(v0, Math.sqrt(seg.vp[vi] ** 2 + 3.6 * Math.max(0, seg.cum[vi] - c.s)));
      }
      if (c.onLane && c.conn) v0 = Math.min(v0, Math.sqrt(c.conn.vturn ** 2 + 3.6 * Math.max(0, seg.len - c.s)));
      v0 = Math.max(v0 * this.speedMul * (c.honked > 0 ? 1.4 : 1), 1);
      if (c.honked > 0) c.honked -= dt;
      const free = 1 - (c.v / v0) ** 4;
      let acc = A * free;
      const consider = (gap, vl, s0) => {
        const ss = s0 + Math.max(0, c.v * TH + (c.v * (c.v - vl)) / sqAB);
        const a = A * (free - (ss / Math.max(gap, 0.05)) ** 2);
        if (a < acc) acc = a;
      };

      // forankoerende
      let lead = null, best = 1e9;
      for (const o of this.L(seg)) if (o !== c && o.s > c.s && o.s < best) { best = o.s; lead = o; }
      if (lead) consider(lead.s - c.s - lead.hl - c.hl, lead.v, S0);
      else {
        let dist = seg.len - c.s, nxt = c.onLane ? c.conn : c.nextLane;
        for (let k = 0; k < 2 && nxt; k++) {
          let l2 = null, b2 = 1e9;
          for (const o of this.L(nxt)) if (o.s < b2) { b2 = o.s; l2 = o; }
          if (l2) { consider(dist + l2.s - l2.hl - c.hl, l2.v, S0); break; }
          dist += nxt.len;
          nxt = k === 0 && c.onLane ? c.nextLane : null;
        }
      }

      // kryds
      c.red = false;
      if (c.onLane && !c.granted && c.conn) {
        const node = c.node, rem = seg.stopS - c.s;
        if (node.deg <= 2) c.granted = true, this.R(node).push(c);
        else {
          if (rem < Math.max(10, c.v * 3) && this.tryEnter(c, node, rem, player)) { c.granted = true; this.R(node).push(c); }
          else consider(Math.max(rem, 0.02) + 0.5, 0, 0.6);
        }
      }

      // spilleren som forhindring
      const px = player.cx - c.x, pz = player.cz - c.z;
      const ahead = px * c.dx + pz * c.dz, lat = Math.abs(pz * c.dx - px * c.dz);
      if (ahead > 0 && ahead < 45 && lat < 1.9 + Math.abs(c.off + (c.lo || 0))) consider(ahead - c.hl - player.half - 1.3, Math.max(0, player.vx * c.dx + player.vz * c.dz), S0);

      // fodgaengere paa koerebanen
      if (this.crossers) for (const q of this.crossers) {
        const qx = q.x - c.x, qz = q.z - c.z;
        if (Math.abs(qx) > 40 || Math.abs(qz) > 40) continue;
        const qa = qx * c.dx + qz * c.dz;
        if (qa > 0 && qa < 34 && Math.abs(qz * c.dx - qx * c.dz) < 3.6) consider(qa - c.hl - 0.5, 0, 1.2);
      }

      if (c.hitT > 0) { c.hitT -= dt; acc = -8; }
      if (acc < -8.5) acc = -8.5;
      c.brake = acc < -0.7 || c.v < 0.15;
      c.v = Math.max(0, c.v + acc * dt);
      c.s += c.v * dt;

      // fastlaast?
      if (c.v < 0.3 && !c.red) c.stuck += dt; else c.stuck = 0;
      if (c.stuck > 40) {
        const d = Math.hypot(px, pz);
        if (d > 130 || (c.stuck > 110 && d > 35)) { this.spawn(c, player, 170); continue; }
      }

      // skift af delstraekning
      let gone = false;
      while (c.s >= c.seg.len) {
        const over = c.s - c.seg.len, old = c.seg;
        const a = this.L(old), i = a.indexOf(c);
        if (i >= 0) a.splice(i, 1);
        if (c.onLane) {
          if (!c.conn) { c.seg = null; this.spawn(c, player, 170); gone = true; break; }
          if (!c.granted) { c.granted = true; this.R(c.node).push(c); }
          c.seg = c.conn; c.onLane = false; c.s = over; c.hint = 0; this.L(c.seg).push(c); c.loBase = c.lo || 0;
        } else {
          const r = this.R(c.node), j = r.indexOf(c);
          if (j >= 0) r.splice(j, 1);
          this.enterLane(c, c.nextLane, over);
        }
      }
      if (gone || !c.seg) continue;
      c.hint = pathAt(c.seg, c.s, _o, c.hint);
      c.x = _o.x; c.z = _o.z;
      // blod retningsaendring
      let tdx = _o.dx, tdz = _o.dz, lvT = 0;
      if (!this.bike) {
        const sg = c.seg;
        if (!c.onLane && sg.shift) {
          // baneskift: koer visuelt ligeud gennem knaekket og behold sideforskydningen
          const pin = sg.pin;
          c.lo = c.loBase - ((_o.x - pin.ex) * -pin.edz + (_o.z - pin.ez) * pin.edx);
          tdx = pin.edx; tdz = pin.edz;
        } else if (c.lo) {
          // ... og glid saa roligt over i den nye bane
          const sp = Math.min(1.5, 0.3 + c.v * 0.08), st = sp * dt;
          if (Math.abs(c.lo) <= st) c.lo = 0; else { lvT = -Math.sign(c.lo) * sp * Math.min(1, Math.abs(c.lo) / 0.8); c.lo += lvT * dt; }
        }
        c.lv += (lvT - c.lv) * Math.min(1, dt * 3);
      }
      const k = Math.min(1, dt * (this.bike ? 10 : c.T.big ? 3.5 : 6));
      const odx = c.dx, odz = c.dz;
      c.dx += (tdx - c.dx) * k; c.dz += (tdz - c.dz) * k;
      const L = Math.hypot(c.dx, c.dz) || 1; c.dx /= L; c.dz /= L;
      if (!this.bike) {
        // ingen bil kan snurre om sig selv: begraens hvor hurtigt den drejer
        const da = Math.atan2(odx * c.dz - odz * c.dx, odx * c.dx + odz * c.dz), mx = (c.T.big ? 1.0 : 1.9) * dt;
        if (Math.abs(da) > mx) { const an = Math.atan2(odz, odx) + Math.sign(da) * mx; c.dx = Math.cos(an); c.dz = Math.sin(an); }
      }
            const lo = c.lo || 0;
      c.rx = c.x - c.dz * (c.off + lo); c.rz = c.z + c.dx * (c.off + lo);
    }
    this.render();
  }

  render() {
    const d = this.dummy;
    for (const c of this.cars) {
      const T = c.T;
      if (!c.seg) d.position.set(0, -50, 0);
      else {
        const H = this.H, y = H(c.rx, c.rz), b = Math.max(1.4, c.hl * 0.75);
        d.position.set(c.rx, y + LIFT, c.rz);
        const vv = Math.max(c.v, 4), lv = c.lv || 0, hx = c.dx * vv - c.dz * lv, hz = c.dz * vv + c.dx * lv;
        d.rotation.set(Math.atan2(H(c.rx + c.dx * b, c.rz + c.dz * b) - H(c.rx - c.dx * b, c.rz - c.dz * b), 2 * b), -Math.atan2(hx, -hz), 0);
      }
      d.updateMatrix();
      for (const m of T.meshes) m.setMatrixAt(c.mi, d.matrix);
      if (T.lights && c.brake !== c.lastBrake) { c.lastBrake = c.brake; T.lights.setColorAt(c.mi, c.brake ? this.cOn : this.cOff); T.lights.instanceColor.needsUpdate = true; }
    }
    for (const T of this.types) for (const m of T.meshes) m.instanceMatrix.needsUpdate = true;
  }

  /** Sammenstoed mellem spilleren og de andre trafikanter. Returnerer true ved kollision. */
  collide(player) {
    let hit = false;
    const fx = Math.sin(player.h), fz = -Math.cos(player.h);
    const ph = player.half;
    for (const c of this.cars) {
      if (!c.seg) continue;
      const reach = c.hl + 4, lim = c.T.rad + player.rad;
      if (Math.abs(c.rx - player.cx) > reach || Math.abs(c.rz - player.cz) > reach) continue;
      for (const po of [ph, -ph]) for (const co of c.T.offs) {
        const ax = player.cx + fx * po, az = player.cz + fz * po, bx = c.rx + c.dx * co, bz = c.rz + c.dz * co;
        const dx = ax - bx, dz = az - bz, dd = Math.hypot(dx, dz);
        if (dd < lim && dd > 1e-3) {
          const push = lim - dd;
          player.x += (dx / dd) * push; player.z += (dz / dd) * push;
          const rel = Math.abs(player.v - c.v * (fx * c.dx + fz * c.dz));
          if (!hit && rel > 1.2) player.v *= 0.35;
          c.v *= 0.3; c.hitT = 2.5;
          hit = true;
        }
      }
    }
    if (hit) player.sync();
    return hit;
  }
}
