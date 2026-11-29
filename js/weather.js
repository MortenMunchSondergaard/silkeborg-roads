import * as THREE from 'three';

export const WEATHERS = ['sol', 'overskyet', 'regn', 'taage', 'sne'];
const P = {
  sol:       { name: 'Sol',       sky: '#b7d3ee', fog: '#c9dcee', near: 250, far: 1500, hemi: 1.5,  sun: 2.4,  sunCol: '#fff1d6', shadow: true,  grip: 1,    road: 1,    ground: 1,   speed: 1,    rain: 0, snow: 0 },
  overskyet: { name: 'Overskyet', sky: '#a9b3bc', fog: '#b3bcc4', near: 200, far: 1300, hemi: 1.75, sun: 0.6,  sunCol: '#e6ebf0', shadow: false, grip: 1,    road: 0.95, ground: 0.9, speed: 1,    rain: 0, snow: 0 },
  regn:      { name: 'Regn',      sky: '#7d8892', fog: '#89939c', near: 50,  far: 650,  hemi: 1.3,  sun: 0.3,  sunCol: '#d5dde6', shadow: false, grip: 0.72, road: 0.6,  ground: 0.8, speed: 0.88, rain: 1, snow: 0 },
  taage:     { name: 'Tåge',      sky: '#c2c7cb', fog: '#c2c7cb', near: 12,  far: 150,  hemi: 1.55, sun: 0.4,  sunCol: '#e6e6e6', shadow: false, grip: 0.95, road: 0.9,  ground: 0.95, speed: 0.72, rain: 0, snow: 0 },
  sne:       { name: 'Sne',       sky: '#ccd4db', fog: '#d4dbe1', near: 50,  far: 550,  hemi: 1.9,  sun: 0.55, sunCol: '#eef2f6', shadow: false, grip: 0.36, trac: 0.5, ice: 1, road: 1,  ground: 1, speed: 0.6,  rain: 0, snow: 1 },
};
const N_RAIN = 3200, N_SNOW = 2600, BOX = 34, TOP = 22;

/** Vejr: himmel, lys, sigtbarhed, nedboer og vejgreb. */
export class Weather {
  constructor(scene, sun, hemi, terrain, flatMats) {
    this.scene = scene; this.sun = sun; this.hemi = hemi; this.terrain = terrain; this.flatMats = flatMats;
    this.mode = 'sol'; this.cfg = P.sol;
    const mkOff = (n) => { const o = new Float32Array(n * 3); for (let i = 0; i < n; i++) { o[i * 3] = (Math.random() - 0.5) * BOX * 2; o[i * 3 + 1] = Math.random() * TOP; o[i * 3 + 2] = (Math.random() - 0.5) * BOX * 2; } return o; };
    this.rOff = mkOff(N_RAIN); this.sOff = mkOff(N_SNOW);
    const rg = new THREE.BufferGeometry();
    rg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N_RAIN * 6), 3));
    this.rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: '#d5dee8', transparent: true, opacity: 0.42, depthWrite: false }));
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N_SNOW * 3), 3));
    this.snow = new THREE.Points(sg, new THREE.PointsMaterial({ color: '#ffffff', size: 0.085, transparent: true, opacity: 0.92, depthWrite: false }));
    for (const m of [this.rain, this.snow]) { m.frustumCulled = false; m.renderOrder = 27; m.visible = false; scene.add(m); }
  }

  set(mode) {
    const c = (this.cfg = P[mode]); this.mode = mode;
    this.scene.background.set(c.sky);
    this.scene.fog.color.set(c.fog); this.scene.fog.near = c.near; this.scene.fog.far = c.far;
    this.hemi.intensity = c.hemi; this.sun.intensity = c.sun; this.sun.color.set(c.sunCol); this.sun.castShadow = c.shadow;
    for (const m of this.flatMats) m.color.setScalar(c.road);
    this.terrain.setTint(c.ground);
    this.rain.visible = !!c.rain; this.snow.visible = !!c.snow;
    return c;
  }

  update(dt, cam, firstPerson) {
    const c = this.cfg, hole = firstPerson ? 1.9 : 0;
    if (c.rain) {
      const o = this.rOff, p = this.rain.geometry.attributes.position.array;
      for (let i = 0; i < N_RAIN; i++) {
        o[i * 3 + 1] -= 19 * dt;
        if (o[i * 3 + 1] < -3) o[i * 3 + 1] += TOP + 3;
        let ox = o[i * 3], oz = o[i * 3 + 2];
        if (hole && Math.abs(ox) < hole && Math.abs(oz) < hole) ox += hole * 2;
        const x = cam.x + ox, y = cam.y + o[i * 3 + 1] - 4, z = cam.z + oz;
        p[i * 6] = x; p[i * 6 + 1] = y; p[i * 6 + 2] = z;
        p[i * 6 + 3] = x + 0.06; p[i * 6 + 4] = y + 0.75; p[i * 6 + 5] = z;
      }
      this.rain.geometry.attributes.position.needsUpdate = true;
    }
    if (c.snow) {
      const o = this.sOff, p = this.snow.geometry.attributes.position.array, t = performance.now() * 0.001;
      for (let i = 0; i < N_SNOW; i++) {
        o[i * 3 + 1] -= (1.6 + (i % 7) * 0.12) * dt;
        if (o[i * 3 + 1] < -3) o[i * 3 + 1] += TOP + 3;
        let ox = o[i * 3] + Math.sin(t * 0.9 + i) * 0.5, oz = o[i * 3 + 2] + Math.cos(t * 0.7 + i * 1.7) * 0.5;
        if (hole && Math.abs(ox) < hole && Math.abs(oz) < hole) ox += hole * 2;
        p[i * 3] = cam.x + ox; p[i * 3 + 1] = cam.y + o[i * 3 + 1] - 4; p[i * 3 + 2] = cam.z + oz;
      }
      this.snow.geometry.attributes.position.needsUpdate = true;
    }
  }
}
