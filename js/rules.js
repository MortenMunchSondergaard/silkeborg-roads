import { pathAt } from './geo.js';

const _o = {}, _p = {};

/** Holder oeje med spillerens koersel og melder kørefejl som en koerelaerer. */
export class Rules {
  constructor(g, hud) {
    this.g = g; this.hud = hud; this.count = 0; this.log = []; this.cool = {};
    this.speedT = 0; this.wrongT = 0; this.onewayT = 0;
    // stoplinjer ved lyskryds
    this.stops = [];
    for (const ctrl of g.ctrls) for (const ap of ctrl.ap) {
      const lanes = g.lanes(ap.de), a = lanes[0], b = lanes[lanes.length - 1];
      pathAt(a, a.stopS, _o, a.n); pathAt(b, b.stopS, _p, b.n);
      this.stops.push({ ctrl, ph: ap.ph, x: (_o.x + _p.x) / 2, z: (_o.z + _p.z) / 2, dx: _o.dx, dz: _o.dz, hw: (lanes.length * a.edge.lw) / 2 + 0.6, prev: null });
    }
  }

  add(type, text, cooldown = 6) {
    if (this.cool[type] > 0) return;
    this.cool[type] = cooldown;
    this.count++;
    this.log.unshift(text);
    if (this.log.length > 4) this.log.pop();
    this.hud.fault(text, this.count, this.log);
    if (this.onFault) this.onFault(type);
  }

  update(dt, player) {
    for (const k in this.cool) if (this.cool[k] > 0) this.cool[k] -= dt;
    const fx = Math.sin(player.h), fz = -Math.cos(player.h), sp = Math.abs(player.v);
    const px = player.cx + fx * player.half, pz = player.cz + fz * player.half;

    // roedt lys: forenden passerer stoplinjen mens signalet er roedt
    for (const s of this.stops) {
      if (Math.abs(s.x - px) > 60 || Math.abs(s.z - pz) > 60) { s.prev = null; continue; }
      const along = (px - s.x) * s.dx + (pz - s.z) * s.dz, lat = Math.abs((pz - s.z) * s.dx - (px - s.x) * s.dz);
      if (s.prev !== null && s.prev < 0 && along >= 0 && lat < s.hw && fx * s.dx + fz * s.dz > 0.5 && player.v > 0.5) {
        const st = s.ctrl.st[s.ph];
        if (st === 'R' || st === 'RY') this.add('red', 'Du kørte over for rødt lys', 4);
      }
      s.prev = along;
    }

    const seg = player.seg;
    const e = seg && seg.edge >= 0 ? this.g.edges[seg.edge] : null;
    // fart
    if (e && sp * 3.6 > e.ms * 1.1 + 3) {
      this.speedT += dt;
      if (this.speedT > 2) { this.add('speed', `For høj fart: ${Math.round(sp * 3.6)} km/t, hvor der må køres ${e.ms}`, 14); this.speedT = 0; }
    } else this.speedT = 0;

    // forkert side af vejen / mod ensretningen
    let wrong = false, oneway = false;
    if (e && sp > 4) {
      let dx = seg.x2 - seg.x1, dz = seg.z2 - seg.z1;
      const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
      const fwd = fx * dx + fz * dz;
      if (Math.abs(fwd) > 0.8) {
        const na = this.g.nodes[e.a], nb = this.g.nodes[e.b];
        const nearNode = Math.hypot(player.cx - na.x, player.cz - na.z) < na.r + 9 || Math.hypot(player.cx - nb.x, player.cz - nb.z) < nb.r + 9;
        if (e.ow) oneway = fwd < 0 && !nearNode;
        else if (e.nl >= 2 && !nearNode) {
          const lat = (player.cx - seg.x1) * -dz + (player.cz - seg.z1) * dx;     // + = til hoejre for kantens retning
          const div = -e.w / 2 + e.lb * e.lw;
          wrong = fwd > 0 ? lat < div - 0.9 : lat > div + 0.9;
        }
      }
    }
    this.wrongT = wrong ? this.wrongT + dt : 0;
    this.onewayT = oneway ? this.onewayT + dt : 0;
    if (this.wrongT > 2.5) { this.add('wrong', 'Du kører i venstre side af vejen', 10); this.wrongT = 0; }
    if (this.onewayT > 1.5) { this.add('oneway', 'Du kører mod ensretningen', 10); this.onewayT = 0; }

    // blinklys ved sving i kryds
    if (!this.turn) {
      if (e && sp > 2) for (const n of [this.g.nodes[e.a], this.g.nodes[e.b]]) {
        if (n.deg >= 3 && !n.edges.some((o) => o.e.rb) && Math.hypot(player.cx - n.x, player.cz - n.z) < n.r + 4) { this.turn = { n, h0: player.h, L: false, R: false }; break; }
      }
    } else {
      const t = this.turn;
      if (player.blink < 0) t.L = true;
      if (player.blink > 0) t.R = true;
      if (Math.hypot(player.cx - t.n.x, player.cz - t.n.z) > t.n.r + 8) {
        const dh = Math.atan2(Math.sin(player.h - t.h0), Math.cos(player.h - t.h0));
        if (dh > 0.85 && !t.R) this.add('blink', 'Du glemte at blinke til højre', 3);
        else if (dh < -0.85 && !t.L) this.add('blink', 'Du glemte at blinke til venstre', 3);
        this.turn = null;
      }
    }

    if (player.crash) { player.crash = false; this.add('wall', 'Du ramte en bygning, en mur eller et hegn', 5); }
  }
}
