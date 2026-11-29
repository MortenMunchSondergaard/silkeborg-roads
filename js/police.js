import * as THREE from 'three';
import { carGeometries } from './carmodel.js';
import { LIFT } from './world.js';

const HEAT = { red: 40, speed: 30, crash: 45, ped: 90, wrong: 22, oneway: 28, wall: 25, blink: 3 };
// heat: hvor meget koerefejl taeller · seenR: hvor langt vaek en patrulje ser dig · tolSeen/tolUnseen: (gange fartgraensen, plus km/t) over graensen, foer farten i sig selv
// giver ballade, med og uden patrulje i naerheden · decay: hvor hurtigt de glemmer dig · cool: sekunders ro efter en jagt
export const DIFFS = [
  { name: 'Let', vmax: 24, acc: 3.6, lostD: 150, lostT: 5, cars: 1, heat: 0.4, seenR: 45, tolSeen: [1.0, 25], tolUnseen: [1.6, 60], decay: 10, cool: 90 },
  { name: 'Mellem', vmax: 46, acc: 5.5, lostD: 220, lostT: 8, cars: 2, heat: 1, seenR: 75, tolSeen: [0.7, 15], tolUnseen: [1.2, 40], decay: 6, cool: 45 },
  { name: 'Svær', vmax: 68, acc: 7.5, lostD: 290, lostT: 11, cars: 3, heat: 2.6, seenR: 130, tolSeen: [0.2, 5], tolUnseen: [0.4, 10], decay: 0.6, cool: 12 },
];
const _c = {};

