import * as THREE from 'three';
import { makePath, pathAt, offsetPts, subPts, mergeColored } from './geo.js';
import { LIFT } from './world.js';

const JACKETS = ['#c0392b', '#2c5aa0', '#2e7d4f', '#d4a017', '#6b4c9a', '#e8e8e8', '#30343a', '#d2691e', '#1f8a8a', '#b03a6b'];
const TROUSERS = ['#27324a', '#1e1f22', '#4a4f57', '#5a4632', '#2b3a2e'];
const _o = {};

function project(p, x, z) {
  let bs = 0, bd = 1e9;
  for (let s = 0; s <= p.len; s += 2) { pathAt(p, s, _o); const d = Math.hypot(_o.x - x, _o.z - z); if (d < bd) { bd = d; bs = s; } }
  return [bs, bd];
}

/** Fodgaengere: gaar paa fortovene, venter ved kantstenen og krydser vejen i overgange og kryds. */
export class Peds {
  constructor(g, scene, world, count, rng) {
    this.g = g; this.world = world; this.rng = rng; this.H = world.H;
    this.list = []; this.crossers = []; this.onHit = null; this.limit = count;
    // fortove langs byveje
    this.walks = [];
    for (const n of g.nodes) n.sw = [];
    for (const e of g.edges) {
      if (e.ms > 60 || e.br || e.rb) continue;
      e.sw = [];
      for (const side of [1, -1]) {
        const full = makePath(offsetPts(e.pts, side * (e.w / 2 + 1.35)));
        const ta = Math.min(g.nodes[e.a].r + 2.5, full.len * 0.35), tb = Math.min(g.nodes[e.b].r + 2.5, full.len * 0.35);
        const p = makePath(subPts(full, ta, full.len - tb));
        if (p.len < 10) continue;
        p.edge = e; p.side = side; p.zebras = [];
        pathAt(p, p.len / 2, _o); p.mx = _o.x; p.mz = _o.z;
        e.sw.push(p); this.walks.push(p);
        g.nodes[e.a].sw.push({ p, end: 0 }); g.nodes[e.b].sw.push({ p, end: 1 });
      }
    }
    // fodgaengerfelter midt paa straekninger
    for (const [x, z] of world.map.cross) {
      const seg = world.nearestRoad(x, z);
      if (!seg || seg.edge < 0) continue;
      const e = g.edges[seg.edge];
      if (!e.sw || e.sw.length < 2) continue;
      const a = project(e.sw[0], x, z), b = project(e.sw[1], x, z);
      if (a[1] > e.w + 6 || b[1] > e.w + 6) continue;
      if (a[0] < 3 || a[0] > e.sw[0].len - 3 || b[0] < 3 || b[0] > e.sw[1].len - 3) continue;
      e.sw[0].zebras.push({ s: a[0], other: e.sw[1], os: b[0] });
      e.sw[1].zebras.push({ s: b[0], other: e.sw[0], os: a[0] });
    }

    // figur: krop (farves), hoved og to ben der svinger
    const torso = mergeColored([
      [new THREE.BoxGeometry(0.4, 0.56, 0.24).translate(0, 1.13, 0), '#ffffff'],
      [new THREE.BoxGeometry(0.1, 0.5, 0.12).translate(-0.26, 1.1, 0), '#ffffff'],
      [new THREE.BoxGeometry(0.1, 0.5, 0.12).translate(0.26, 1.1, 0), '#ffffff'],
    ]);
    const head = mergeColored([
      [new THREE.SphereGeometry(0.12, 8, 6).translate(0, 1.56, 0), '#e2b48c'],
      [new THREE.SphereGeometry(0.125, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2.2).translate(0, 1.58, 0.01), '#3a2a1c'],
    ]);
    const leg = mergeColored([[new THREE.BoxGeometry(0.15, 0.86, 0.17).translate(0, -0.43, 0), '#ffffff']]);
    const mk = (geo, mat) => { const m = new THREE.InstancedMesh(geo, mat, count); m.frustumCulled = false; m.renderOrder = 20; m.castShadow = true; scene.add(m); return m; };
    this.mTorso = mk(torso, new THREE.MeshLambertMaterial());
    this.mHead = mk(head, new THREE.MeshLambertMaterial({ vertexColors: true }));
    this.mLegL = mk(leg, new THREE.MeshLambertMaterial());
    this.mLegR = mk(leg, new THREE.MeshLambertMaterial());
    this.root = new THREE.Object3D(); this.legPivot = new THREE.Object3D(); this.root.add(this.legPivot);
    const col = new THREE.Color();
    for (let i = 0; i < count; i++) {
      this.list.push({ i, seg: null, x: 0, z: 0, rx: 0, rz: 0, dx: 0, dz: 1, v: 1.15 + rng() * 0.5, phase: rng() * 6, state: 'walk', waitT: 0 });
      col.set(JACKETS[Math.floor(rng() * JACKETS.length)]); this.mTorso.setColorAt(i, col);
      col.set(TROUSERS[Math.floor(rng() * TROUSERS.length)]); this.mLegL.setColorAt(i, col); this.mLegR.setColorAt(i, col);
    }
  }

