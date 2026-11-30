import * as THREE from 'three';
import { LIFT } from './world.js';
import { sportsGeometries, bikeGeometries, fatWheel, scooterGeometries, pandaGeometries, motoGeometries } from './carmodel.js';
import { buildCabin, cabinStyle } from './cabin.js';

const _c = {};
const _va = new THREE.Vector3(), _vb = new THREE.Vector3(), _vz = new THREE.Vector3(0, 0, 1);
/** Laegger en stang (kasse med laengde 1 langs z) mellem to punkter i foraelderens koordinater. */
function setBar(m, ax, ay, az, bx, by, bz) {
  _va.set(bx - ax, by - ay, bz - az);
  const L = _va.length() || 0.001;
  m.position.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
  m.scale.z = L;
  m.quaternion.setFromUnitVectors(_vz, _va.divideScalar(L));
}
const limb = (t, mat) => new THREE.Mesh(new THREE.BoxGeometry(t, t, 1), mat);
export const BALANCE = 0.95, FALL = 1.42;      // balancepunkt og vaeltegraense (radianer)
const CFG = {
  lambo: { name: 'Lamborghini Aventador SVJ', car: true, hs: 1.3, color: '#9bd40a', L: 2.7, rear: 1.35, mass: 1525, power: 566000, fmax: 16500, drag: 0.62, roll: 240, rollOff: 1500,
           brake: 17, brakeOff: 5.6, tcGrip: 0.8, grip: 11.5, gripOff: 4.4, maxSteer: 0.58, rev: 6000, revMax: 14, offMax: 28, half: 1.4, rad: 0.98,
           circles: [2.9, 0.2, -0.6], crad: 0.98, wheelR: 0.35, track: 0.86, wb: 1.35, wheelW: 0.32,
           eye: [-0.38, 1.0, 0.16], hood: [0.58, 0.4, -2.45, 1.96], dash: [0.74, -0.86], sw: [0.69, -0.42], vmaxDial: 360,
           cab: { yb: 0.64, yt: 1.08, zb: -1.27, zt: -0.54, wb: 0.8, wt: 0.64 }, bl: [0.88, 0.34, -2.36, 0.5, 2.46], flames: [[-0.17, 0.6, 2.62], [0.17, 0.6, 2.62]],
           G: [0, 62, 100, 140, 185, 235, 290, 600], idle: 1100, red: 8600,
           snd: { loops: 'v12d', ord: 1, scream: 0.16, lp: 3300, gain: 1, popRpm: 3800, popLen: 0.9, popRate: 14, popF: 520, popGain: 0.8, turbo: 0 } },
  m4: { name: 'BMW M4 med burble-tune', car: true, hs: 1.3, color: '#1f5fd0', L: 2.86, rear: 1.43, mass: 1725, power: 375000, fmax: 12500, drag: 0.72, roll: 240, rollOff: 1500,
        brake: 15, brakeOff: 5.4, tcGrip: 0.72, grip: 9.6, gripOff: 4.4, maxSteer: 0.6, rev: 5500, revMax: 12, offMax: 28, half: 1.38, rad: 0.95,
        circles: [2.95, 0.2, -0.55], crad: 0.95, wheelR: 0.34, track: 0.82, wb: 1.43, wheelW: 0.28,
        eye: [-0.37, 1.22, 0.2], hood: [0.89, 0.79, -2.4, 1.86], dash: [0.92, -0.8], sw: [0.87, -0.3], vmaxDial: 320,
        cab: { yb: 0.9, yt: 1.4, zb: -0.85, zt: -0.42, wb: 0.82, wt: 0.72 }, bl: [0.84, 0.6, -2.39, 0.66, 2.42],
        G: [0, 45, 75, 105, 140, 180, 220, 265, 600], idle: 900, red: 7200,
        snd: { loops: 'v8f', ord: 0.5, scream: 0.03, lp: 3000, gain: 1.15, dyn: 1, popRpm: 2600, popLen: 2.8, popRate: 11, rpmRate: 300, bigP: 0.22, backfire: 2.2, popF: 210, popQ: 2.2, lgain: 0.82, duck: 0.6, popGain: 3.6, crack: 0.5, thump: 1.1, shift: 0.7, bov: 0.08, turbo: 0.06 } },
  // Mercedes-AMG C63 S (W205): 4,0 liter biturbo-V8 med 700 Nm, baghjulstraek og ni gear. Tung, brutal og glad for at skride ud
  c63: { name: 'Mercedes-AMG C63 S', car: true, hs: 1.3, color: '#646a72', L: 2.84, rear: 1.42, mass: 1800, power: 380000, fmax: 13000, drag: 0.7, roll: 240, rollOff: 1500,
         brake: 15, brakeOff: 5.4, tcGrip: 0.66, grip: 9.2, gripOff: 4.4, maxSteer: 0.6, rev: 5500, revMax: 12, offMax: 28, half: 1.38, rad: 0.95,
         circles: [2.95, 0.2, -0.55], crad: 0.95, wheelR: 0.34, track: 0.82, wb: 1.42, wheelW: 0.29,
         eye: [-0.37, 1.22, 0.24], hood: [0.89, 0.79, -2.4, 1.86], dash: [0.92, -0.78], sw: [0.87, -0.28], vmaxDial: 320,
         cab: { yb: 0.9, yt: 1.42, zb: -0.85, zt: -0.4, wb: 0.82, wt: 0.72 }, bl: [0.84, 0.6, -2.39, 0.66, 2.42],
         G: [0, 42, 70, 98, 128, 160, 195, 230, 265, 600], idle: 800, red: 7000,
         // dybere end M4'en og med den hakkende AMG-tomgang (lyden pulserer én gang pr. arbejdscyklus); knaldene er tunge drøn frem for knitren
         snd: { loops: 'v8f', lope: 0.55, pitch: 0.93, ord: 0.5, scream: 0.02, lp: 2200, gain: 1.2, dyn: 1, popRpm: 2300, popLen: 1.6, popRate: 7, bigP: 0.45, backfire: 2.8, popF: 130, popQ: 1.6, lgain: 0.95, duck: 0.75, popGain: 3.0, crack: 0.25, thump: 1.9, shift: 1.0, bov: 0.03, turbo: 0.035 } },
  // Mercedes-AMG ONE: F1-motor (1,6 V6 turbo + elmotorer), 1.063 hk, aktiv aerodynamik. Spillets hurtigste bil, både ligeud og i sving
  one: { name: 'Mercedes-AMG ONE', car: true, hs: 1.3, color: '#b9bec4', L: 2.72, rear: 1.36, mass: 1695, susp: 0.2, power: 1500000, fmax: 44000, drag: 0.55, roll: 240, rollOff: 1500,
         brake: 31, brakeOff: 6.5, tcGrip: 0.97, grip: 24, aero: 0.45, gripOff: 4.8, maxSteer: 0.62, steerRate: 2.0, rev: 7000, revMax: 14, offMax: 28, half: 1.42, rad: 0.98,
         circles: [2.9, 0.2, -0.6], crad: 0.98, wheelR: 0.36, track: 0.87, wb: 1.36, wheelW: 0.33,
         eye: [-0.38, 1.0, 0.2], hood: [0.6, 0.42, -2.4, 1.98], dash: [0.74, -0.84], sw: [0.69, -0.4], vmaxDial: 520,
         cab: { yb: 0.64, yt: 1.1, zb: -1.25, zt: -0.5, wb: 0.8, wt: 0.62 }, bl: [0.9, 0.36, -2.36, 0.52, 2.46], flames: [[0, 0.62, 2.5]],
         G: [0, 95, 150, 210, 280, 360, 440, 600], idle: 2000, red: 11000,
         // F1-V6 med hybrid: optagelsen af en sekscylinder (samme antal taendinger pr. omdrejning) koeres helt op til 11.000 o/min,
         // saa den skrigende tone passer. Over den ligger elmotorens hvin (MGU-K), en skarpt fløjtende turbo og hurtige 'brap' ved gearskift
         snd: { loops: 'b-i6r', loopN: 8, pitch: 1, lgain: 1.1, ord: 0.5, scream: 0.25, lp: 4200, gain: 1, popRpm: 6500, popLen: 0.45, popRate: 14, popF: 700, popGain: 0.45, crack: 0.2,
                turbo: 0.2, turboQ: 7, bov: 0.06, shift: 0.55, hybrid: 1 } },
  // banebil til gaden: let, enormt vejgreb og bremser, sekscylindret boxermotor der drejer 9.000 o/min
  gt3: { name: 'Porsche 911 GT3 RS', car: true, hs: 1.3, color: '#f2c200', L: 2.46, rear: 1.23, mass: 1450, power: 520000, fmax: 21000, drag: 0.6, roll: 240, rollOff: 1500,
         brake: 27, brakeOff: 6.5, tcGrip: 0.95, grip: 21, aero: 0.3, gripOff: 4.6, maxSteer: 0.6, steerRate: 1.8, rev: 5500, revMax: 12, offMax: 28, half: 1.38, rad: 0.95,
         circles: [2.8, 0.2, -0.55], crad: 0.95, wheelR: 0.35, track: 0.84, wb: 1.23, wheelW: 0.31,
         eye: [-0.36, 1.08, 0.12], hood: [0.72, 0.6, -2.2, 1.84], dash: [0.8, -0.74], sw: [0.75, -0.28], vmaxDial: 340,
         cab: { yb: 0.78, yt: 1.27, zb: -0.95, zt: -0.48, wb: 0.8, wt: 0.66 }, bl: [0.86, 0.5, -2.2, 0.56, 2.3], flames: [[-0.1, 0.36, 2.44], [0.1, 0.36, 2.44]],
         G: [0, 70, 108, 145, 185, 228, 275, 600], idle: 950, red: 9000,
         snd: { loops: 'b-i6r', loopN: 8, lgain: 1.05, ord: 0.5, scream: 0.1, lp: 3300, gain: 1, popRpm: 4500, popLen: 0.7, popRate: 10, popF: 460, popGain: 0.6, turbo: 0 } },
  // elbil i stil med Tesla Roadster: firehjulstraek, ét gear, 0-100 paa ca. 2 s og over 400 km/t
  roadster: { name: 'Tesla Roadster', car: true, hs: 1.3, ev: true, color: '#c1121f', L: 2.7, rear: 1.35, mass: 2000, power: 1200000, fmax: 34000, drag: 0.7, roll: 240, rollOff: 1500,
              brake: 17, brakeOff: 5.6, tcGrip: 0.95, grip: 19, steerRate: 1.7, gripOff: 4.4, maxSteer: 0.58, rev: 7000, revMax: 14, offMax: 28, half: 1.4, rad: 0.98,
              circles: [2.9, 0.2, -0.6], crad: 0.98, wheelR: 0.35, track: 0.86, wb: 1.35, wheelW: 0.3,
              eye: [-0.38, 1.02, 0.36], hood: [0.65, 0.45, -2.35, 1.92], dash: [0.76, -0.66], sw: [0.71, -0.22], vmaxDial: 440,
              cab: { yb: 0.66, yt: 1.12, zb: -1.05, zt: -0.36, wb: 0.8, wt: 0.62 }, bl: [0.88, 0.4, -2.28, 0.56, 2.38],
              G: [0, 440, 900], idle: 0, red: 18000 },
  panda: { name: 'Noahs lorte panda', car: true, color: '#8d9196', L: 2.3, rear: 1.15, mass: 960, power: 33000, fmax: 2500, drag: 0.63, roll: 150, rollOff: 1100,
           brake: 7.6, brakeOff: 4.8, grip: 6.6, gripOff: 4.4, maxSteer: 0.62, rev: 2200, revMax: 7, offMax: 22, half: 1.05, rad: 0.82,
           circles: [2.25, 0.2, -0.4], crad: 0.82, wheelR: 0.28, track: 0.69, wb: 1.15, wheelW: 0.18,
           eye: [-0.33, 1.27, 0.12], hood: [0.93, 0.85, -1.8, 1.58], dash: [0.99, -0.68], sw: [0.95, -0.22], vmaxDial: 180,
           cab: { yb: 0.95, yt: 1.5, zb: -0.75, zt: -0.46, wb: 0.72, wt: 0.66 }, bl: [0.72, 0.62, -1.8, 0.62, 1.81],
           G: [0, 32, 60, 92, 125, 600], idle: 850, red: 6000,
           // lyder som en plaeneklipper: én cylinder, der putter og rasler
           snd: { cyl: 1, ord: 1, scream: 0, lp: 2600, gain: 1.15, popRpm: 1e9, popLen: 0, popRate: 0, popF: 400, popGain: 0, turbo: 0.035 } },
  scooter: { name: 'el-løbehjul G4', car: false, L: 0.95, rear: 0.47, mass: 115, power: 6200, fmax: 620, drag: 0.245, roll: 14, rollOff: 70, brake: 6.2, brakeOff: 3.5,
             grip: 6.5, gripOff: 3.5, maxSteer: 0.5, rev: 120, revMax: 1.5, offMax: 9, half: 0.5, rad: 0.5, circles: [0.95, 0.1], crad: 0.4, wheelR: 0.14,
             eye: [0, 1.72, 0.2], G: [0, 600], idle: 1000, red: 1000, wheelie: true, wz: 0.55 },
  // superbike med V2-motor: 205 hk, 6 gear, laener helt ned i svingene, wheelie ved fuld gas i de lave gear og stoppie ved haard opbremsning
  moto: { name: 'Ducati 1299 Panigale', car: false, motor: true, wheelie: true, wz: 0.72, L: 1.44, rear: 0.72, mass: 270, power: 150000, fmax: 3400, drag: 0.3,
          roll: 30, rollOff: 200, brake: 11, brakeOff: 4.5, grip: 11.5, gripOff: 4.0, hs: 1.2, maxSteer: 0.55, steerRate: 1.1, rev: 300, revMax: 1.5, offMax: 14,
          half: 1.0, rad: 0.6, circles: [1.2, 0.1], crad: 0.45, wheelR: 0.31, eye: [0, 1.48, 0.02],
          G: [0, 95, 135, 170, 205, 240, 600], idle: 1300, red: 11500,
          // dyb V2-dunken: V8-optagelsen spilles langsomt og pulserer med motorens arbejdscyklus, ogsaa ved hoeje omdrejninger
          snd: { loops: 'v8f', pitch: 0.5, lope: 0.75, lopeFade: 0.45, lopeV2: true, lgain: 1.05, ord: 0.5, scream: 0.05, lp: 2400, gain: 1, popRpm: 4500, popLen: 1.0, popRate: 9,
                 bigP: 0.35, backfire: 1.6, popF: 180, popQ: 1.6, popGain: 2.2, crack: 0.35, thump: 1.2, shift: 0.6, turbo: 0 } },
  bike: { name: 'el-fatbike', car: false, wz: 0.62, wheelie: true, L: 1.24, rear: 0.62, mass: 115, power: 1150, fmax: 340, drag: 0.55, roll: 14, rollOff: 60, brake: 6.5, brakeOff: 4.0,
          grip: 6.0, gripOff: 4.0, maxSteer: 0.55, rev: 120, revMax: 1.5, offMax: 9, half: 0.45, rad: 0.55, circles: [1.15, 0.1], crad: 0.45, wheelR: 0.37,
          eye: [0, 1.64, 0.3], G: [0, 600], idle: 1000, red: 1000 },
};
export const VEHICLES = ['lambo', 'm4', 'c63', 'gt3', 'roadster', 'one', 'panda', 'moto', 'bike', 'scooter'];