/** Politi: koerer man vildt, starter en jagt. Patruljevognene forfoelger spilleren, til han stopper eller slipper vaek. */
export class Police {
  constructor(scene, world, traffic, hud) {
    this.world = world; this.traffic = traffic; this.hud = hud;
    this.diff = DIFFS[1];
    this.enabled = true; this.heat = 0; this.active = false; this.lostT = 0; this.stopT = 0; this.t = 0;
    this.cars = [];
    const geo = carGeometries(true);
    for (let i = 0; i < 3; i++) {
      const grp = new THREE.Group();
      grp.rotation.order = 'YXZ';
      const body = new THREE.Mesh(geo.body, new THREE.MeshLambertMaterial({ color: '#f4f4f4' }));
      const detail = new THREE.Mesh(geo.detail, new THREE.MeshLambertMaterial({ vertexColors: true }));
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.83, 0.2, 3.4), new THREE.MeshLambertMaterial({ color: '#1746d1' }));
      stripe.position.set(0, 0.58, 0.1);
      const neon = new THREE.Mesh(new THREE.BoxGeometry(1.84, 0.1, 1.2), new THREE.MeshLambertMaterial({ color: '#d8ff2e' }));
      neon.position.set(0, 0.72, 0.9);
      const barL = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.14, 0.26), new THREE.MeshBasicMaterial({ color: '#0a1a66', fog: false }));
      const barR = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.14, 0.26), new THREE.MeshBasicMaterial({ color: '#0a1a66', fog: false }));
      barL.position.set(-0.32, 1.52, 0.25); barR.position.set(0.32, 1.52, 0.25);
      body.castShadow = detail.castShadow = true;
      grp.add(body, detail, stripe, neon, barL, barR);
      grp.traverse((o) => { o.renderOrder = 20; });
      grp.visible = false;
      scene.add(grp);
      this.cars.push({ grp, barL, barR, seg: null, x: 0, z: 0, rx: 0, rz: 0, h: 0, v: 0, stuck: 0 });
    }
  }

  /** Meldes ved hver koerefejl. */
  offence(type) {
    if (!this.enabled) return;
    // en patrulje i naerheden ser det hele; ellers skal der meget mere til, foer nogen ringer til politiet
    this.heat = Math.min(200, this.heat + (HEAT[type] || 10) * (this.seen ? 1.2 : 0.35) * this.diff.heat);
  }

  toggle() {
    this.enabled = !this.enabled;
    if (!this.enabled) this.end();
    return this.enabled;
  }

  end() {
    if (this.active) this.cool = this.diff.cool;                  // ro et stykke tid efter en jagt (kortere paa svær)
    this.active = false; this.heat = 0; this.lostT = 0; this.stopT = 0;
    for (const c of this.cars) { c.seg = null; c.grp.visible = false; }
    this.siren(0);
    this.hud.chase('');
  }

  place(c, player, behind) {
    const fx = Math.sin(player.h), fz = -Math.cos(player.h);
    let best = null, bs = -1e9;
    const list = this.traffic.spawnable;
    for (let t = 0; t < 400; t++) {
      const p = list[Math.floor(Math.random() * list.length)];
      const dx = p.mx - player.cx, dz = p.mz - player.cz, d = Math.hypot(dx, dz);
      if (d < 90 || d > 260) continue;
      const score = -(Math.abs(d - 150)) + (behind ? -1 : 1) * ((dx * fx + dz * fz) / d) * 60 + Math.random() * 20;
      if (score > bs) { bs = score; best = p; }
    }
    if (!best) { c.x = player.cx - fx * 140; c.z = player.cz - fz * 140; }
    else { c.x = best.mx; c.z = best.mz; }
    c.h = Math.atan2(player.cx - c.x, -(player.cz - c.z));
    c.v = 12; c.stuck = 0; c.seg = true; c.rx = c.x; c.rz = c.z; c.grp.visible = true;
  }

  /** Saetter en fastkoert patruljevogn tilbage paa naermeste vej, uden at flytte den taettere paa spilleren. */
  unstick(c, player) {
    let best = null, bd = 1e9;
    for (const p of this.traffic.spawnable) {
      const d = Math.hypot(p.mx - c.x, p.mz - c.z);
      if (d > 8 && d < bd) { bd = d; best = p; }
    }
    if (best) { c.x = best.mx; c.z = best.mz; }
    c.h = Math.atan2(player.cx - c.x, -(player.cz - c.z));
    c.v = 8; c.stuck = 0;
  }

  siren(level) {
    const ctx = this.sound && this.sound.ctx;
    if (!ctx) return;
    if (!this.sg) {
      this.so = ctx.createOscillator(); this.so.type = 'square';
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1800;
      this.sg = ctx.createGain(); this.sg.gain.value = 0;
      this.so.connect(lp); lp.connect(this.sg); this.sg.connect(ctx.destination); this.so.start();
    }
    const t = ctx.currentTime;
    this.so.frequency.setTargetAtTime(Math.floor(this.t / 0.55) % 2 ? 660 : 880, t, 0.02);
    this.sg.gain.setTargetAtTime(this.sound.on ? level * 0.09 : 0, t, 0.08);
  }

  /** Spilleren dytter ad en patruljevogn taet paa: betjentene vil have en snak og stopper dig. */
  honk(player) {
    if (!this.enabled || this.active) return false;
    for (const c of this.traffic.cars) {
      if (c.T.name !== 'police' || !c.seg) continue;
      if (Math.hypot(c.rx - player.cx, c.rz - player.cz) < 40) { this.cool = 0; this.heat = Math.max(this.heat, 75); this.honkMsg = true; return true; }
    }
    return false;
  }

  update(dt, player) {
    this.t += dt;
    if (!this.enabled) return;
    const sp = Math.abs(player.v);
    // vanvidskoersel i sig selv: langt over fartgraensen
    const seg = player.seg, e = seg && seg.edge >= 0 ? this.world.g.edges[seg.edge] : null;
    // er der en patruljevogn fra trafikken taet paa?
    this.seen = null;
    if (!this.active) {
      let bd = this.diff.seenR;
      for (const c of this.traffic.cars) {
        if (c.T.name !== 'police' || !c.seg) continue;
        const d = Math.hypot(c.rx - player.cx, c.rz - player.cz);
        if (d < bd) { bd = d; this.seen = c; }
      }
    }
    this.cool = Math.max(0, (this.cool || 0) - dt);
    const over = e ? sp * 3.6 - e.ms : 0;
    const D0 = this.diff, tol = this.active || this.seen ? D0.tolSeen : D0.tolUnseen;
    if (e && over > e.ms * tol[0] + tol[1]) this.heat = Math.min(200, this.heat + (this.active || this.seen ? 22 : 7) * D0.heat * dt);
    else if (!this.active) this.heat = Math.max(0, this.heat - D0.decay * dt);
    if (this.cool > 0 && !this.active) this.heat = Math.min(this.heat, 40);

    if (!this.active) {
      if (this.heat >= 70) {
        this.active = true; this.lostT = 0; this.stopT = 0;
        const n = this.seen, c0 = this.cars[0];
        if (n) {
          // patruljevognen fra trafikken taender blinket og optager jagten
          c0.x = c0.rx = n.rx; c0.z = c0.rz = n.rz; c0.h = Math.atan2(n.dx, -n.dz); c0.v = n.v; c0.stuck = 0; c0.seg = true; c0.grp.visible = true;
          this.traffic.spawn(n, player, 120);
        } else this.place(c0, player, true);
        this.hud.message(this.honkMsg ? 'Du dyttede ad politiet – de stopper dig! Hold ind til siden.' : 'Politiet har set dig – stands bilen, eller prøv at slippe væk!', 4);
        this.honkMsg = false;
      }
      return;
    }
    // flere vogne jo vildere man koerer
    const D = this.diff;
    const want = Math.min(D.cars, this.heat > 160 ? 3 : this.heat > 110 ? 2 : 1);
    for (let i = 0; i < want; i++) if (!this.cars[i].seg) this.place(this.cars[i], player, i === 0);

    let near = 1e9;
    const H = this.world.H, flash = Math.floor(this.t / 0.22) % 2;
    for (const c of this.cars) {
      if (!c.seg) continue;
      const dx = player.cx + player.vx * 0.6 - c.x, dz = player.cz + player.vz * 0.6 - c.z, d = Math.hypot(player.cx - c.x, player.cz - c.z);
      near = Math.min(near, d);
      const want_h = Math.atan2(dx, -dz);
      let dh = Math.atan2(Math.sin(want_h - c.h), Math.cos(want_h - c.h));
      const maxYaw = Math.min(1.6, 9 / Math.max(c.v, 3));
      c.h += Math.max(-maxYaw * dt, Math.min(maxYaw * dt, dh * 3 * dt + Math.sign(dh) * 0.2 * dt));
      // fart: haenger paa spilleren, bremser op naar den er helt taet paa
      let target = Math.min(D.vmax, d > 40 ? sp + 14 + d * 0.08 : d > 9 ? sp + 4 : Math.max(0, sp - 2));
      if (Math.abs(dh) > 0.7) target = Math.min(target, 14);
      c.v += Math.max(-9 * dt, Math.min(D.acc * dt, target - c.v));
      c.x += Math.sin(c.h) * c.v * dt; c.z += -Math.cos(c.h) * c.v * dt;
      if (this.world.collide(c.x + Math.sin(c.h) * 1.3, c.z - Math.cos(c.h) * 1.3, 1.0, _c)) { c.x += _c.px; c.z += _c.pz; c.v *= 1 - dt * 4; c.stuck += dt; }
      else c.stuck = Math.max(0, c.stuck - dt * 0.5);
      if (this.world.inWater(c.x, c.z)) c.stuck += dt * 2;
      if (c.stuck > 3) this.unstick(c, player);
      // stoed mod spilleren
      const px = player.cx - c.x, pz = player.cz - c.z, pd = Math.hypot(px, pz);
      if (pd < 2.5 + player.half && pd > 0.01) {
        const push = 2.5 + player.half - pd;
        player.x += (px / pd) * push * 0.5; player.z += (pz / pd) * push * 0.5; player.sync();
        c.x -= (px / pd) * push * 0.5; c.z -= (pz / pd) * push * 0.5;
        if (Math.abs(player.v - c.v) > 4) { player.v *= 0.75; c.v *= 0.6; }
      }
      c.rx = c.x; c.rz = c.z;
      const y = H(c.x, c.z);
      c.grp.position.set(c.x, y + LIFT, c.z);
      const fx = Math.sin(c.h), fz = -Math.cos(c.h);
      c.grp.rotation.set(Math.atan2(H(c.x + fx * 1.4, c.z + fz * 1.4) - H(c.x - fx * 1.4, c.z - fz * 1.4), 2.8), -c.h, 0);
      c.barL.material.color.set(flash ? '#3d6bff' : '#0a1a66'); c.barR.material.color.set(flash ? '#0a1a66' : '#3d6bff');
    }
    this.siren(Math.max(0.15, Math.min(1, 60 / Math.max(near, 20))));
    this.heat = Math.max(70, this.heat - 2 * dt);

    // stoppet eller sluppet vaek
    if (near < 14 && sp < 2.5) this.stopT += dt; else this.stopT = Math.max(0, this.stopT - dt);
    if (near > D.lostD) this.lostT += dt; else this.lostT = Math.max(0, this.lostT - dt * 2);
    if (this.stopT > 2.2) { this.end(); player.v = 0; this.hud.message('Du blev stoppet af politiet. Kørekortet er vist væk …', 5); if (this.onBusted) this.onBusted(); return; }
    // mere end 500 m vaek: politiet har mistet sporet og kan ikke finde spilleren igen
    if (near > 500) { this.end(); this.hud.message('Politiet har mistet sporet – du slap væk!', 4); return; }
    if (this.lostT > D.lostT) { this.end(); this.hud.message('Du slap væk fra politiet!', 4); return; }
    this.hud.chase('POLITIJAGT · ' + Math.round(near) + ' m');
  }
}