  init(player) { for (const p of this.list) this.spawn(p, player, 20); }

  spawn(p, player, minDist) {
    const i = this.crossers.indexOf(p);
    if (i >= 0) this.crossers.splice(i, 1);
    p.seg = null;
    for (let t = 0; t < 200; t++) {
      const w = this.walks[Math.floor(this.rng() * this.walks.length)];
      const d = Math.hypot(w.mx - player.cx, w.mz - player.cz);
      if (d > 480 || d < minDist) continue;
      p.seg = w; p.s = this.rng() * w.len; p.dir = this.rng() < 0.5 ? 1 : -1; p.state = 'walk'; p.waitT = 0;
      pathAt(w, p.s, _o); p.x = p.rx = _o.x; p.z = p.rz = _o.z;
      return;
    }
  }

  startCross(p, tx, tz, next) {
    p.cross = { x0: p.x, z0: p.z, x1: tx, z1: tz, len: Math.max(0.5, Math.hypot(tx - p.x, tz - p.z)), t: 0, next };
    const mx = (p.x + tx) / 2, mz = (p.z + tz) / 2;
    const seg = this.world.nearestRoad(mx, mz);
    p.cross.road = !!seg && seg.kind === 'r' && this.world._over < 0.5;
    p.cross.mx = mx; p.cross.mz = mz;
    p.state = p.cross.road ? 'wait' : 'cross'; p.waitT = 0;
    if (!p.cross.road) this.crossers.push(p);
  }

  safe(p, player, lists) {
    const c = p.cross;
    const chk = (x, z, vx, vz) => {
      const dx = c.mx - x, dz = c.mz - z, d = Math.hypot(dx, dz), sp = Math.hypot(vx, vz);
      if (d < 6.5 && sp > 0.5) return false;
      if (sp > 1 && d < 10 + sp * 3.2 && (dx * vx + dz * vz) / (d * sp) > 0.55) return false;
      return true;
    };
    if (!chk(player.cx, player.cz, player.vx, player.vz)) return false;
    for (const cars of lists) for (const o of cars) {
      if (!o.seg || Math.abs(o.rx - c.mx) > 70 || Math.abs(o.rz - c.mz) > 70) continue;
      if (!chk(o.rx, o.rz, o.dx * o.v, o.dz * o.v)) return false;
    }
    return true;
  }

  /** Spilleren dytter: fodgaengere taet paa hopper og skynder sig vaek; de, der venter ved vejen, bliver staaende. */
  honk(player) {
    for (const p of this.list) {
      if (!p.seg || Math.hypot(p.x - player.cx, p.z - player.cz) > 24) continue;
      p.hurry = 3.5; p.jump = 0.45;
      if (p.state === 'wait') p.waitT = 0;
      else if (p.state === 'walk') {
        // gaa vaek fra bilen
        const w = p.seg, fx = Math.sin(player.h), fz = -Math.cos(player.h);
        if ((p.dx * fx + p.dz * fz) < 0) p.dir = -p.dir;
      }
    }
  }