/** Spillerens koeretoej (bil eller el-fatbike). (x, z) er bagakslen; h er retning (0 = nord, med uret). */
export class Player {
  constructor(scene) {
    this.x = 0; this.z = 0; this.h = 0; this.v = 0; this.steer = 0;
    this.cx = 0; this.cz = 0; this.vx = 0; this.vz = 0;
    this.gear = 'D'; this.rpm = 1000; this.throttle = 0; this.braking = false;
    this.manual = false; this.mgear = 1; this.clutch = 0; this.shiftT = 0; this.pedal = 0;
    this.surface = 'road'; this.sink = 0; this.safe = { x: 0, z: 0, h: 0 }; this.safeT = 0;
    this.pitch = 0; this.roll = 0; this.onReset = null;
    this.group = new THREE.Group();
    this.group.rotation.order = 'YXZ';
    this.H = null; this.gp = 0; this.gr = 0; this.wet = 1;
    this.blink = 0; this.blinkT = 0; this.blinkOn = false; this.blinkArmed = false; this.blinkStraight = 0;
    const gcv = document.createElement('canvas'); gcv.width = 512; gcv.height = 192;
    this.gauge = { cv: gcv, x: gcv.getContext('2d'), tex: new THREE.CanvasTexture(gcv) };
    this.gauge.tex.colorSpace = THREE.SRGBColorSpace; this.gauge.tex.anisotropy = 8;
    const gaugeMat = new THREE.MeshBasicMaterial({ map: this.gauge.tex, fog: false });
    scene.add(this.group);
    // spejlene tegnes i smaa billeder; infotainment-skaermen viser minikortet
    const mkRT = (w, h) => new THREE.WebGLRenderTarget(w, h);
    this.mirrorRT = [mkRT(512, 136), mkRT(224, 128), mkRT(224, 128)];
    this.mirCam = new THREE.PerspectiveCamera(15, 2, 0.1, 600);
    this.mirN = 0; this.camUp = new THREE.Vector3(0, 1, 0);
    this.head = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, auto: 0, fy: 0, fp: 0 };
    const mini = document.getElementById('minimap');
    this.screenTex = mini ? new THREE.CanvasTexture(mini) : null;
    if (this.screenTex) this.screenTex.colorSpace = THREE.SRGBColorSpace;

    const fcv = document.createElement('canvas'); fcv.width = fcv.height = 64;
    const fx2 = fcv.getContext('2d'), fg = fx2.createRadialGradient(32, 32, 1, 32, 32, 31);
    fg.addColorStop(0, 'rgba(255,255,255,1)'); fg.addColorStop(0.2, 'rgba(140,190,255,0.95)'); fg.addColorStop(0.45, 'rgba(255,170,40,0.85)'); fg.addColorStop(0.75, 'rgba(255,70,10,0.4)'); fg.addColorStop(1, 'rgba(255,40,0,0)');
    fx2.fillStyle = fg; fx2.fillRect(0, 0, 64, 64);
    const flameTex = new THREE.CanvasTexture(fcv); flameTex.colorSpace = THREE.SRGBColorSpace;
    this.flameT = 0; this.prevThr = 0; this.prevGear = 1; this.wheelie = 0;
    // ---- bilerne
    const wm = new THREE.MeshLambertMaterial({ color: '#151515' });
    const rimMat = new THREE.MeshLambertMaterial({ color: '#b9bcc2' });
    this.models = {};
    for (const kind of ['lambo', 'm4', 'c63', 'gt3', 'roadster', 'one', 'panda']) {
      const K = CFG[kind], geo = kind === 'panda' ? pandaGeometries() : sportsGeometries(kind);
      const grp = new THREE.Group(), bodyGrp = new THREE.Group();
      const body = new THREE.Mesh(geo.body, new THREE.MeshLambertMaterial({ color: K.color }));
      const detail = new THREE.Mesh(geo.detail, new THREE.MeshLambertMaterial({ vertexColors: true }));
      const lightMat = new THREE.MeshBasicMaterial({ color: '#5a0a0a' });
      const lights = new THREE.Mesh(geo.lights, lightMat);
      body.castShadow = detail.castShadow = true;
      // ---- kabine: instrumentbraet, instrumenter, rat, stolper, doersider og bakspejl
      const dark = new THREE.MeshLambertMaterial({ color: '#1d2024' }), darker = new THREE.MeshLambertMaterial({ color: '#0c0d0f' });
      const cab = K.cab, dy = K.dash[0], ex = K.eye[0];
      const ytI = Math.max(cab.yt, K.eye[1] + 0.24);          // indvendig taghoejde: giver udsyn ogsaa i de lave sportsvogne
      const bar = (x1, y1, z1, x2, y2, z2, t, mat) => {
        const a = new THREE.Vector3(x1, y1, z1), b = new THREE.Vector3(x2, y2, z2);
        const m = new THREE.Mesh(new THREE.BoxGeometry(t, t, a.distanceTo(b)), mat);
        m.position.copy(a).add(b).multiplyScalar(0.5); m.lookAt(b);
        return m;
      };
      const dash = new THREE.Mesh(new THREE.BoxGeometry(cab.wb * 2, 0.2, Math.abs(cab.zb - K.dash[1]) + 0.2), dark);
      dash.position.set(0, dy - 0.02, (cab.zb + K.dash[1]) / 2 + 0.05);
      // instrumenterne er bygget ind i braettet: lav kasse med skaerm over og skraa sider, der glider over i braettet
      const binnacle = new THREE.Group();
      const bx = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.17, 0.32), darker); bx.position.set(ex, dy + 0.06, K.dash[1] - 0.02);
      const lip = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.022, 0.4), dark); lip.position.set(ex, dy + 0.152, K.dash[1] + 0.0); lip.rotation.x = 0.07;
      binnacle.add(bx, lip);
      for (const sx of [-1, 1]) {
        const fl = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.03, 0.4), dark);
        fl.position.set(ex + sx * 0.345, dy + 0.105, K.dash[1] + 0.0); fl.rotation.z = -sx * 0.5;
        const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.15, 0.36), darker); cheek.position.set(ex + sx * 0.245, dy + 0.07, K.dash[1] - 0.01);
        binnacle.add(fl, cheek);
      }
      const gaugePlane = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.15), gaugeMat);
      gaugePlane.position.set(ex, dy + 0.066, K.dash[1] + 0.162); gaugePlane.rotation.x = -0.2;
      const consoleBox = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.3, 1.3), dark);
      consoleBox.position.set(0, dy - 0.2, K.dash[1] + 0.75);
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.13), new THREE.MeshBasicMaterial({ color: '#10324a', fog: false }));
      screen.position.set(0.02, dy + 0.02, K.dash[1] + 0.26); screen.rotation.x = -0.5;
      const swheel = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.017, 8, 24), darker);
      swheel.add(new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.03, 0.016), darker), new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.155, 0.016).translate(0, -0.078, 0), darker));
      const swp = new THREE.Group();
      swp.position.set(ex, K.sw[0], K.sw[1]); swp.rotation.x = -0.4; swp.add(swheel);
      const interior = new THREE.Group();
      interior.add(dash, binnacle, gaugePlane, consoleBox, screen, swp);
      const frame = [bar(-cab.wb, cab.yb, cab.zb, -cab.wt, ytI, cab.zt, 0.055, darker), bar(cab.wb, cab.yb, cab.zb, cab.wt, ytI, cab.zt, 0.055, darker),
        bar(-cab.wt, ytI, cab.zt, cab.wt, ytI, cab.zt, 0.06, darker)];
      for (const sx of [-1, 1]) {
        const door = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.5, 1.7), dark);
        door.position.set(sx * (cab.wb + 0.03), dy - 0.2, K.dash[1] + 0.95);
        interior.add(door);
      }
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.06, 0.03), darker);
      mirror.position.set(0, ytI - 0.07, cab.zt + 0.1);
      // fodrum: gulvet ligger dybt under instrumentbraettet, med torpedovaeg, sider og midtertunnel
      const ey = K.eye[1], ez = K.eye[2], fy = ey - 0.72, zc = cab.zb - 0.1;
      const mat3 = new THREE.MeshLambertMaterial({ color: '#2b2e33' });
      const floor = new THREE.Mesh(new THREE.BoxGeometry(cab.wb * 2 + 0.16, 0.03, 3.0), mat3);
      floor.position.set(0, fy, zc + 1.5);
      const firewall = new THREE.Mesh(new THREE.BoxGeometry(cab.wb * 2 + 0.16, dy - fy, 0.05), darker);
      firewall.position.set(0, (dy + fy) / 2, zc + 0.03);
      const tunnel = new THREE.Mesh(new THREE.BoxGeometry(0.26, dy - 0.3 - fy, 3.0), dark);
      tunnel.position.set(0, (dy - 0.3 + fy) / 2, zc + 1.5);
      // loft og tagrammer, saa man ikke kan se himlen gennem taget
      const roofIn = new THREE.Mesh(new THREE.BoxGeometry(cab.wt * 2 + 0.12, 0.03, 1.9), dark);
      roofIn.position.set(0, ytI + 0.03, cab.zt + 0.92);
      const backWall = new THREE.Mesh(new THREE.BoxGeometry(cab.wb * 2 + 0.16, ytI - fy, 0.05), dark);
      backWall.position.set(0, (ytI + fy) / 2, cab.zt + 1.85);
      const fpOnly = new THREE.Group();          // vises kun indefra; ellers ville det stikke ud gennem bagruden
      fpOnly.add(roofIn, backWall,
        bar(-cab.wt, ytI, cab.zt, -cab.wt, ytI, cab.zt + 1.85, 0.06, darker), bar(cab.wt, ytI, cab.zt, cab.wt, ytI, cab.zt + 1.85, 0.06, darker), ...frame, mirror);
      // indefra skjules karrosseriet helt; motorhjelmen tegnes som en enkel plade i bilens farve
      const hoodM = new THREE.Mesh(new THREE.BoxGeometry(K.hood[3], 0.03, 1), body.material);
      setBar(hoodM, 0, K.hood[0], zc + 0.05, 0, K.hood[1], K.hood[2]);
      fpOnly.add(hoodM);
      fpOnly.visible = false; interior.add(fpOnly);
      interior.add(floor, firewall, tunnel);
      for (const sx of [-1, 1]) {
        const side = new THREE.Mesh(new THREE.BoxGeometry(0.06, dy - 0.4 - fy, 3.0), dark);
        side.position.set(sx * (cab.wb + 0.03), (dy - 0.4 + fy) / 2, zc + 1.5);
        interior.add(side);
      }
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.14, 0.55), new THREE.MeshLambertMaterial({ color: '#3a3026' }));
      seat.position.set(ex, fy + 0.2, ez + 0.12);
      interior.add(seat);
      // pedaler
      const pz = K.dash[1] + 0.1, pedMat = new THREE.MeshLambertMaterial({ color: '#9aa0a8' });
      const mkPedal = (x, w, h) => { const g = new THREE.Group(); g.position.set(x, fy + 0.2, pz - 0.03); const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.02).translate(0, -h / 2 + 0.02, 0), pedMat); m.rotation.x = -0.5; g.add(m); interior.add(g); return g; };
      const gasX = ex + 0.21, brakeX = ex + 0.09;
      const pedGas = mkPedal(gasX, 0.06, 0.15), pedBrake = mkPedal(brakeX, 0.1, 0.09);
      // foereren: ben, sko, arme og haender
      const jeans = new THREE.MeshLambertMaterial({ color: '#33507a' }), shoeMat = new THREE.MeshLambertMaterial({ color: '#e9e9ea' });
      const sleeve = new THREE.MeshLambertMaterial({ color: '#4a4f57' }), skin = new THREE.MeshLambertMaterial({ color: '#e2b48c' });
      const mkShoe = () => new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.07, 0.27).translate(0, 0.035, -0.09), shoeMat);
      const drv = {
        gasX, brakeX, fy, pz, pedGas, pedBrake, footX: gasX, press: 0,
        thighR: limb(0.13, jeans), shinR: limb(0.11, jeans), shoeR: mkShoe(),
        thighL: limb(0.13, jeans), shinL: limb(0.11, jeans), shoeL: mkShoe(),
        armL: [limb(0.085, sleeve), limb(0.075, sleeve)], armR: [limb(0.085, sleeve), limb(0.075, sleeve)],
        handL: new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.09, 0.06), skin), handR: new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.09, 0.06), skin),
        hip: [ex, fy + 0.27, ez + 0.12], sh: [ex, ey - 0.24, ez + 0.06], wc: [ex, K.sw[0], K.sw[1]],
      };
      interior.add(drv.thighR, drv.shinR, drv.shoeR, drv.thighL, drv.shinL, drv.shoeL, ...drv.armL, ...drv.armR, drv.handL, drv.handR);
      // venstre ben hviler ved siden af pedalerne
      const lx = ex - 0.2;
      setBar(drv.thighL, lx + 0.06, fy + 0.27, ez + 0.12, lx, fy + 0.33, ez - 0.38);
      setBar(drv.shinL, lx, fy + 0.33, ez - 0.38, lx, fy + 0.13, pz + 0.24);
      drv.shoeL.position.set(lx, fy + 0.02, pz + 0.2); drv.shoeL.rotation.x = 0.5;
      // karrosseriet skaeres vaek over fodrummet, naar man ser indefra
      drv.clipOn = false; drv.fpOnly = fpOnly; drv.body = body;
      // blinklys i alle fire hjoerner
      const blMat = [new THREE.MeshBasicMaterial({ color: '#4a2c00' }), new THREE.MeshBasicMaterial({ color: '#4a2c00' })];
      for (const [si, sx] of [[0, -1], [1, 1]]) for (const [yy, zz] of [[K.bl[1], K.bl[2]], [K.bl[3], K.bl[4]]]) {
        const b = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.06), blMat[si]);
        b.position.set(sx * K.bl[0], yy, zz);
        bodyGrp.add(b);
      }
      const cabin = buildCabin(kind, K, { interior, fpOnly, bodyGrp, swp, swheel, ytI, dark, bodyMat: body.material, backWall, oldMirror: mirror,
        screen, screenTex: this.screenTex, mirrorTex: this.mirrorRT.map((r) => r.texture) });
      bodyGrp.add(body, detail, lights, interior);
      grp.add(bodyGrp);
      const wheels = [];
      for (const [sx, sz] of [[-K.track, -K.wb], [K.track, -K.wb], [-K.track, K.wb], [K.track, K.wb]]) {
        const pivot = new THREE.Group();
        pivot.position.set(sx, K.wheelR, sz);
        const w = new THREE.Mesh(new THREE.CylinderGeometry(K.wheelR, K.wheelR, K.wheelW, 14).rotateZ(Math.PI / 2), wm);
        w.add(new THREE.Mesh(new THREE.CylinderGeometry(K.wheelR * 0.62, K.wheelR * 0.62, K.wheelW + 0.02, 5).rotateZ(Math.PI / 2), rimMat));
        w.castShadow = true;
        pivot.add(w);
        grp.add(pivot);
        wheels.push({ pivot, w, front: sz < 0 });
      }
      this.group.add(grp);
      // flammer fra udstoedningen
      const flames = [];
      if (K.flames) for (const fx of K.flames) for (let q = 0; q < 2; q++) {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
        sp.position.set(fx[0], fx[1], fx[2] + q * 0.35); sp.visible = false; sp.userData.base = q ? 0.38 : 0.6;
        bodyGrp.add(sp); flames.push(sp);
      }
      this.models[kind] = { grp, bodyGrp, wheels, swheel, lightMat, blMat, flames, drv, ...cabin };
    }

    // ---- tohjulede: el-fatbike og el-loebehjul. pivot sidder i baghjulet, saa forhjulet kan loefte sig
    this.two = {};
    for (const kind of ['bike', 'scooter', 'moto']) {
      const K = CFG[kind], moto = kind === 'moto', bg = kind === 'bike' ? bikeGeometries(true, false) : moto ? motoGeometries() : scooterGeometries();
      const grp = new THREE.Group(), pivot = new THREE.Group(), lean = new THREE.Group();
      // stoppie: hele cyklen kan vippe om forakslen; wheelie: om bagakslen (pivot)
      const stop = new THREE.Group(), stopIn = new THREE.Group();
      stop.position.set(0, K.wheelR, -K.wz); stopIn.position.set(0, -K.wheelR, K.wz);
      pivot.position.set(0, K.wheelR, K.wz); lean.position.set(0, -K.wheelR, -K.wz);
      const jacket = new THREE.Mesh(bg.body, new THREE.MeshLambertMaterial(moto ? { vertexColors: true } : { color: kind === 'bike' ? '#f2b705' : '#1f6fd0' }));
      const bdet = new THREE.Mesh(bg.detail, new THREE.MeshLambertMaterial({ vertexColors: true }));
      jacket.castShadow = bdet.castShadow = true;
      const bdisp = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.075), gaugeMat);
      if (kind === 'bike') { bdisp.position.set(0, 1.17, -0.38); bdisp.rotation.x = -0.9; }
      else if (moto) { bdisp.position.set(0, 1.2, -0.38); bdisp.rotation.x = -0.4; bdisp.scale.setScalar(1.1); }
      else { bdisp.position.set(0, 1.33, -0.44); bdisp.rotation.x = -1.0; bdisp.scale.setScalar(0.8); }
      lean.add(jacket, bdet, bdisp);
      // foersteperson: arme og handsker paa styret i stedet for den kantede jakke
      const eyeK = K.eye, hb = kind === 'bike' ? [0.27, 1.12, -0.4] : moto ? [0.24, 1.0, -0.47] : [0.27, 1.26, -0.47];
      const slv = new THREE.MeshLambertMaterial({ color: kind === 'bike' ? '#f2b705' : moto ? '#1c1d20' : '#1f6fd0' }), glove = new THREE.MeshLambertMaterial({ color: '#1a1b1e' });
      const rig = new THREE.Group();
      for (const sx of [-1, 1]) {
        const sxp = sx * 0.21, sy = eyeK[1] - 0.26, sz = eyeK[2] + 0.1, exb = sx * 0.33, eyb = (sy + hb[1]) / 2 - 0.08, ezb = (sz + hb[2]) / 2 + 0.06;
        const up = limb(0.1, slv), fore = limb(0.085, slv);
        setBar(up, sxp, sy, sz, exb, eyb, ezb); setBar(fore, exb, eyb, ezb, sx * hb[0], hb[1] + 0.03, hb[2] + 0.02);
        const g = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.085, 0.1), glove); g.position.set(sx * hb[0], hb[1] + 0.03, hb[2]);
        const grip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.045, 0.045), glove); grip.position.set(sx * (hb[0] + 0.03), hb[1], hb[2]);
        rig.add(up, fore, g, grip);
      }
      rig.visible = false; lean.add(rig);
      // motorcyklens styr: drejer om styrehovedet, der haelder bagover ligesom forgaflen
      let steerG = null, fork = null;
      if (moto) {
        const head = new THREE.Vector3(0, 1.0, -0.55), rake = 0.24;
        const a = new THREE.Group(), b = new THREE.Group(), c = new THREE.Group(), d = new THREE.Group(), e = new THREE.Group();
        a.position.copy(head); b.rotation.x = rake; d.rotation.x = -rake; e.position.copy(head).multiplyScalar(-1);
        a.add(b); b.add(c); c.add(d); d.add(e); lean.add(a);
        steerG = c; fork = e;
        const fm = new THREE.Mesh(bg.front, new THREE.MeshLambertMaterial({ vertexColors: true })); fm.castShadow = true; e.add(fm);
        const hm = new THREE.Mesh(bg.hands, new THREE.MeshLambertMaterial({ vertexColors: true })); e.add(hm);
        // foerstepersons-armenes egne handsker fjernes; handskerne paa styret (hm) ses baade udefra og indefra og drejer med
        rig.children.filter((o) => o.geometry && o.geometry.parameters && o.geometry.parameters.width >= 0.09 && o.geometry.parameters.depth >= 0.045 && o.position.z < -0.3).forEach((o) => rig.remove(o));
      }
      // motorcyklens to spejle paa kaaben: billedet tegnes af et kamera ved hvert spejl, der kigger bagud
      let mirrors = null;
      if (moto) {
        mirrors = [];
        for (const [i, sx] of [[1, -1], [2, 1]]) {
          const g = new THREE.Group(); g.position.set(sx * 0.25, 1.12, -0.57); g.rotation.y = sx * 0.12;
          g.add(new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.058, 0.04), new THREE.MeshLambertMaterial({ color: '#111214' })));
          const pg = new THREE.PlaneGeometry(0.09, 0.044), uv = pg.attributes.uv;
          for (let k = 0; k < uv.count; k++) uv.setX(k, 1 - uv.getX(k));          // spejlvendt
          const surf = new THREE.Mesh(pg, new THREE.MeshBasicMaterial({ map: this.mirrorRT[i].texture, fog: false })); surf.position.z = 0.021; g.add(surf);
          lean.add(g);
          mirrors.push({ surf, rt: i, pos: [sx * 0.28, 1.15, -0.5], tgt: [sx * 2.5, 0.7, 40], fov: 22, aspect: 0.09 / 0.044 });
        }
      }
      const wheels = [];
      for (const sz of [-K.wz, K.wz]) {
        const w = new THREE.Mesh(kind === 'bike' ? fatWheel() : new THREE.CylinderGeometry(K.wheelR, K.wheelR, moto ? (sz > 0 ? 0.19 : 0.13) : 0.1, moto ? 16 : 12).rotateZ(Math.PI / 2), wm);
        w.position.set(0, K.wheelR, sz); w.castShadow = true;
        w.add(new THREE.Mesh(new THREE.CylinderGeometry(K.wheelR * 0.55, K.wheelR * 0.55, 0.12, 6).rotateZ(Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#8d9299' })));
        (moto && sz < 0 ? fork : lean).add(w); wheels.push(w);
      }
      pivot.add(lean); stopIn.add(pivot); stop.add(stopIn); grp.add(stop);
      this.group.add(grp);
      this.two[kind] = { grp, pivot, lean, wheels, rig, jacket, stop, steerG, mirrors };
    }
    this.group.traverse((o) => { o.renderOrder = 20; });
    for (const k in this.models) this.models[k].shield.glass.renderOrder = 30;      // ruden tegnes efter regnen udenfor
    this.setVehicle('lambo');
  }

  setVehicle(kind) {
    const cxo = this.cx, czo = this.cz;
    this.vehicle = kind; this.cfg = CFG[kind]; this.ui = cabinStyle(kind).gauge;
    this.half = this.cfg.half; this.rad = this.cfg.rad;
    for (const k in this.models) this.models[k].grp.visible = k === kind;
    for (const k in this.two) this.two[k].grp.visible = k === kind;
    this.model = this.models[kind] || null; this.m2 = this.two[kind] || null; this.wheelie = 0; this.wheelieV = 0; this.fallT = 0; this.stoppie = 0; this.stoppieV = 0; this.bikeLean = 0; this.bikeLeanV = 0;
    this.x = cxo - Math.sin(this.h) * this.cfg.rear; this.z = czo + Math.cos(this.h) * this.cfg.rear;
    if (kind === 'bike') this.v = Math.max(-1.5, Math.min(this.v, 12));
    if (kind === 'scooter') this.v = Math.max(-1.5, Math.min(this.v, 29));
    if (kind === 'panda') this.v = Math.max(-7, Math.min(this.v, 37));
    if (this.manual) this.setManual(true);         // vaelg et gear, der passer til den nye bil
    this.sync();
  }

  place(x, z, h) {
    this.x = x - Math.sin(h) * this.cfg.rear; this.z = z + Math.cos(h) * this.cfg.rear;
    this.h = h; this.v = 0; this.steer = 0; this.sink = 0;
    this.sync();
    this.safe = { x: this.cx, z: this.cz, h };
  }

  sync() {
    const fx = Math.sin(this.h), fz = -Math.cos(this.h);
    this.cx = this.x + fx * this.cfg.rear; this.cz = this.z + fz * this.cfg.rear;
    this.vx = fx * this.v; this.vz = fz * this.v;
    let y = 0;
    if (this.H) {
      const H = this.H, cx = this.cx, cz = this.cz;
      y = H(cx, cz) + LIFT;
      const gp = Math.atan2(H(cx + fx * 1.4, cz + fz * 1.4) - H(cx - fx * 1.4, cz - fz * 1.4), 2.8);
      const gr = this.cfg.car ? Math.atan2(H(cx - fz * 0.85, cz + fx * 0.85) - H(cx + fz * 0.85, cz - fx * 0.85), 1.7) : 0;
      this.gp += (gp - this.gp) * 0.35; this.gr += (gr - this.gr) * 0.35;
    }
    this.y = y;
    this.group.position.set(this.cx, y - this.sink, this.cz);
    this.group.rotation.set(this.gp, -this.h, this.gr);
  }

  /** Oejets placering i verden (foersteperson) og et punkt at kigge paa. */
  eye(out, look) {
    const e = this.cfg.eye, H = this.head;
    // i bilerne sidder hovedet i karrosseriet, saa det vipper med, naar bilen kraenger og dykker
    const ref = this.model ? this.model.bodyGrp : this.cfg.motor && this.m2 ? this.m2.lean : this.group;      // paa motorcyklen laener hovedet med ned i svinget
    ref.updateMatrixWorld(true);
    const yaw = H.auto + H.fy, drop = this.cfg.car ? 3.4 : this.cfg.motor ? 6.5 : 5.2;
    const turn = Math.min(1, Math.abs(H.fy) / 2);                    // drejer man hovedet helt, flytter det sig til siden
    const ox = e[0] + H.x + Math.sign(H.fy) * turn * 0.2, oy = e[1] + H.y, oz = e[2] + H.z - turn * 0.06;
    out.set(ox, oy, oz); ref.localToWorld(out);
    const p = -Math.atan2(drop, 20) + H.fp;
    look.set(ox + Math.sin(yaw) * Math.cos(p) * 20, oy + Math.sin(p) * 20, oz - Math.cos(yaw) * Math.cos(p) * 20); ref.localToWorld(look);
    this.camUp.set(0, 1, 0).transformDirection(ref.matrixWorld);
    // paa motorcyklen holder foereren hovedet lidt mere vandret end cyklen: horisonten vipper kun halvt med
    if (this.cfg.motor) { this.camUp.y += 1; this.camUp.normalize(); }
    return out;
  }

  /**
   * Hovedet: skubbes frem ved bremsning, tilbage ved acceleration og ud i sving; kigger ind i svinget og i skred mod koereretningen.
   * L: { dx, dy, drag, back } fra musen og B-tasten.
   */
  updateHead(dt, L) {
    const H = this.head, K = this.cfg, k = K.car ? 1 : 0.6, sp = Math.abs(this.v);
    const tz = Math.max(-0.1, Math.min(0.08, (this.acc || 0) * 0.009)) * k;
    const tx = Math.max(-0.085, Math.min(0.085, -(this.latAcc || 0) * 0.008)) * k;
    const rough = this.surface === 'road' ? 1 : 4;
    H.vy += (Math.random() - 0.5) * 0.05 * Math.min(1, sp / 25) * rough;          // smaa rystelser fra vejen
    for (const [p, v, t] of [['x', 'vx', tx], ['y', 'vy', 0], ['z', 'vz', tz]]) {
      H[v] += ((t - H[p]) * 70 - H[v] * 12) * dt;
      H[p] += H[v] * dt;
    }
    const want = Math.max(-0.4, Math.min(0.4, (this.yawRate || 0) * 0.25 + this.steer * 0.2 - (this.drift || 0) * 0.7));
    H.auto += (want - H.auto) * Math.min(1, dt * 3.5);
    if (L.back) { H.fy += (2.6 - H.fy) * Math.min(1, dt * 9); H.fp += (0.05 - H.fp) * Math.min(1, dt * 9); }
    else if (L.drag) { H.fy = Math.max(-2.8, Math.min(2.8, H.fy + L.dx * 0.006)); H.fp = Math.max(-0.7, Math.min(0.6, H.fp - L.dy * 0.005)); }
    else { H.fy += -H.fy * Math.min(1, dt * 4); H.fp += -H.fp * Math.min(1, dt * 4); }
  }

  /** Tegner ét spejl pr. billede (bakspejlet hvert andet), saa det ikke koster meget. */
  renderMirrors(renderer, scene) {
    const M = this.model;
    if (!this.fp) return;
    if (!M && this.m2 && this.m2.mirrors) {
      // motorcyklen: skiftevis venstre og hoejre spejl
      this.mirN = (this.mirN + 1) % 2;
      const L = this.m2.lean, mm = this.m2.mirrors[this.mirN], cam = this.mirCam;
      L.updateMatrixWorld(true);
      cam.position.set(mm.pos[0], mm.pos[1], mm.pos[2]); L.localToWorld(cam.position);
      _va.set(mm.tgt[0], mm.tgt[1], mm.tgt[2]); L.localToWorld(_va);
      cam.up.set(0, 1, 0).transformDirection(L.matrixWorld); cam.lookAt(_va);
      if (cam.fov !== mm.fov || cam.aspect !== mm.aspect) { cam.fov = mm.fov; cam.aspect = mm.aspect; cam.updateProjectionMatrix(); }
      const rig = this.m2.rig; rig.visible = false; this.m2.jacket.visible = true;
      for (const m of this.m2.mirrors) m.surf.visible = false;
      const au = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false;
      renderer.setRenderTarget(this.mirrorRT[mm.rt]); renderer.render(scene, cam); renderer.setRenderTarget(null);
      renderer.shadowMap.autoUpdate = au;
      for (const m of this.m2.mirrors) m.surf.visible = true;
      rig.visible = true; this.m2.jacket.visible = false;
      return;
    }
    if (!M) return;
    this.mirN = (this.mirN + 1) % 4;
    const mm = M.mirrors[[0, 1, 0, 2][this.mirN]], cam = this.mirCam;
    M.bodyGrp.updateMatrixWorld(true);
    cam.position.set(mm.pos[0], mm.pos[1], mm.pos[2]); M.bodyGrp.localToWorld(cam.position);
    _va.set(mm.tgt[0], mm.tgt[1], mm.tgt[2]); M.bodyGrp.localToWorld(_va);
    cam.up.set(0, 1, 0).transformDirection(M.bodyGrp.matrixWorld);
    cam.lookAt(_va);
    if (cam.fov !== mm.fov || cam.aspect !== mm.aspect) { cam.fov = mm.fov; cam.aspect = mm.aspect; cam.updateProjectionMatrix(); }
    // i spejlet ses bilen udefra
    const D = M.drv;
    D.body.visible = true; D.fpOnly.visible = false;
    for (const m of M.mirrors) m.surf.visible = false;
    const au = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(this.mirrorRT[mm.rt]);
    renderer.render(scene, cam);
    renderer.setRenderTarget(null);
    renderer.shadowMap.autoUpdate = au;
    for (const m of M.mirrors) m.surf.visible = true;
    D.body.visible = false; D.fpOnly.visible = true;
  }

  /** Regn og sne paa forruden, viskerne og viskerarmen paa ratstammen. */
  updateGlass(dt, w) {
    const M = this.model;
    if (!M) return;
    M.shield.update(dt, w, Math.abs(this.v));
    M.stalks.wipe.rotation.z = M.shield.run ? -0.22 : 0;
  }

  /** Kan bilen koere med manuelt gear? (elbilen og de tohjulede har kun ét gear) */
  get canManual() { return !!this.cfg.car && !this.cfg.ev; }

  /** Fartomraadet (km/t) for et gear: fra hvor det traekker godt, til omdrejningsbegraenseren. */
  band(g) {
    const G = this.cfg.G, n = G.length - 1;
    return [g > 1 ? G[g - 1] * 0.62 : 0, g < n ? G[g] : G[n - 1] * 1.3];
  }

  /** Slaar manuelt gear til eller fra. Ved skift vaelges det gear, der passer til farten. */
  setManual(on) {
    this.manual = !!on;
    if (!this.canManual) return;
    const kmh = Math.abs(this.v) * 3.6, G = this.cfg.G;
    let gi = 0; while (kmh > G[gi + 1]) gi++;
    this.mgear = this.v < -0.4 ? -1 : gi + 1;
  }

  /** Skift et gear op (1) eller ned (-1). Returnerer en besked, hvis det ikke kan lade sig goere. */
  shift(d, clutchNeeded) {
    if (!this.manual || !this.canManual) return this.canManual ? 'Slå manuelt gear til med N' : this.cfg.name + ' har kun ét gear';
    if (clutchNeeded && (this.clutch || 0) < 0.5) return 'Træd koblingen ned for at skifte gear';
    const n = this.cfg.G.length - 1;
    const g = Math.max(-1, Math.min(n, this.mgear + d));
    if (g === -1 && this.v > 1.5) return 'Bilen skal holde stille, før du kan sætte i bakgear';
    if (g === this.mgear) return '';
    this.mgear = g; this.shiftT = clutchNeeded ? 0 : 0.18;
    return '';
  }

  /** Blinklys: -1 venstre, 1 hoejre, 0 fra. Samme retning igen slaar fra. */
  setBlink(dir) {
    this.blink = dir && this.blink === dir ? 0 : dir;
    this.blinkT = 0; this.blinkArmed = false; this.blinkStraight = 0;
  }

  /** Baghjulenes kontaktpunkter i verden (til daekroeg). */
  rearWheels(a, b) {
    const K = this.cfg;
    this.group.updateMatrixWorld(true);
    a.set(-K.track, 0.12, K.wb); b.set(K.track, 0.12, K.wb);
    this.group.localToWorld(a); this.group.localToWorld(b);
  }

  /** Tegner omdrejningsmaaler og speedometer til instrumentbraettet. */
  drawGauges() {
    const { x, tex } = this.gauge, K = this.cfg, W = 512, Hh = 192, ui = this.ui;
    if (this.screenTex && this.fp) this.screenTex.needsUpdate = true;
    x.fillStyle = '#050607'; x.fillRect(0, 0, W, Hh);
    const kmh = Math.abs(this.v) * 3.6, gearTxt = this.gear === 'R' ? 'R' : this.gear === 'N' ? 'N' : K.ev ? 'D' : String(this.gearNo || 1);
    const dial = (cx, val, max, step, label, red, o = {}) => {
      const cy = o.cy || 104, R = o.R || 82, a0 = Math.PI * 0.8, a1 = Math.PI * 2.2, ink = o.ink || '#e9edf2';
      if (o.face) { x.fillStyle = o.face; x.beginPath(); x.arc(cx, cy, R + 4, 0, 6.3); x.fill(); }
      x.lineWidth = 5; x.strokeStyle = o.ring || '#2b3138'; x.beginPath(); x.arc(cx, cy, R, a0, a1); x.stroke();
      if (red) { x.strokeStyle = '#d0142c'; x.beginPath(); x.arc(cx, cy, R, a0 + (a1 - a0) * (red / max), a1); x.stroke(); }
      x.fillStyle = ink; x.font = '600 ' + Math.round(R * 0.18) + 'px Helvetica, Arial'; x.textAlign = 'center'; x.textBaseline = 'middle';
      for (let v = 0; v <= max + 0.001; v += step) {
        const a = a0 + (a1 - a0) * (v / max), c = Math.cos(a), s = Math.sin(a);
        x.strokeStyle = ink; x.lineWidth = 2.5; x.beginPath(); x.moveTo(cx + c * (R - 9), cy + s * (R - 9)); x.lineTo(cx + c * (R - 1), cy + s * (R - 1)); x.stroke();
        if (!o.noNum) x.fillText(String(Math.round(v)), cx + c * (R - R * 0.29), cy + s * (R - R * 0.29));
      }
      const a = a0 + (a1 - a0) * Math.min(1, Math.max(0, val / max));
      x.strokeStyle = o.needle || '#ff3b1f'; x.lineWidth = 4; x.lineCap = 'round';
      x.beginPath(); x.moveTo(cx - Math.cos(a) * 10, cy - Math.sin(a) * 10); x.lineTo(cx + Math.cos(a) * (R - 12), cy + Math.sin(a) * (R - 12)); x.stroke();
      x.fillStyle = '#15181b'; x.beginPath(); x.arc(cx, cy, 9, 0, 6.3); x.fill();
      x.fillStyle = '#8f9aa6'; x.font = '600 12px Helvetica, Arial'; x.fillText(label, cx, cy + R * 0.56);
    };
    const maxR = Math.ceil(K.red / 1000) + 1;
    if (ui === 'lambo') {
      // Aventador: sekskant og en tyk, groen omdrejningsbue med det digitale gear og fart i midten
      const cx = 256, cy = 100, R = 80, a0 = Math.PI * 0.75, a1 = Math.PI * 2.25, f = Math.min(1, this.rpm / (maxR * 1000));
      x.strokeStyle = '#2a2f24'; x.lineWidth = 3; x.beginPath();
      for (let i = 0; i <= 6; i++) { const a = (i / 6) * Math.PI * 2 + Math.PI / 6; x[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * 96, cy + Math.sin(a) * 96); }
      x.stroke();
      x.lineWidth = 16; x.strokeStyle = '#1b1f17'; x.beginPath(); x.arc(cx, cy, R, a0, a1); x.stroke();
      x.strokeStyle = this.rpm > K.red ? '#ff2a1a' : '#9bd40a'; x.beginPath(); x.arc(cx, cy, R, a0, a0 + (a1 - a0) * f); x.stroke();
      x.strokeStyle = '#d0142c'; x.lineWidth = 4; x.beginPath(); x.arc(cx, cy, R + 12, a0 + (a1 - a0) * (K.red / (maxR * 1000)), a1); x.stroke();
      x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillStyle = '#fff'; x.font = '700 64px Helvetica, Arial'; x.fillText(gearTxt, cx, cy - 6);
      x.fillStyle = '#9bd40a'; x.font = '700 26px Helvetica, Arial'; x.fillText(String(Math.round(kmh)), cx, cy + 44);
      x.fillStyle = '#8f9aa6'; x.font = '600 13px Helvetica, Arial'; x.fillText('STRADA', 70, 40); x.fillText('KM/T', cx, cy + 66);
      x.fillText(String(Math.round(this.rpm)) + ' o/min', 440, 40);
    } else if (ui === 'gt3') {
      // Porsche: stor omdrejningstaeller i midten med digital fart, flankeret af fart og olietemperatur
      dial(256, this.rpm / 1000, maxR, 1, 'x1000 o/min', K.red / 1000, { R: 88, cy: 100, needle: '#ff6a00', face: '#0d0d0d' });
      x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillStyle = '#f2c200'; x.font = '700 30px Helvetica, Arial'; x.fillText(gearTxt, 256, 66);
      x.fillStyle = '#fff'; x.font = '700 24px Helvetica, Arial'; x.fillText(String(Math.round(kmh)), 256, 134);
      dial(92, kmh, 340, 40, 'km/t', 0, { R: 64, cy: 108, noNum: true, needle: '#f2f2f2' });
      dial(420, 0.55 + Math.min(0.25, this.rpm / 40000), 1, 0.25, 'olie °C', 0, { R: 64, cy: 108, noNum: true, needle: '#f2f2f2' });
    } else if (ui === 'amg') {
      // AMG: to runde visere med roede visere og roed ring, gear i en roed boks og koereprogram i midten
      dial(110, this.rpm / 1000, maxR, 1, 'x1000 o/min', K.red / 1000, { R: 84, needle: '#e0102a', ring: '#3a1418', face: '#0a0a0b' });
      dial(402, kmh, K.vmaxDial, 40, 'km/t', 0, { R: 84, needle: '#e0102a', ring: '#3a1418', face: '#0a0a0b' });
      x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillStyle = '#c8102e'; x.fillRect(226, 46, 60, 60);
      x.fillStyle = '#fff'; x.font = '700 44px Helvetica, Arial'; x.fillText(gearTxt, 256, 78);
      x.font = '700 26px Helvetica, Arial'; x.fillText(String(Math.round(kmh)), 256, 132);
      x.fillStyle = '#c8102e'; x.font = '700 13px Helvetica, Arial'; x.fillText('S+', 256, 160);
      x.fillStyle = '#8f9aa6'; x.font = 'italic 700 13px Helvetica, Arial'; x.fillText('AMG', 256, 22);
    } else if (ui === 'one') {
      // AMG ONE: F1-rat med skiftelys hen over toppen, stort gear i midten, fart og batteri (ERS)
      const n = 15, f = Math.min(1, Math.max(0, (this.rpm - K.idle) / (K.red - K.idle)));
      for (let i = 0; i < n; i++) {
        const lit = f * n > i + 0.3, col = i < 5 ? '#19e05a' : i < 10 ? '#ff2a1a' : '#2f6bff';
        x.fillStyle = lit ? (f > 0.97 && Math.floor(performance.now() / 80) % 2 ? '#2f6bff' : col) : '#16191c';
        x.beginPath(); x.arc(256 - 154 + i * 22, 52, 8, 0, 6.3); x.fill();
      }
      x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillStyle = '#fff'; x.font = '700 64px Helvetica, Arial'; x.fillText(gearTxt, 396, 106);
      x.fillStyle = '#00d2be'; x.font = '700 40px Helvetica, Arial'; x.fillText(String(Math.round(kmh)), 116, 104);
      x.fillStyle = '#8f9aa6'; x.font = '600 13px Helvetica, Arial'; x.fillText('KM/T', 116, 134); x.fillText('ERS', 186, 74);
            const ers = 0.4 + 0.6 * (1 - this.throttle * 0.5);
      x.fillStyle = '#20252b'; x.fillRect(206, 69, 120, 9); x.fillStyle = '#00d2be'; x.fillRect(206, 69, 120 * ers, 9);
    } else if (ui === 'tesla') {
      // Tesla: stort tal, PRND og en effektbjaelke
      x.textAlign = 'left'; x.textBaseline = 'middle';
      x.fillStyle = '#f4f4f4'; x.font = '300 92px Helvetica, Arial'; x.fillText(String(Math.round(kmh)), 40, 90);
      x.fillStyle = '#8f9aa6'; x.font = '600 16px Helvetica, Arial'; x.fillText('km/t', 44, 150);
      ['P', 'R', 'N', 'D'].forEach((g, i) => {
        const on = (g === 'R' && this.gear === 'R') || (g === 'D' && this.gear !== 'R');
        x.fillStyle = on ? '#fff' : '#4a5058'; x.font = '700 30px Helvetica, Arial'; x.fillText(g, 300 + i * 46, 70);
      });
      const pw = Math.max(-1, Math.min(1, (this.acc || 0) / 15));
      x.fillStyle = '#20252b'; x.fillRect(300, 120, 180, 10);
      x.fillStyle = pw >= 0 ? '#e9edf2' : '#3ccf6e'; x.fillRect(pw >= 0 ? 340 : 340 + pw * 40, 120, Math.abs(pw) * (pw >= 0 ? 140 : 40), 10);
    } else if (ui === 'panda') {
      // Panda: enkle visere med ravgule tal
      dial(150, kmh, 180, 20, 'km/t', 0, { R: 84, ink: '#ffb347', needle: '#ff8a00' });
      dial(380, this.rpm / 1000, 7, 1, 'x1000 o/min', K.red / 1000, { R: 66, cy: 108, ink: '#ffb347', needle: '#ff8a00' });
      x.textAlign = 'center'; x.fillStyle = '#ffb347'; x.font = '700 18px Helvetica, Arial'; x.fillText(gearTxt, 266, 150);
    } else if (K.motor) {
      // superbikens TFT: omdrejningsbue over toppen, stort gear, fart og laenevinkel
      const f = Math.min(1, this.rpm / 12000);
      x.lineWidth = 22; x.strokeStyle = '#1b1e22'; x.beginPath(); x.moveTo(40, 60); x.lineTo(472, 60); x.stroke();
      x.strokeStyle = this.rpm > K.red - 600 ? '#ff2a1a' : this.rpm > 8000 ? '#ffb000' : '#e9edf2'; x.beginPath(); x.moveTo(40, 60); x.lineTo(40 + 432 * f, 60); x.stroke();
      x.fillStyle = '#d0142c'; x.fillRect(40 + 432 * (K.red / 12000), 48, 432 * (1 - K.red / 12000), 4);
      x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillStyle = '#fff'; x.font = '700 30px Helvetica, Arial'; x.fillText(String(Math.round(kmh)), 120, 126);
      x.fillStyle = '#8f9aa6'; x.font = '600 13px Helvetica, Arial'; x.fillText('KM/T', 120, 156); x.fillText('LÆNING', 400, 156);
      x.fillStyle = '#fff'; x.font = '700 72px Helvetica, Arial'; x.fillText(gearTxt, 256, 124);
      x.fillStyle = '#ffb000'; x.font = '700 30px Helvetica, Arial'; x.fillText(Math.round(Math.abs(this.bikeLean || 0) * 57.3) + '°', 400, 126);
      x.fillStyle = '#c8102e'; x.font = 'italic 700 14px Helvetica, Arial'; x.fillText('RACE', 256, 24);
    } else if (K.car) {
      if (ui === 'm4') [['#5aa0ff', 0], ['#1b2f7a', 1], ['#d01818', 2]].forEach(([c, i]) => { x.fillStyle = c; x.fillRect(244 + i * 9, 8, 7, 18); });
      const maxR = Math.ceil(K.red / 1000) + 1;
      if (K.ev) dial(104, Math.min(100, Math.abs(this.acc || 0) * (this.throttle ? 100 / 17 : 0)), 100, 20, '% effekt');
      else dial(104, this.rpm / 1000, maxR, 1, 'x1000 o/min', K.red / 1000);
      dial(408, kmh, K.vmaxDial, K.vmaxDial / 8, 'km/t');
      x.fillStyle = '#fff'; x.font = '700 58px Helvetica, Arial'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText(gearTxt, 256, 78);
      x.font = '700 30px Helvetica, Arial'; x.fillStyle = '#7fd4ff'; x.fillText(String(Math.round(kmh)), 256, 134);
      x.font = '600 12px Helvetica, Arial'; x.fillStyle = '#8f9aa6'; x.fillText('KM/T', 256, 158);
    } else {
      x.fillStyle = '#7fd4ff'; x.font = '700 120px Helvetica, Arial'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText(String(Math.round(kmh)), 256, 92);
      x.font = '600 26px Helvetica, Arial'; x.fillStyle = '#8f9aa6'; x.fillText('KM/T  ·  EL', 256, 168);
    }
    if (this.blinkOn) {
      x.fillStyle = '#2bff5e';
      const ax = this.blink < 0 ? 226 : 286, d = this.blink;
      x.beginPath(); x.moveTo(ax + d * 16, 22); x.lineTo(ax - d * 6, 10); x.lineTo(ax - d * 6, 34); x.closePath(); x.fill();
    }
    tex.needsUpdate = true;
  }

  update(dt, inp, world) {
    const K = this.cfg, bike = !K.car;
    if (this.fallT > 0) inp = { up: 0, down: 0, steer: 0, hand: true, wheelie: false };      // ligger paa asfalten
    const v = this.v, av = Math.abs(v);
    let throttle = 0, brake = 0;
    const man = this.manual && K.car && !K.ev;
    this.clutch = man ? inp.clutch || 0 : 0;
    if (this.shiftT > 0) this.shiftT -= dt;
    if (man) {
      // manuelt gear: speederen koerer i den retning, gearet peger; bremsen bremser bare
      const g = this.mgear;
      brake = inp.down;
      if (g > 0 && v > -0.5) throttle = inp.up;
      else if (g === -1 && v < 0.5) throttle = -inp.up;
      this.gear = g === -1 ? 'R' : g === 0 ? 'N' : 'D';
    }
    else if (v > 0.4) { throttle = inp.up; brake = inp.down; this.gear = 'D'; }
    else if (v < -0.4) { throttle = -inp.down; brake = inp.up; this.gear = 'R'; }
    else if (inp.up) { throttle = inp.up; this.gear = 'D'; }
    else if (inp.down && !inp.noRev) { throttle = -inp.down; this.gear = 'R'; }     // bremsepedalen bakker ikke; det goer S-tasten
    if (inp.hand) brake = 1;
    this.pedal = inp.up;
    // burnout: speeder og bremse samtidig mens bilen holder stille -> baghjulene spinner
    const burn = !!K.car && inp.up > 0 && inp.down > 0 && av < 2.5;
    this.burnout = burn;
    if (burn) { throttle = 0; brake = 1; if (!man) this.gear = 'D'; }
    // launch control: staa stille og hold mellemrum + speeder. Slip mellemrum, saa skyder bilen af sted med perfekt greb
    const armed = !!K.car && !!inp.hand && inp.up > 0 && av < 1.5 && !burn;
    if (armed) { throttle = 0; brake = 1; if (!man) this.gear = 'D'; }
    if (this.launchArmed && !armed && inp.up > 0 && !inp.hand) this.launchT = 2.8;
    if (!inp.up || inp.down) this.launchT = 0;
    this.launchArmed = armed;
    if (this.launchT > 0) this.launchT -= dt;
    const lnc = this.launchT > 0 && throttle > 0;

    // underlag
    const seg = world.nearestRoad(this.cx, this.cz);
    const onRoad = seg && world._over < 0.9;
    const sand = !onRoad && !!world.inSand && world.inSand(this.cx, this.cz);
    this.surface = onRoad ? 'road' : sand ? 'sand' : 'grass';
    const firm = onRoad || (!K.car && !K.motor);                                 // el-cyklen og loebehjulet koerer lige godt paa graes og sand som paa vej
    this.seg = seg && world._over < 6 ? seg : null;
    // paa togskinnerne koerer man ekstra hurtigt: dobbelt saa meget kraft og meget mindre luftmodstand
    this.onRail = !!(seg && seg.rail && world._over < 0.6);
    const rb = this.onRail ? 2.5 : 1;

    let F = 0;
    if (throttle > 0) F = throttle * Math.min(K.fmax * rb, (K.power * rb) / Math.max(av, 1));
    if (!firm && F > K.mass * K.gripOff * 0.85) F = K.mass * K.gripOff * 0.85;
    const trc = this.trac || this.wet;                             // greb ligeud (traek og bremse); i sne bedre end grebet i sving
    const slip = firm && trc < 1 && F > K.mass * K.grip * trc * 0.9;     // hjulspin paa vaad eller glat vej
    if (slip) F = K.mass * K.grip * trc * 0.9;      // hjulene spinner paa graes og grus
    else if (throttle < 0) F = av < K.revMax ? throttle * K.rev : 0;
    // uden traction control: baghjulene slipper, naar motoren traekker mere end daekkene kan holde
    let tcSpin = 0;
    if (K.car && this.tc === false && throttle > 0 && F > 0) {
      const lim = K.mass * (onRoad ? K.grip * trc * (K.tcGrip || 0.7) : K.gripOff * 0.5);
      const want = throttle * Math.min(K.fmax, K.power / Math.max(av, 1));
      if (want > lim) { tcSpin = Math.min(1, (want / lim - 1) * 1.4 + 0.25); F = Math.min(F, lim * 0.88); }
    }
    if (lnc) { F = throttle * Math.min(K.fmax * 1.2 * rb, (K.power * 1.15 * rb) / Math.max(av, 1)); tcSpin = 0; }      // launch: fuld kraft uden hjulspin
    let mfrac = 0;                                                 // manuelt gear: hvor hoejt motoren drejer (0-1)
    if (man && this.mgear > 0) {
      const [blo, bhi] = this.band(this.mgear), kw = av * 3.6;
      mfrac = Math.max(0, (kw - blo) / (bhi - blo));
      if (F > 0) {
        let eff = this.mgear === 1 ? 1 : Math.max(0.2, Math.min(1, 0.25 + (kw / Math.max(blo, 1)) * 0.75));     // for hoejt gear: motoren traekker tungt
        if (kw >= bhi) eff = 0;                                    // omdrejningsbegraenser
        F *= eff * (this.shiftT > 0 ? 0.15 : 1);
      }
    }
    if (man) F *= 1 - this.clutch;                                 // koblingen trykket ned: intet traek
    this.tcSpin = tcSpin;
    const drag = K.drag * v * av * (this.onRail ? 0.35 : 1);
    const roll = (firm ? K.roll : sand ? K.rollOff * 4.5 : K.rollOff) * Math.sign(v) * Math.min(1, av * 2);
    let a = (F - drag - roll) / K.mass;
    if (!throttle && av > 0.05) a -= Math.sign(v) * (man && this.mgear > 0 ? (0.35 + 1.4 * Math.min(mfrac, 1)) * (1 - this.clutch) : man && this.mgear === 0 ? 0.15 : 0.35);          // motorbremse, kraftigere i lavt gear
    if (man && this.mgear > 0 && mfrac > 1 && this.clutch < 0.5) a -= Math.sign(v) * 3.5;     // gearet ned for tidligt: motoren bremser hårdt
    a -= 9.81 * Math.sin(this.gp);                                 // tyngdekraften paa bakker
    if (brake) {
      const dec = (firm ? K.brake * trc : K.brakeOff * Math.min(1, trc + 0.25)) * brake;
      if (av <= dec * dt) { this.v = 0; a = 0; } else a -= Math.sign(v) * dec;
    }
    this.v += a * dt;
    if (!throttle && Math.abs(this.v) < 0.3) this.v = 0;           // holder stille paa bakker
    if (!firm && Math.abs(this.v) > (sand ? 14 : K.offMax)) this.v *= 1 - dt * (sand ? 1.6 : 0.5);
    this.acc = a; this.throttle = burn || armed ? 1 : Math.abs(throttle); this.braking = brake > 0 && !armed;
    // hjulspin: fuld roeg ved burnout, lidt ved haard start og ved haandbremse i fart
    this.spin = burn ? 1 : !K.car || !onRoad ? 0 : (tcSpin ? 0.35 + tcSpin * 0.65 : slip ? 0.4 : throttle > 0.9 && av < 9 && K.fmax > 9000 ? 0.3 : inp.hand && av > 8 ? 0.5 : 0);

    // styring: mindre udslag ved hoej fart
    const sp = Math.abs(this.v);
    const gripSteer = Math.atan((K.L * (firm ? K.grip * (K.hs || 1) * (1 + (K.aero || 0) * Math.min(1, sp / 70)) * this.wet : K.gripOff * Math.min(1, this.wet + 0.25))) / Math.max(sp * sp, 1));
    const maxSteer = Math.min(K.maxSteer, gripSteer);
    let target = inp.steer * maxSteer * Math.max(0.12, 1 - (this.wheelie || 0) * 0.85);
    this.skid = 0; this.wheelAng = null;
    if (K.car && inp.wheel != null) {
      // rat 1:1: rattet i bilen drejer lige saa meget som det rigtige rat. Fuldt udslag ved 450° til hver side (et rat paa 900°)
      const want = inp.wheel / (7.854 / K.maxSteer);
      target = Math.max(-maxSteer, Math.min(maxSteer, want));
      this.wheelAng = inp.wheel;
      // drejer man mere, end daekkene kan holde, hviner de, og bilen drejer ikke mere
      if (gripSteer < K.maxSteer && sp > 4) this.skid = Math.min(1, Math.max(0, (Math.abs(want) / gripSteer - 1.1) * 0.9)) * Math.min(1, sp / 12);
    }
    const rate = (Math.abs(target) < Math.abs(this.steer) ? 2.6 : 1.5 + 1.2 / (1 + sp * 0.1)) * (K.steerRate || 1) * (inp.wheel != null ? 10 : inp.direct ? 4 : 1) * dt;        // med rat foelger hjulene rattet direkte
    this.steer += Math.max(-rate, Math.min(rate, target - this.steer));
    if (Math.abs(this.steer) > maxSteer) this.steer = Math.sign(this.steer) * maxSteer;
    const yaw = (this.v / K.L) * Math.tan(this.steer);
    this.h += yaw * dt;
    // power-overstyring: med spinnende baghjul skrider bagenden ud i svinget, og bilen peger laengere ind end den koerer
    let dr = this.drift || 0;
    if (tcSpin && sp > 3) dr += (this.steer / K.maxSteer) * tcSpin * (2.2 + sp * 0.05) * dt + Math.sign(dr) * tcSpin * 0.25 * dt;
    // sne og is: bilen skrider ud i svingene, ogsaa med traction control, og retter sig kun langsomt op
    const icy = K.car && onRoad && !!this.icy;
    if (icy && sp > 4) dr += (this.steer / Math.max(maxSteer, 0.02)) * Math.min(1, sp / 14) * (0.55 + this.throttle * 0.9 + (brake ? 0.5 : 0)) * dt;
    dr -= dr * Math.min(1, (tcSpin ? 0.7 : icy ? 0.9 : 3.2) * dt);
    if (inp.steer && Math.sign(inp.steer) !== Math.sign(dr)) dr -= dr * Math.min(1, 2.4 * dt);      // kontrastyring retter op
    if (Math.abs(dr) > 1.25) dr = Math.sign(dr) * 1.25;
    if (sp < 1.5) dr *= 1 - Math.min(1, dt * 6);
    this.h += dr - (this.drift || 0); this.drift = dr;
    this.v *= 1 - Math.min(0.5, Math.abs(dr)) * 0.5 * dt;                                         // et skred koster fart
    const mh = this.h - dr;
    this.x += Math.sin(mh) * this.v * dt; this.z += -Math.cos(mh) * this.v * dt;

    // bygninger
    const fx = Math.sin(this.h), fz = -Math.cos(this.h);
    for (const off of K.circles) {
      if (world.collide(this.x + fx * off, this.z + fz * off, K.crad, _c)) {
        this.x += _c.px; this.z += _c.pz;
        const pl = Math.hypot(_c.px, _c.pz) || 1;
        const imp = ((_c.px * fx + _c.pz * fz) / pl) * Math.sign(this.v || 1);
        if (imp < -0.25) { if (Math.abs(this.v) > 4) this.crash = true; this.v *= Math.max(0, 1 + imp * 1.1); }
      }
    }
    this.sync();

    // vand
    if (!onRoad && world.inWater(this.cx, this.cz)) {
      this.sink += dt * 0.7; this.v *= 1 - dt * 3;
      if (this.sink > 1.2) { const s = this.safe; this.place(s.x, s.z, s.h); if (this.onReset) this.onReset('Plask! Du kørte i vandet – du er sat tilbage på vejen.'); }
    } else {
      this.sink = Math.max(0, this.sink - dt);
      this.safeT += dt;
      if (onRoad && this.safeT > 1 && seg && seg.kind !== 'p') { this.safeT = 0; this.safe = { x: this.cx, z: this.cz, h: this.h }; }
    }

    // karrosseri og hjul
    const latAcc = this.v * yaw;
    this.latAcc = latAcc; this.yawRate = yaw;
    // affjedring: susp < 1 er stivere (mindre kraengning og nik), og stive biler falder hurtigere til ro
    const susp = K.susp || 1, sRate = Math.min(1, dt * 6 / Math.sqrt(susp));
    this.pitch += (-(this.acc || 0) * 0.006 * susp - this.pitch) * sRate;
    this.roll += (latAcc * 0.007 * susp - this.roll) * sRate;
    const shake = onRoad ? 0 : Math.sin(performance.now() * 0.03) * 0.006 * Math.min(1, sp / 5);
    if (bike) {
      // stejl: hold Shift nede under fremdrift, saa loefter forhjulet sig
      // Shift + speeder loefter forhjulet. Derefter holder speederen det oppe og bremsen saenker det.
      // Ved balancepunktet baerer det sig selv; kommer man forbi, vaelter man bagover.
      if (K.wheelie) {
        let th = this.wheelie, om = this.wheelieV || 0, al = 0;
        const lifted = th > 0.02, gas = this.v > 2.5 && this.gear === 'D' ? inp.up : 0;
        if (inp.wheelie || (lifted && !K.motor)) al += gas * (inp.wheelie ? 7.4 : 3.6);
        // superbiken: fuld gas i 1. og 2. gear loefter selv forhjulet, som en fjeder mod ca. 13 grader (Shift loefter mere)
        if (K.motor && !inp.wheelie && gas > 0.8 && (this.gearNo || 1) <= 2 && (this.acc || 0) > 6) {
          const pw = Math.min(1, ((this.acc || 0) - 6) / 6);
          al += pw * (5.8 + 30 * (0.2 - th));
        }
        if (lifted || al > 0) {
          // foer balancepunktet traekker tyngden forhjulet ned; efter det tipper man langsomt bagover
          al += (th < BALANCE ? -7 * Math.sin(BALANCE - th) : 3.2 * Math.sin(th - BALANCE) - (gas ? 0 : 0.9)) - 4.6 * om;
          if (inp.down) al -= 16;
          if (this.v < 2) al -= 10;
          om += al * dt; th += om * dt;
        }
        if (th <= 0) { th = 0; om = 0; }
        if (th > FALL) {
          th = 0; om = 0; this.v = 0; this.fallT = 1.6;
          if (this.onReset) this.onReset('Du væltede bagover! Brems med S, før du når for langt bagover.');
        }
        this.wheelie = th; this.wheelieV = om;
      }
      // stoppie: Shift + haard opbremsning loefter baghjulet. Bremser man for haardt for laenge, flyver man over styret
      if (K.motor) {
        let st = this.stoppie, so = this.stoppieV;
        const dec = inp.wheelie && this.braking && this.v > 3 && this.fallT <= 0 ? K.brake * (inp.down || (inp.hand ? 1 : 0)) : 0;      // kun med Shift + bremse
        let sa = Math.max(0, dec - 8) * 0.75 * Math.min(1, this.v / 15) - 6 * Math.sin(st) - 4.5 * so;      // fuld brems giver ca. 20 grader
        if (st <= 0 && sa < 0) { st = 0; so = 0; } else { so += sa * dt; st += so * dt; }
        if (st < 0) { st = 0; so = 0; }
        if (st > 0.85) {
          st = 0; so = 0; this.v = 0; this.fallT = 1.6;
          if (this.onReset) this.onReset('Du fløj over styret! Slip bremsen lidt, når baghjulet løfter sig.');
        }
        this.stoppie = st; this.stoppieV = so;
        this.m2.stop.rotation.x = -st;
      }
      if (this.fallT > 0) this.fallT -= dt;
      this.m2.rig.visible = !!this.fp; this.m2.jacket.visible = !this.fp;
      this.m2.pivot.rotation.x = (this.fallT > 0 ? 1.5 : this.wheelie) + shake;
      // motorcyklen laener rigtigt: vinklen hvor tyngde og sidekraft gaar op (op til ca. 55 grader); cyklerne lidt
      const leanT = K.motor ? Math.max(-0.96, Math.min(0.96, -Math.atan(latAcc / 9.81))) : Math.max(-0.5, Math.min(0.5, -latAcc * 0.085));
      if (K.motor) {
        // blød fjeder: motorcyklen ruller roligt ned i svinget og roligt op igen, uden at slaa over
        this.bikeLeanV = (this.bikeLeanV || 0) + ((leanT - this.bikeLean) * 18 - (this.bikeLeanV || 0) * 8.5) * dt;
        this.bikeLean += this.bikeLeanV * dt;
      } else this.bikeLean += (leanT - this.bikeLean) * Math.min(1, dt * 20);
      this.m2.lean.rotation.z = this.bikeLean * (1 - Math.min(1, this.wheelie));
      // styret drejer med: tydeligt ved lav fart, kun lidt i hoej fart (som paa en rigtig motorcykel)
      if (this.m2.steerG) this.m2.steerG.rotation.y = -Math.max(-0.6, Math.min(0.6, this.steer * 1.3));
      for (const w of this.m2.wheels) w.rotation.x -= (this.v * dt) / K.wheelR;
    } else {
      const M = this.model;
      M.bodyGrp.rotation.x = -this.pitch * 0.6 + shake;
      M.bodyGrp.rotation.z = this.roll * 0.6 + (this.burnout ? Math.sin(performance.now() * 0.09) * 0.012 : 0);
      for (const w of M.wheels) {
        if (w.front) w.pivot.rotation.y = -this.steer;
        w.w.rotation.x -= !w.front && this.burnout ? 75 * dt : (this.v * dt) / K.wheelR;
      }
      M.swheel.rotation.z = this.wheelAng != null ? -this.wheelAng : -this.steer * 3.2;     // med rat: samme vinkel som det rigtige rat
      // foereren: hoejre fod flytter mellem speeder og bremse, haenderne foelger rattet
      const D = M.drv, onBrake = this.braking || this.burnout;
      D.footX += ((onBrake ? D.brakeX : D.gasX) - D.footX) * Math.min(1, dt * 14);
      const moving = Math.abs(D.footX - (onBrake ? D.brakeX : D.gasX)) > 0.03;
      const pr = moving ? 0 : onBrake ? 1 : this.throttle;
      D.press += (pr - D.press) * Math.min(1, dt * 16);
      D.pedGas.rotation.x = onBrake ? 0 : -D.press * 0.38; D.pedBrake.rotation.x = onBrake ? -D.press * 0.3 : 0;
      const lift = moving ? 0.05 : 0, fz = D.pz + 0.2 - D.press * 0.045, fyy = D.fy + 0.02 + lift;
      D.shoeR.position.set(D.footX, fyy, fz); D.shoeR.rotation.x = 0.62 - D.press * 0.22;
      const kx = D.footX - 0.02, ky = D.fy + 0.33, kz = D.hip[2] - 0.5;
      setBar(D.thighR, D.hip[0] + 0.1, D.hip[1], D.hip[2], kx, ky, kz);
      setBar(D.shinR, kx, ky, kz, D.footX, fyy + 0.1, fz + 0.04);
      const wa = M.swheel.rotation.z, R = 0.155;
      for (const [sgn, arm, hand] of [[-1, D.armL, D.handL], [1, D.armR, D.handR]]) {
        const a = wa + (sgn < 0 ? Math.PI : 0) + sgn * 0.12, lx2 = Math.cos(a) * R, ly2 = Math.sin(a) * R;
        const hx = D.wc[0] + lx2, hy = D.wc[1] + ly2 * 0.921, hz = D.wc[2] - ly2 * -0.389 * -1 + 0.02;
        hand.position.set(hx, hy, hz); hand.rotation.set(-0.4, 0, a);
        const sx2 = D.sh[0] + sgn * 0.21, sy2 = D.sh[1], sz2 = D.sh[2];
        const ex2 = (sx2 + hx) / 2 + sgn * 0.07, ey2 = (sy2 + hy) / 2 - 0.1, ez2 = (sz2 + hz) / 2 + 0.05;
        setBar(arm[0], sx2, sy2, sz2, ex2, ey2, ez2); setBar(arm[1], ex2, ey2, ez2, hx, hy, hz + 0.03);
      }
      if (!!this.fp !== D.clipOn) { D.clipOn = !!this.fp; D.fpOnly.visible = D.clipOn; D.body.visible = !D.clipOn; }
      M.lightMat.color.set(this.braking ? '#ff2a1a' : this.gear === 'R' && sp > 0.1 ? '#ffffff' : '#5a0a0a');
    }

    // flammer: ved gasslip paa hoeje omdrejninger, ved gearskift under fuld gas og under burnout
    if (K.flames) {
      this.hiThrT = this.throttle > 0.5 ? 0.5 : Math.max(0, (this.hiThrT || 0) - dt);
      if (this.hiThrT > 0 && this.throttle < 0.12 && this.prevThr >= 0.12 && this.rpm > 4500) { this.flameT = 0.9; this.hiThrT = 0; }     // ogsaa ved gradvist slip af en pedal
      if (this.gearNo > this.prevGear && this.throttle > 0.8) this.flameT = Math.max(this.flameT, 0.22);
      if (this.burnout) this.flameT = Math.max(this.flameT, 0.15);
      if (this.onRail && this.throttle > 0.5) this.flameT = Math.max(this.flameT, 0.12);     // flammer under skinne-turbo
    }
    this.prevThr = this.throttle; this.prevGear = this.gearNo || 1;
    if (this.flameT > 0) this.flameT -= dt;
    if (this.model) for (const f of this.model.flames) {
      const on = this.flameT > 0 && Math.random() < 0.7;
      f.visible = on;
      if (on) { const s = f.userData.base * (0.6 + Math.random() * 0.9); f.scale.set(s, s, 1); f.material.rotation = Math.random() * 6.28; }
    }

    // blinklys: blinker i takt og slaar selv fra, naar rattet er rettet op efter et sving
    if (this.blink) {
      this.blinkT += dt;
      this.blinkOn = this.blinkT % 0.74 < 0.37;
      if (this.steer * this.blink > 0.1) { this.blinkArmed = true; this.blinkStraight = 0; }
      else if (this.blinkArmed && Math.abs(this.steer) < 0.03) { this.blinkStraight += dt; if (this.blinkStraight > 0.7) this.setBlink(0); }
    } else this.blinkOn = false;
    if (this.model) {
      this.model.blMat[0].color.set(this.blinkOn && this.blink < 0 ? '#ffae00' : '#4a2c00');
      this.model.blMat[1].color.set(this.blinkOn && this.blink > 0 ? '#ffae00' : '#4a2c00');
      const bs = this.model.stalks.blink;                 // blinkarmen: ned for venstre, op for hoejre
      bs.rotation.z += (-this.blink * 0.22 - bs.rotation.z) * Math.min(1, dt * 18);
    }

    // omdrejninger og gear (kun til lyd og instrument)
    const kmh = sp * 3.6, G = K.G;
    let gi = 0;
    while (kmh > G[gi + 1]) gi++;
    const lo = G[gi] * 0.62;
    const tr = this.launchArmed ? (K.ev ? 0 : K.red * 0.6 + Math.sin(performance.now() * 0.05) * 160)      // launch control holder omdrejningerne
      : this.burnout ? K.red - 320 + Math.sin(performance.now() * 0.045) * 230      // hakker paa omdrejningsbegraenseren
      : K.idle + (K.red - K.idle) * ((kmh - lo) / (G[gi + 1] - lo)) + this.throttle * 400;
    let trM = tr;
    if (man) {
      const g = this.mgear;
      if (g === 0 || this.clutch > 0.5) trM = K.idle + (K.red - K.idle) * 0.95 * (this.pedal || 0);            // frigear/kobling: motoren kan rives op
      else if (g === -1) trM = K.idle + kmh * 140 + this.throttle * 300;
      else { const [blo, bhi] = this.band(g); trM = K.idle + (K.red - K.idle) * Math.max(0, (kmh - blo) / (bhi - blo)); if (kmh >= bhi) trM = K.red + Math.sin(performance.now() * 0.06) * 150; }
      if ((g === 0 || this.clutch > 0.5) && this.pedal > 0) this.throttle = Math.max(this.throttle, this.pedal);
    }
    this.rpm += (trM - this.rpm) * Math.min(1, dt * (trM < this.rpm ? 5 : 9));
    this.gearNo = man ? Math.max(1, this.mgear) : gi + 1;
  }
}