  update(dt, player, lists) {
    const g = this.g;
    for (const p of this.list) {
      if (p.i >= this.limit) { if (p.seg) { const ci = this.crossers.indexOf(p); if (ci >= 0) this.crossers.splice(ci, 1); p.seg = null; } continue; }
      if (!p.seg) { this.spawn(p, player, 60); continue; }
      if (Math.abs(p.x - player.cx) > 650 || Math.abs(p.z - player.cz) > 650) { this.spawn(p, player, 60); continue; }
      let moving = true;
      if (p.state === 'walk') {
        const s0 = p.s;
        p.s += p.dir * p.v * (p.hurry > 0 ? 2.6 : 1) * dt;
        const w = p.seg;
        for (const zb of w.zebras) {
          if ((s0 - zb.s) * (p.s - zb.s) <= 0 && s0 !== p.s && this.rng() < 0.45) {
            pathAt(w, zb.s, _o); p.x = _o.x; p.z = _o.z; p.s = zb.s;
            pathAt(zb.other, zb.os, _o);
            this.startCross(p, _o.x, _o.z, { p: zb.other, s: zb.os, dir: this.rng() < 0.5 ? 1 : -1 });
            break;
          }
        }
        if (p.state === 'walk') {
          if (p.s <= 0 || p.s >= w.len) {
            const end = p.s <= 0 ? 0 : 1, node = g.nodes[end === 0 ? w.edge.a : w.edge.b];
            p.s = end ? w.len : 0;
            pathAt(w, p.s, _o); p.x = _o.x; p.z = _o.z;
            const opts = node.sw.filter((o) => o.p !== w);
            if (!opts.length || node.deg <= 1) p.dir = -p.dir;
            else {
              // foretraek naermeste fortov (samme hjoerne), men kryds ogsaa vejen af og til
              let pick = null, bd = 1e9;
              for (const o of opts) {
                const sx = o.end === 0 ? o.p.pts[0] : o.p.pts[o.p.pts.length - 2], sz = o.end === 0 ? o.p.pts[1] : o.p.pts[o.p.pts.length - 1];
                o.d = Math.hypot(sx - p.x, sz - p.z); o.sx = sx; o.sz = sz;
                if (o.d < bd) { bd = o.d; pick = o; }
              }
              if (this.rng() < 0.45) { const c = opts.filter((o) => o.d < 40); pick = c[Math.floor(this.rng() * c.length)] || pick; }
              this.startCross(p, pick.sx, pick.sz, { p: pick.p, s: pick.end === 0 ? 0 : pick.p.len, dir: pick.end === 0 ? 1 : -1 });
            }
          } else {
            pathAt(w, p.s, _o); p.x = _o.x; p.z = _o.z; p.dx = _o.dx * p.dir; p.dz = _o.dz * p.dir;
          }
        }
      } else if (p.state === 'wait') {
        moving = false;
        p.waitT += dt;
        const c = p.cross;
        p.dx = (c.x1 - c.x0) / c.len; p.dz = (c.z1 - c.z0) / c.len;
        if ((p.waitT > 0.7 && this.safe(p, player, lists)) || p.waitT > 18) { p.state = 'cross'; this.crossers.push(p); }
      } else {
        const c = p.cross;
        c.t += (p.v * 1.2 * (p.hurry > 0 ? 2.6 : 1) * dt) / c.len;
        p.dx = (c.x1 - c.x0) / c.len; p.dz = (c.z1 - c.z0) / c.len;
        if (c.t >= 1) {
          const i = this.crossers.indexOf(p);
          if (i >= 0) this.crossers.splice(i, 1);
          p.seg = c.next.p; p.s = c.next.s; p.dir = c.next.dir; p.state = 'walk'; p.x = c.x1; p.z = c.z1;
        } else { p.x = c.x0 + (c.x1 - c.x0) * c.t; p.z = c.z0 + (c.z1 - c.z0) * c.t; }
      }
      if (p.hurry > 0) p.hurry -= dt;
      if (p.jump > 0) p.jump -= dt;
      p.rx = p.x; p.rz = p.z; p.moving = moving;
      if (moving) p.phase += dt * p.v * 5.2;

      // paakoersel af spilleren
      const ddx = p.x - player.cx, ddz = p.z - player.cz;
      if (Math.abs(ddx) < 4 && Math.abs(ddz) < 4 && Math.abs(player.v) > 1.5) {
        const fx = Math.sin(player.h), fz = -Math.cos(player.h);
        const along = ddx * fx + ddz * fz, lat = Math.abs(ddz * fx - ddx * fz);
        if (Math.abs(along) < player.half + 1.0 && lat < player.rad + 0.3) {
          if (this.onHit) this.onHit(p);
          this.spawn(p, player, 120);
        }
      }
    }
    this.render();
  }

  render() {
    const r = this.root, lp = this.legPivot;
    for (const p of this.list) {
      if (!p.seg) r.position.set(0, -80, 0);
      else {
        const sw = p.moving ? Math.sin(p.phase) : 0;
        const hop = p.jump > 0 ? Math.sin((1 - p.jump / 0.45) * Math.PI) * 0.45 : 0;          // forskraekket hop
        r.position.set(p.x, this.H(p.x, p.z) + LIFT - 0.02 + Math.abs(sw) * 0.025 + hop, p.z);
        r.rotation.y = -Math.atan2(p.dx, -p.dz) + Math.PI;      // figuren er modelleret med front mod +z
        lp.userData.sw = sw;
      }
      const sw = lp.userData.sw || 0;
      r.updateMatrix();
      this.mTorso.setMatrixAt(p.i, r.matrix); this.mHead.setMatrixAt(p.i, r.matrix);
      lp.position.set(-0.1, 0.86, 0); lp.rotation.x = sw * 0.55; r.updateMatrixWorld(true);
      this.mLegL.setMatrixAt(p.i, lp.matrixWorld);
      lp.position.set(0.1, 0.86, 0); lp.rotation.x = -sw * 0.55; r.updateMatrixWorld(true);
      this.mLegR.setMatrixAt(p.i, lp.matrixWorld);
    }
    for (const m of [this.mTorso, this.mHead, this.mLegL, this.mLegR]) m.instanceMatrix.needsUpdate = true;
  }
}
