import * as THREE from 'three';
import { mergeColored } from './geo.js';

export const CAR_LEN = 4.3, CAR_W = 1.8;

function cabin() {
  const g = new THREE.BoxGeometry(1.62, 0.56, 2.5);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) { p.setZ(i, p.getZ(i) * 0.72); p.setX(i, p.getX(i) * 0.9); }
  g.computeVertexNormals();
  return g.translate(0, 1.1, 0.25);
}

export function wheelGeo() {
  return new THREE.CylinderGeometry(0.32, 0.32, 0.24, 12).rotateZ(Math.PI / 2);
}

/** Lavpoly-bil. Forenden peger mod -z, origo midt under bilen. */
export function carGeometries(withWheels = true, extra = []) {
  const body = mergeColored([
    [new THREE.BoxGeometry(CAR_W, 0.55, CAR_LEN).translate(0, 0.56, 0), '#ffffff'],
    [new THREE.BoxGeometry(1.47, 0.07, 1.82).translate(0, 1.41, 0.25), '#ffffff'],
  ]);
  const parts = [
    [cabin(), '#1b242e'],
    [new THREE.BoxGeometry(1.72, 0.2, 0.1).translate(0, 0.4, -2.13), '#1a1a1c'],
    [new THREE.BoxGeometry(1.72, 0.2, 0.1).translate(0, 0.4, 2.13), '#1a1a1c'],
    [new THREE.BoxGeometry(0.42, 0.15, 0.06).translate(-0.6, 0.68, -2.16), '#fff8d8'],
    [new THREE.BoxGeometry(0.42, 0.15, 0.06).translate(0.6, 0.68, -2.16), '#fff8d8'],
  ];
  if (withWheels) {
    for (const sx of [-0.82, 0.82]) for (const sz of [-1.32, 1.32]) parts.push([wheelGeo().translate(sx, 0.32, sz), '#141414']);
  }
  parts.push(...extra);
  const detail = mergeColored(parts);
  const lights = mergeColored([
    [new THREE.BoxGeometry(0.44, 0.15, 0.06).translate(-0.6, 0.7, 2.16), '#ffffff'],
    [new THREE.BoxGeometry(0.44, 0.15, 0.06).translate(0.6, 0.7, 2.16), '#ffffff'],
  ]);
  return { body, detail, lights };
}

/** Oevrige trafikanters koeretoejer. hl = halv laengde, rad = kollisionsradius, vmax i km/t, pal = farver. */
export function vehicleGeometries(type) {
  const B = (w, h, l, x, y, z) => new THREE.BoxGeometry(w, h, l).translate(x, y, z);
  const wheels = (parts, r, w, sx, zs) => { for (const s of [-sx, sx]) for (const z of zs) parts.push([new THREE.CylinderGeometry(r, r, w, 12).rotateZ(Math.PI / 2).translate(s, r, z), '#141414']); };
  const glass = '#1b242e', black = '#1a1a1c', lamp = '#fff8d8';
  if (type === 'hatch') {
    const body = mergeColored([[B(1.68, 0.6, 3.7, 0, 0.6, 0), '#ffffff'], [B(1.42, 0.07, 1.7, 0, 1.47, 0.45), '#ffffff'], [B(1.5, 0.5, 0.1, 0, 1.15, 1.78), '#ffffff']]);
    const parts = [[B(1.5, 0.56, 2.2, 0, 1.16, 0.4), glass], [B(1.62, 0.2, 0.1, 0, 0.42, -1.83), black], [B(1.62, 0.2, 0.1, 0, 0.42, 1.83), black],
      [B(0.36, 0.14, 0.06, -0.58, 0.72, -1.86), lamp], [B(0.36, 0.14, 0.06, 0.58, 0.72, -1.86), lamp]];
    wheels(parts, 0.3, 0.22, 0.77, [-1.15, 1.15]);
    const lights = mergeColored([[B(0.3, 0.2, 0.06, -0.62, 0.8, 1.86), '#ffffff'], [B(0.3, 0.2, 0.06, 0.62, 0.8, 1.86), '#ffffff']]);
    return { body, detail: mergeColored(parts), lights, hl: 1.85, rad: 0.9, vmax: 130 };
  }
  if (type === 'suv') {
    const body = mergeColored([[B(1.92, 0.78, 4.7, 0, 0.78, 0), '#ffffff'], [B(1.66, 0.07, 2.9, 0, 1.83, 0.45), '#ffffff']]);
    const parts = [[B(1.74, 0.62, 3.0, 0, 1.48, 0.45), glass], [B(1.84, 0.26, 0.1, 0, 0.5, -2.33), black], [B(1.84, 0.26, 0.1, 0, 0.5, 2.33), black],
      [B(0.44, 0.16, 0.06, -0.66, 0.95, -2.36), lamp], [B(0.44, 0.16, 0.06, 0.66, 0.95, -2.36), lamp]];
    wheels(parts, 0.38, 0.26, 0.86, [-1.45, 1.45]);
    const lights = mergeColored([[B(0.36, 0.22, 0.06, -0.72, 1.0, 2.36), '#ffffff'], [B(0.36, 0.22, 0.06, 0.72, 1.0, 2.36), '#ffffff']]);
    return { body, detail: mergeColored(parts), lights, hl: 2.35, rad: 0.98, vmax: 130 };
  }
  if (type === 'van') {
    const body = mergeColored([[B(1.98, 1.55, 3.9, 0, 1.2, 0.7), '#ffffff'], [B(1.98, 0.75, 1.4, 0, 0.8, -1.95), '#ffffff'], [B(1.9, 0.08, 1.2, 0, 1.94, -1.4), '#ffffff']]);
    const parts = [[B(1.84, 0.7, 1.3, 0, 1.55, -1.72), glass], [B(1.9, 0.24, 0.1, 0, 0.46, -2.66), black], [B(1.9, 0.24, 0.1, 0, 0.46, 2.66), black],
      [B(0.4, 0.18, 0.06, -0.7, 0.9, -2.66), lamp], [B(0.4, 0.18, 0.06, 0.7, 0.9, -2.66), lamp]];
    wheels(parts, 0.36, 0.25, 0.88, [-1.7, 1.75]);
    const lights = mergeColored([[B(0.2, 0.5, 0.06, -0.86, 1.2, 2.66), '#ffffff'], [B(0.2, 0.5, 0.06, 0.86, 1.2, 2.66), '#ffffff']]);
    return { body, detail: mergeColored(parts), lights, hl: 2.7, rad: 1.0, vmax: 110, pal: ['#f1f1f1', '#f1f1f1', '#f1f1f1', '#c9cdd2', '#2a2c30', '#b3261e', '#f2c400', '#1f5fa8'] };
  }
  if (type === 'truck') {
    // forvogn med foererhus og fast kasse
    const body = mergeColored([[B(2.45, 2.2, 2.1, 0, 1.95, -3.6), '#ffffff'], [B(2.3, 0.3, 0.6, 0, 3.2, -3.3), '#ffffff']]);
    const parts = [[B(2.5, 2.7, 6.9, 0, 2.5, 1.2), '#dfe2e6'], [B(2.52, 0.08, 6.92, 0, 1.18, 1.2), '#8d9299'], [B(2.2, 0.75, 0.08, 0, 2.35, -4.66), glass],
      [B(0.08, 0.6, 0.9, -1.23, 2.3, -4.0), glass], [B(0.08, 0.6, 0.9, 1.23, 2.3, -4.0), glass],
      [B(1.0, 0.5, 8.6, 0, 0.82, 0.3), '#232528'], [B(2.4, 0.4, 0.14, 0, 0.72, -4.66), black], [B(2.4, 0.16, 0.12, 0, 0.62, 4.66), black],
      [B(0.4, 0.2, 0.06, -0.9, 1.15, -4.68), lamp], [B(0.4, 0.2, 0.06, 0.9, 1.15, -4.68), lamp]];
    wheels(parts, 0.52, 0.34, 1.05, [-3.5, 2.3, 3.5]);
    const lights = mergeColored([[B(0.4, 0.18, 0.06, -0.95, 0.95, 4.72), '#ffffff'], [B(0.4, 0.18, 0.06, 0.95, 0.95, 4.72), '#ffffff']]);
    return { body, detail: mergeColored(parts), lights, hl: 4.75, rad: 1.3, vmax: 82, big: true, pal: ['#b3261e', '#1f5fa8', '#f1f1f1', '#1f7a3d', '#e07b2a', '#2a2c30', '#f2c400'] };
  }
  if (type === 'bus') {
    const body = mergeColored([[B(2.55, 1.15, 11.8, 0, 0.95, 0), '#ffffff'], [B(2.55, 0.5, 11.8, 0, 2.8, 0), '#ffffff'], [B(2.4, 0.12, 11.2, 0, 3.1, 0), '#ffffff']]);
    const parts = [[B(2.5, 1.05, 11.7, 0, 2.03, 0), glass], [B(2.3, 0.3, 0.1, 0, 2.86, -5.9), '#101010'],
      [B(2.5, 0.3, 0.12, 0, 0.5, -5.9), black], [B(2.5, 0.3, 0.12, 0, 0.5, 5.9), black],
      [B(0.4, 0.2, 0.06, -0.95, 0.85, -5.92), lamp], [B(0.4, 0.2, 0.06, 0.95, 0.85, -5.92), lamp]];
    for (let z = -4.4; z < 5.2; z += 1.6) for (const sx of [-1.27, 1.27]) parts.push([B(0.05, 1.05, 0.12, sx, 2.03, z), '#d9dcdf']);
    wheels(parts, 0.5, 0.32, 1.1, [-3.7, 3.4]);
    const lights = mergeColored([[B(0.3, 0.4, 0.06, -1.05, 1.0, 5.92), '#ffffff'], [B(0.3, 0.4, 0.06, 1.05, 1.0, 5.92), '#ffffff']]);
    return { body, detail: mergeColored(parts), lights, hl: 5.9, rad: 1.3, vmax: 80, big: true, pal: ['#f2c400', '#f2c400', '#f2c400', '#1f5fa8', '#f1f1f1'] };
  }
  if (type === 'police') {
    // patruljevogn: hvid med blaa stribe, gul bagende og lygtebro paa taget
    const g = carGeometries(true, [[B(1.83, 0.2, 3.4, 0, 0.58, 0.1), '#1746d1'], [B(1.84, 0.1, 1.2, 0, 0.72, 0.9), '#d8ff2e'],
      [B(0.5, 0.14, 0.26, -0.32, 1.52, 0.25), '#2b55e8'], [B(0.5, 0.14, 0.26, 0.32, 1.52, 0.25), '#2b55e8'], [B(0.14, 0.1, 0.22, 0, 1.5, 0.25), '#d9dcdf']]);
    return { ...g, hl: 2.35, rad: 0.925, vmax: 130, pal: ['#f4f4f4'] };
  }
  return { ...carGeometries(true), hl: 2.35, rad: 0.925, vmax: 130 };
}

function fatWheel() { return new THREE.CylinderGeometry(0.37, 0.37, 0.17, 14).rotateZ(Math.PI / 2); }
export { fatWheel };

/** Superbike med foerer i tuck. Forenden peger mod -z, akslerne ved z = -0.72 og +0.72. body = foereren (dragt og hjelm), detail = motorcyklen. */
export function motoGeometries() {
  const B = (w, h, l, x, y, z) => new THREE.BoxGeometry(w, h, l).translate(x, y, z);
  // kasse fra punkt a til punkt b
  const bar = (a, b, w, h) => {
    const A = new THREE.Vector3(...a), Bv = new THREE.Vector3(...b), d = Bv.clone().sub(A);
    const g = new THREE.BoxGeometry(w, h, d.length());
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), d.normalize()));
    return g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  };
  const red = '#c8102e', blk = '#111214', gry = '#3a3d42', gold = '#c9a13a';
  const detail = mergeColored([
    [new THREE.BoxGeometry(0.34, 0.3, 0.46).rotateX(-0.35).translate(0, 0.92, -0.66), red],                  // naese
    [new THREE.BoxGeometry(0.3, 0.03, 0.22).rotateX(-0.75).translate(0, 1.12, -0.5), '#1b242e'],             // vindskaerm
    [B(0.08, 0.04, 0.03, -0.09, 0.9, -0.9), '#fff8d8'], [B(0.08, 0.04, 0.03, 0.09, 0.9, -0.9), '#fff8d8'],     // smalle lygter
    [B(0.4, 0.4, 0.72, 0, 0.66, -0.24), red],                                                                   // sidekaaber
    [B(0.06, 0.16, 0.3, -0.2, 0.62, -0.3), blk], [B(0.06, 0.16, 0.3, 0.2, 0.62, -0.3), blk],                   // luftudtag
    [B(0.28, 0.12, 0.56, 0, 0.36, -0.14), blk],                                                                 // bugplade
    [B(0.24, 0.28, 0.34, 0, 0.5, 0.06), gry],                                                                   // V2-motoren
    [B(0.34, 0.2, 0.46, 0, 0.98, -0.1), red],                                                                   // tank
    [B(0.26, 0.07, 0.36, 0, 0.94, 0.3), blk],                                                                   // saede
    [new THREE.BoxGeometry(0.22, 0.14, 0.5).rotateX(0.22).translate(0, 1.0, 0.56), red],                       // hale
    [B(0.16, 0.04, 0.03, 0, 1.0, 0.82), '#7a0a10'],                                                             // baglygte
    [bar([0.12, 0.31, 0.72], [0.12, 0.5, 0.06], 0.08, 0.1), gry],                                               // enkeltsidet svingarm
    [B(0.03, 0.03, 0.12, -0.2, 1.1, -0.6), blk], [B(0.03, 0.03, 0.12, 0.2, 1.1, -0.6), blk],                 // spejlarme (spejlene laves i player.js)
    [new THREE.CylinderGeometry(0.06, 0.07, 0.3, 8).rotateX(Math.PI / 2 - 0.15).translate(-0.14, 0.34, 0.24), '#9aa0a6'],   // lydpotte
  ]);
  // det der drejer med styret: forgaffel, styr og bremseskiver (forhjulet saettes paa i player.js)
  const front = mergeColored([
    [bar([-0.08, 0.31, -0.72], [-0.08, 1.0, -0.55], 0.06, 0.06), gold], [bar([0.08, 0.31, -0.72], [0.08, 1.0, -0.55], 0.06, 0.06), gold],
    [B(0.5, 0.035, 0.035, 0, 1.02, -0.46), blk],                                                                // clip-on styr
    [B(0.04, 0.05, 0.06, 0, 1.0, -0.54), blk],                                                                  // topbro
    [new THREE.CylinderGeometry(0.15, 0.15, 0.02, 14).rotateZ(Math.PI / 2).translate(-0.08, 0.31, -0.72), '#9aa0a6'],      // bremseskiver
    [new THREE.CylinderGeometry(0.15, 0.15, 0.02, 14).rotateZ(Math.PI / 2).translate(0.08, 0.31, -0.72), '#9aa0a6'],
  ]);
  const suit = '#1c1d20', lid = '#f2f2f2';
  const body = mergeColored([
    [bar([0, 1.06, 0.34], [0, 1.32, -0.16], 0.36, 0.24), suit],                                                 // overkrop i tuck
    [new THREE.SphereGeometry(0.15, 10, 8).translate(0, 1.38, -0.3), lid],                                      // hjelm
    [new THREE.BoxGeometry(0.2, 0.07, 0.06).rotateX(-0.3).translate(0, 1.39, -0.44), '#101214'],                // visir
    ...[-1, 1].flatMap((sx) => [
      [bar([sx * 0.18, 1.3, -0.14], [sx * 0.23, 1.1, -0.3], 0.1, 0.1), suit],                                  // overarm
      [bar([sx * 0.23, 1.1, -0.3], [sx * 0.24, 1.03, -0.46], 0.09, 0.09), suit],                               // underarm
      [bar([sx * 0.14, 1.04, 0.32], [sx * 0.21, 0.86, -0.02], 0.13, 0.13), suit],                              // laar
      [bar([sx * 0.21, 0.86, -0.02], [sx * 0.18, 0.52, 0.22], 0.11, 0.11), suit],                              // skinneben
      [B(0.09, 0.08, 0.2, sx * 0.18, 0.5, 0.26), blk],                                                         // stoevle
      [B(0.07, 0.04, 0.1, sx * 0.17, 1.12, 0.06), red],                                                        // stribe paa dragten
    ]),
  ]);
  // handskerne sidder paa styret og drejer med det
  const hands = mergeColored([-1, 1].map((sx) => [B(0.09, 0.07, 0.1, sx * 0.24, 1.03, -0.47), blk]));
  return { body, detail, front, hands };
}

/** El-fatbike med rytter. Forenden peger mod -z. body = jakken (farves pr. cykel). */
export function bikeGeometries(withRider = true, withWheels = true) {
  const parts = [
    [new THREE.BoxGeometry(0.09, 0.1, 0.95).rotateX(0.12).translate(0, 0.78, -0.02), '#2b2d30'],     // overroer
    [new THREE.BoxGeometry(0.14, 0.26, 0.52).rotateX(-0.5).translate(0, 0.56, -0.08), '#111214'],    // batteri
    [new THREE.BoxGeometry(0.07, 0.75, 0.07).rotateX(-0.32).translate(0, 0.72, -0.5), '#2b2d30'],    // forgaffel
    [new THREE.BoxGeometry(0.62, 0.05, 0.05).translate(0, 1.1, -0.4), '#111214'],                    // styr
    [new THREE.BoxGeometry(0.22, 0.07, 0.36).translate(0, 0.98, 0.34), '#151515'],                   // saddel
    [new THREE.BoxGeometry(0.07, 0.45, 0.07).translate(0, 0.78, 0.36), '#2b2d30'],
    [new THREE.BoxGeometry(0.2, 0.05, 0.42).translate(0, 0.8, 0.62), '#2b2d30'],                      // bagagebaerer
    [new THREE.BoxGeometry(0.12, 0.1, 0.06).translate(0, 0.98, -0.5), '#fff8d8'],                     // lygte
  ];
  if (withWheels) {
    parts.push([fatWheel().translate(0, 0.37, -0.62), '#101010'], [fatWheel().translate(0, 0.37, 0.62), '#101010']);
    parts.push([new THREE.CylinderGeometry(0.2, 0.2, 0.18, 10).rotateZ(Math.PI / 2).translate(0, 0.37, -0.62), '#8d9299']);
    parts.push([new THREE.CylinderGeometry(0.2, 0.2, 0.18, 10).rotateZ(Math.PI / 2).translate(0, 0.37, 0.62), '#8d9299']);
  }
  const bodyParts = [];
  if (withRider) {
    parts.push([new THREE.BoxGeometry(0.3, 0.52, 0.3).rotateX(0.5).translate(0, 0.9, 0.16), '#27324a']);   // ben
    parts.push([new THREE.SphereGeometry(0.13, 10, 8).translate(0, 1.84, 0.05), '#e2b48c']);              // hoved
    parts.push([new THREE.SphereGeometry(0.15, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 1.86, 0.05), '#1b1b1d']); // hjelm
    bodyParts.push([new THREE.BoxGeometry(0.42, 0.62, 0.26).rotateX(-0.28).translate(0, 1.42, 0.2), '#ffffff']);
    bodyParts.push([new THREE.BoxGeometry(0.56, 0.09, 0.5).rotateX(0.55).translate(0, 1.36, -0.16), '#ffffff']);
  } else bodyParts.push([new THREE.BoxGeometry(0.01, 0.01, 0.01).translate(0, 0.5, 0), '#ffffff']);
  return { body: mergeColored(bodyParts), detail: mergeColored(parts) };
}

function taper(geo, sx, sz) {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) { p.setX(i, p.getX(i) * sx); p.setZ(i, p.getZ(i) * sz); }
  geo.computeVertexNormals();
  return geo;
}
/** Kasse hvor oversiden falder mod forenden (kileform). */
function wedge(w, h, l, noseH) {
  const g = new THREE.BoxGeometry(w, h, l, 1, 1, 4);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    if (p.getY(i) <= 0) continue;
    const t = Math.max(0, -p.getZ(i) / (l / 2));           // 0 midt paa, 1 helt fremme
    p.setY(i, h / 2 - (h - noseH) * t * t);
    if (t > 0.5) p.setX(i, p.getX(i) * (1 - (t - 0.5) * 0.16));
  }
  g.computeVertexNormals();
  return g;
}
const cyl = (r, len) => new THREE.CylinderGeometry(r, r, len, 10).rotateX(Math.PI / 2);

/** Spillerens sportsvogne uden hjul. Forenden peger mod -z. */
export function sportsGeometries(type) {
  if (type === 'lambo') {
    const body = mergeColored([
      [wedge(2.0, 0.46, 4.9, 0.2).translate(0, 0.43, 0), '#ffffff'],
      [new THREE.BoxGeometry(1.86, 0.16, 1.55).translate(0, 0.72, 1.45), '#ffffff'],
      [new THREE.BoxGeometry(1.26, 0.06, 0.95).translate(0, 1.1, 0.05), '#ffffff'],
      [new THREE.BoxGeometry(1.96, 0.05, 0.36).translate(0, 1.13, 2.28), '#ffffff'],
      [new THREE.BoxGeometry(0.3, 0.14, 0.7).translate(-0.86, 0.6, 0.75), '#ffffff'],
      [new THREE.BoxGeometry(0.3, 0.14, 0.7).translate(0.86, 0.6, 0.75), '#ffffff'],
    ]);
    const detail = mergeColored([
      [taper(new THREE.BoxGeometry(1.62, 0.44, 2.5), 0.8, 0.42).translate(0, 0.86, -0.02), '#141b22'],
      [new THREE.BoxGeometry(2.04, 0.05, 0.34).translate(0, 0.2, -2.38), '#101012'],
      [new THREE.BoxGeometry(1.9, 0.26, 0.1).translate(0, 0.36, 2.44), '#101012'],
      [new THREE.BoxGeometry(0.06, 0.36, 0.22).translate(-0.62, 0.95, 2.22), '#101012'],
      [new THREE.BoxGeometry(0.06, 0.36, 0.22).translate(0.62, 0.95, 2.22), '#101012'],
      [new THREE.BoxGeometry(1.5, 0.05, 1.2).translate(0, 0.81, 1.45), '#15171a'],
      [new THREE.BoxGeometry(0.5, 0.06, 0.05).rotateY(0.25).translate(-0.68, 0.42, -2.3), '#fff8d8'],
      [new THREE.BoxGeometry(0.5, 0.06, 0.05).rotateY(-0.25).translate(0.68, 0.42, -2.3), '#fff8d8'],
      [cyl(0.09, 0.14).translate(-0.17, 0.6, 2.46), '#6c7076'],
      [cyl(0.09, 0.14).translate(0.17, 0.6, 2.46), '#6c7076'],
      [new THREE.BoxGeometry(2.02, 0.08, 2.2).translate(0, 0.22, 0.1), '#101012'],
    ]);
    const lights = mergeColored([
      [new THREE.BoxGeometry(0.52, 0.06, 0.05).translate(-0.66, 0.62, 2.46), '#ffffff'],
      [new THREE.BoxGeometry(0.52, 0.06, 0.05).translate(0.66, 0.62, 2.46), '#ffffff'],
    ]);
    return { body, detail, lights };
  }
  if (type === 'gt3') {
    // 911 GT3 RS: rund front med runde lygter, brede bagskaerme, faldende bagende og stor svanehalsvinge
    const B = (w, h, l, x, y, z) => new THREE.BoxGeometry(w, h, l).translate(x, y, z);
    const body = mergeColored([
      [wedge(1.86, 0.56, 4.56, 0.4).translate(0, 0.56, 0), '#ffffff'],
      [B(0.2, 0.34, 1.5, -0.9, 0.6, 1.25), '#ffffff'], [B(0.2, 0.34, 1.5, 0.9, 0.6, 1.25), '#ffffff'],           // brede bagskaerme
      [B(0.16, 0.26, 1.1, -0.88, 0.56, -1.35), '#ffffff'], [B(0.16, 0.26, 1.1, 0.88, 0.56, -1.35), '#ffffff'],     // forskaerme
      [B(1.26, 0.05, 1.0, 0, 1.29, 0.0), '#ffffff'],                                                              // tag
      [new THREE.BoxGeometry(1.5, 0.08, 1.35).rotateX(-0.33).translate(0, 1.04, 1.35), '#ffffff'],                // motorklap, falder mod bagenden
      [B(0.05, 0.24, 0.52, -0.95, 1.36, 2.1), '#ffffff'], [B(0.05, 0.24, 0.52, 0.95, 1.36, 2.1), '#ffffff'],       // vingens endeplader
    ]);
    const detail = mergeColored([
      [taper(new THREE.BoxGeometry(1.58, 0.46, 2.1), 0.84, 0.56).translate(0, 1.06, 0.1), '#141b22'],
      [B(1.92, 0.05, 0.34, 0, 0.2, -2.24), '#101012'],                                                            // splitter
      [B(1.5, 0.16, 0.06, 0, 0.4, -2.29), '#0b0b0c'],                                                             // luftindtag
      [B(0.34, 0.03, 0.5, -0.36, 0.71, -1.5), '#0b0b0c'], [B(0.34, 0.03, 0.5, 0.36, 0.71, -1.5), '#0b0b0c'],       // luftudtag i forklappen
      [cyl(0.15, 0.06).translate(-0.66, 0.66, -2.14), '#fff8d8'], [cyl(0.15, 0.06).translate(0.66, 0.66, -2.14), '#fff8d8'],
      [B(1.9, 0.07, 0.48, 0, 1.46, 2.1), '#0e0f11'],                                                              // vinge
      [B(0.05, 0.5, 0.1, -0.42, 1.2, 1.98), '#0e0f11'], [B(0.05, 0.5, 0.1, 0.42, 1.2, 1.98), '#0e0f11'],           // svanehalse
      [B(1.8, 0.24, 0.1, 0, 0.36, 2.28), '#101012'],                                                              // diffuser
      [cyl(0.075, 0.16).translate(-0.1, 0.36, 2.32), '#8a8e94'], [cyl(0.075, 0.16).translate(0.1, 0.36, 2.32), '#8a8e94'],
      [B(0.05, 0.2, 0.5, -0.96, 0.62, 0.55), '#0b0b0c'], [B(0.05, 0.2, 0.5, 0.96, 0.62, 0.55), '#0b0b0c'],         // sideindtag foran baghjulene
      [B(1.9, 0.08, 2.2, 0, 0.22, 0.1), '#101012'],
    ]);
    const lights = mergeColored([[B(1.72, 0.06, 0.05, 0, 0.8, 2.29), '#ffffff']]);
    return { body, detail, lights };
  }
  if (type === 'roadster') {
    // lav, glat el-sportsvogn: lang kileformet krop, glaskuppel, ingen koelergrill og intet udstoedningsroer
    const body = mergeColored([
      [wedge(1.96, 0.5, 4.7, 0.24).translate(0, 0.46, 0), '#ffffff'],
      [new THREE.BoxGeometry(1.84, 0.12, 1.25).translate(0, 0.75, 1.62), '#ffffff'],
      [new THREE.BoxGeometry(1.5, 0.04, 0.22).translate(0, 0.83, 2.2), '#ffffff'],
      [new THREE.BoxGeometry(0.2, 0.05, 0.9).translate(-0.6, 1.15, 0.3), '#ffffff'],
      [new THREE.BoxGeometry(0.2, 0.05, 0.9).translate(0.6, 1.15, 0.3), '#ffffff'],
    ]);
    const detail = mergeColored([
      [taper(new THREE.BoxGeometry(1.62, 0.44, 2.5), 0.78, 0.5).translate(0, 0.92, 0.22), '#141b22'],
      [new THREE.BoxGeometry(1.0, 0.04, 0.9).translate(0, 1.15, 0.3), '#0d1116'],
      [new THREE.BoxGeometry(1.7, 0.08, 0.06).translate(0, 0.26, -2.34), '#101012'],
      [new THREE.BoxGeometry(1.9, 0.2, 0.08).translate(0, 0.3, 2.34), '#101012'],
      [new THREE.BoxGeometry(0.46, 0.05, 0.05).rotateY(0.3).translate(-0.7, 0.5, -2.2), '#eaf6ff'],
      [new THREE.BoxGeometry(0.46, 0.05, 0.05).rotateY(-0.3).translate(0.7, 0.5, -2.2), '#eaf6ff'],
      [new THREE.BoxGeometry(1.98, 0.08, 2.3).translate(0, 0.22, 0.1), '#101012'],
    ]);
    const lights = mergeColored([[new THREE.BoxGeometry(1.8, 0.05, 0.05).translate(0, 0.66, 2.36), '#ffffff']]);
    return { body, detail, lights };
  }
  if (type === 'c63') {
    // C63 S sedan: lang motorhjelm med power domes, Panamericana-grill med lodrette sølvribber og stjerne, fire firkantede udstødningsrør
    const B = (w, h, l, x, y, z) => new THREE.BoxGeometry(w, h, l).translate(x, y, z);
    const body = mergeColored([
      [wedge(1.86, 0.62, 4.75, 0.48).translate(0, 0.6, 0), '#ffffff'],
      [B(0.2, 0.3, 1.3, -0.9, 0.62, -1.4), '#ffffff'], [B(0.2, 0.3, 1.3, 0.9, 0.62, -1.4), '#ffffff'],           // brede forskaerme
      [B(0.18, 0.3, 1.2, -0.9, 0.64, 1.35), '#ffffff'], [B(0.18, 0.3, 1.2, 0.9, 0.64, 1.35), '#ffffff'],         // bagskaerme
      [B(0.26, 0.05, 1.2, -0.3, 0.93, -1.5), '#ffffff'], [B(0.26, 0.05, 1.2, 0.3, 0.93, -1.5), '#ffffff'],       // power domes
      [new THREE.BoxGeometry(1.5, 0.06, 0.95).rotateX(0.06).translate(0, 0.93, 1.85), '#ffffff'],               // bagagerum
      [B(1.4, 0.03, 0.12, 0, 0.98, 2.28), '#ffffff'],                                                            // lille spoilerkant
    ]);
    const detail = mergeColored([
      [taper(new THREE.BoxGeometry(1.64, 0.52, 2.55), 0.86, 0.6).translate(0, 1.16, 0.3), '#1b242e'],
      [B(1.42, 0.06, 1.55, 0, 1.43, 0.32), '#0e0f11'],
      [B(0.72, 0.34, 0.06, 0, 0.6, -2.38), '#0b0b0c'],                                                           // grill
      ...[-0.27, -0.18, -0.09, 0, 0.09, 0.18, 0.27].map((x) => [B(0.025, 0.3, 0.04, x, 0.6, -2.4), '#c4c8ce']),    // Panamericana-ribber
      [cyl(0.075, 0.03).translate(0, 0.64, -2.43), '#d9dde2'],                                                    // stjernen
      [B(1.84, 0.16, 0.1, 0, 0.32, -2.37), '#141416'], [B(1.7, 0.04, 0.3, 0, 0.22, -2.35), '#101012'],            // kofanger og splitter
      [B(0.3, 0.18, 0.06, -0.62, 0.38, -2.39), '#0b0b0c'], [B(0.3, 0.18, 0.06, 0.62, 0.38, -2.39), '#0b0b0c'],    // luftindtag
      [new THREE.BoxGeometry(0.46, 0.09, 0.06).rotateZ(0.12).translate(-0.64, 0.74, -2.35), '#fff8d8'],
      [new THREE.BoxGeometry(0.46, 0.09, 0.06).rotateZ(-0.12).translate(0.64, 0.74, -2.35), '#fff8d8'],
      [B(1.84, 0.24, 0.1, 0, 0.38, 2.38), '#141416'],                                                             // diffuser
      [B(0.16, 0.08, 0.14, -0.66, 0.3, 2.42), '#7a7e84'], [B(0.16, 0.08, 0.14, -0.46, 0.3, 2.42), '#7a7e84'],      // fire firkantede rør
      [B(0.16, 0.08, 0.14, 0.66, 0.3, 2.42), '#7a7e84'], [B(0.16, 0.08, 0.14, 0.46, 0.3, 2.42), '#7a7e84'],
      [B(0.05, 0.04, 0.8, -0.93, 0.5, 0), '#c4c8ce'], [B(0.05, 0.04, 0.8, 0.93, 0.5, 0), '#c4c8ce'],             // sølvliste paa siden
    ]);
    const lights = mergeColored([
      [B(0.48, 0.12, 0.06, -0.64, 0.8, 2.36), '#ffffff'],
      [B(0.48, 0.12, 0.06, 0.64, 0.8, 2.36), '#ffffff'],
    ]);
    return { body, detail, lights };
  }
  if (type === 'one') {
    // AMG ONE: lav hyperbil med smal cockpitkuppel, luftindtag på taget, hajfinne, gællelameller over forhjulene og en stor dobbelt bagvinge
    const B = (w, h, l, x, y, z) => new THREE.BoxGeometry(w, h, l).translate(x, y, z);
    const body = mergeColored([
      [wedge(2.0, 0.44, 4.76, 0.18).translate(0, 0.42, 0), '#ffffff'],
      [B(0.3, 0.16, 1.2, -0.84, 0.5, -1.5), '#ffffff'], [B(0.3, 0.16, 1.2, 0.84, 0.5, -1.5), '#ffffff'],         // forskaerme
      [B(0.3, 0.3, 1.5, -0.85, 0.7, 1.35), '#ffffff'], [B(0.3, 0.3, 1.5, 0.85, 0.7, 1.35), '#ffffff'],              // bagskaerme
      [new THREE.BoxGeometry(1.1, 0.1, 1.7).rotateX(-0.12).translate(0, 0.86, 1.4), '#ffffff'],                    // motorklap
      [B(0.32, 0.22, 0.85, 0, 1.24, 0.42), '#ffffff'],                                                               // luftindtag paa taget
      [new THREE.BoxGeometry(0.04, 0.32, 1.6).rotateX(-0.12).translate(0, 1.05, 1.45), '#ffffff'],                  // hajfinne
    ]);
    const detail = mergeColored([
      [taper(new THREE.BoxGeometry(1.36, 0.44, 2.3), 0.78, 0.5).translate(0, 0.86, -0.1), '#141b22'],
      [B(0.24, 0.14, 0.04, 0, 1.24, 0.0), '#050506'],                                                               // aabningen i taget
      [B(2.04, 0.04, 0.42, 0, 0.18, -2.3), '#0d0e10'],                                                              // splitter
      [B(1.1, 0.14, 0.05, 0, 0.36, -2.36), '#0b0b0c'],                                                              // frontindtag
      ...[-1, 1].flatMap((sx) => [0, 1, 2, 3].map((i) => [B(0.26, 0.02, 0.06, sx * 0.84, 0.59, -1.8 + i * 0.16), '#0b0b0c'])),  // lameller over forhjulene
      [new THREE.BoxGeometry(0.42, 0.04, 0.05).rotateY(0.3).translate(-0.7, 0.5, -2.24), '#eaf6ff'],
      [new THREE.BoxGeometry(0.42, 0.04, 0.05).rotateY(-0.3).translate(0.7, 0.5, -2.24), '#eaf6ff'],
      [B(1.96, 0.05, 0.46, 0, 1.3, 2.2), '#0e0f11'], [B(1.9, 0.04, 0.26, 0, 1.4, 2.36), '#0e0f11'],                 // dobbelt bagvinge
      [B(0.05, 0.42, 0.6, -0.98, 1.16, 2.2), '#0e0f11'], [B(0.05, 0.42, 0.6, 0.98, 1.16, 2.2), '#0e0f11'],           // endeplader
      [B(0.06, 0.4, 0.1, -0.4, 1.06, 2.08), '#0e0f11'], [B(0.06, 0.4, 0.1, 0.4, 1.06, 2.08), '#0e0f11'],
      [B(1.9, 0.28, 0.12, 0, 0.32, 2.4), '#101012'],                                                                // diffuser
      ...[-0.6, -0.3, 0, 0.3, 0.6].map((x) => [B(0.03, 0.26, 0.4, x, 0.3, 2.28), '#0b0b0c']),                       // diffuserfinner
      [cyl(0.09, 0.14).translate(0, 0.62, 2.46), '#8a8e94'],                                                        // eet centralt udstoedningsroer
      [B(0.06, 0.24, 0.9, -1.0, 0.5, 0.25), '#0b0b0c'], [B(0.06, 0.24, 0.9, 1.0, 0.5, 0.25), '#0b0b0c'],             // sideindtag
      [B(2.02, 0.08, 2.3, 0, 0.2, 0.1), '#101012'],
    ]);
    const lights = mergeColored([[B(1.6, 0.04, 0.05, 0, 0.74, 2.44), '#ffffff']]);
    return { body, detail, lights };
  }
  // BMW M4
  const body = mergeColored([
    [wedge(1.89, 0.62, 4.8, 0.5).translate(0, 0.6, 0), '#ffffff'],
    [new THREE.BoxGeometry(1.5, 0.05, 0.2).translate(0, 0.935, 2.28), '#ffffff'],
  ]);
  const detail = mergeColored([
    [taper(new THREE.BoxGeometry(1.66, 0.5, 2.5), 0.88, 0.66).translate(0, 1.15, 0.4), '#1b242e'],
    [new THREE.BoxGeometry(1.44, 0.06, 1.62).translate(0, 1.42, 0.4), '#0e0f11'],
    [new THREE.BoxGeometry(0.34, 0.44, 0.06).translate(-0.2, 0.56, -2.4), '#0b0b0c'],
    [new THREE.BoxGeometry(0.34, 0.44, 0.06).translate(0.2, 0.56, -2.4), '#0b0b0c'],
    [new THREE.BoxGeometry(1.86, 0.14, 0.1).translate(0, 0.34, -2.39), '#141416'],
    [new THREE.BoxGeometry(1.86, 0.22, 0.1).translate(0, 0.38, 2.4), '#141416'],
    [new THREE.BoxGeometry(0.4, 0.1, 0.06).translate(-0.66, 0.72, -2.37), '#fff8d8'],
    [new THREE.BoxGeometry(0.4, 0.1, 0.06).translate(0.66, 0.72, -2.37), '#fff8d8'],
    [cyl(0.06, 0.14).translate(-0.62, 0.3, 2.44), '#7a7e84'], [cyl(0.06, 0.14).translate(-0.46, 0.3, 2.44), '#7a7e84'],
    [cyl(0.06, 0.14).translate(0.62, 0.3, 2.44), '#7a7e84'], [cyl(0.06, 0.14).translate(0.46, 0.3, 2.44), '#7a7e84'],
  ]);
  const lights = mergeColored([
    [new THREE.BoxGeometry(0.5, 0.12, 0.06).translate(-0.64, 0.78, 2.41), '#ffffff'],
    [new THREE.BoxGeometry(0.5, 0.12, 0.06).translate(0.64, 0.78, 2.41), '#ffffff'],
  ]);
  return { body, detail, lights };
}

/** El-loebehjul med staaende foerer. Forenden peger mod -z. body = jakken. */
export function scooterGeometries() {
  const parts = [
    [new THREE.BoxGeometry(0.22, 0.07, 1.0).translate(0, 0.2, 0.02), '#1a1b1e'],                       // braet
    [new THREE.BoxGeometry(0.2, 0.02, 0.6).translate(0, 0.245, 0.1), '#2e3136'],
    [new THREE.BoxGeometry(0.07, 1.05, 0.07).rotateX(-0.16).translate(0, 0.72, -0.55), '#c81e1e'],     // styrstamme
    [new THREE.BoxGeometry(0.62, 0.05, 0.05).translate(0, 1.24, -0.47), '#111214'],                     // styr
    [new THREE.BoxGeometry(0.1, 0.07, 0.03).translate(0, 1.3, -0.46), '#0a0a0a'],
    [new THREE.BoxGeometry(0.1, 0.08, 0.05).translate(0, 0.95, -0.6), '#fff8d8'],                       // lygte
    [new THREE.BoxGeometry(0.2, 0.05, 0.3).translate(0, 0.3, 0.6), '#1a1b1e'],                          // bagskaerm
    [new THREE.BoxGeometry(0.16, 0.8, 0.2).rotateX(0.08).translate(0, 0.66, 0.1), '#27324a'],           // ben
    [new THREE.SphereGeometry(0.13, 10, 8).translate(0, 1.74, -0.02), '#e2b48c'],
    [new THREE.SphereGeometry(0.15, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 1.76, -0.02), '#1b1b1d'],
  ];
  const body = mergeColored([
    [new THREE.BoxGeometry(0.42, 0.6, 0.26).rotateX(-0.2).translate(0, 1.35, 0.02), '#ffffff'],
    [new THREE.BoxGeometry(0.56, 0.09, 0.5).rotateX(0.35).translate(0, 1.34, -0.27), '#ffffff'],
  ]);
  return { body, detail: mergeColored(parts) };
}

/** Lille graa bybil uden hjul (Fiat Panda). */
export function pandaGeometries() {
  const body = mergeColored([
    [wedge(1.6, 0.66, 3.6, 0.56).translate(0, 0.62, 0), '#ffffff'],
    [new THREE.BoxGeometry(1.38, 0.05, 1.95).translate(0, 1.53, 0.3), '#ffffff'],
    [new THREE.BoxGeometry(0.07, 0.56, 0.07).translate(-0.7, 1.23, 1.38), '#ffffff'],
    [new THREE.BoxGeometry(0.07, 0.56, 0.07).translate(0.7, 1.23, 1.38), '#ffffff'],
  ]);
  const detail = mergeColored([
    [taper(new THREE.BoxGeometry(1.52, 0.56, 2.4), 0.93, 0.88).translate(0, 1.23, 0.3), '#1d2630'],
    [new THREE.BoxGeometry(1.62, 0.2, 0.1).translate(0, 0.38, -1.79), '#2a2c2f'],
    [new THREE.BoxGeometry(1.62, 0.2, 0.1).translate(0, 0.38, 1.79), '#2a2c2f'],
    [new THREE.BoxGeometry(0.3, 0.2, 0.06).translate(-0.56, 0.72, -1.79), '#fff8d8'],
    [new THREE.BoxGeometry(0.3, 0.2, 0.06).translate(0.56, 0.72, -1.79), '#fff8d8'],
    [new THREE.BoxGeometry(0.6, 0.1, 0.05).translate(0, 0.62, -1.8), '#1a1b1d'],
    [cyl(0.035, 0.12).translate(-0.5, 0.26, 1.82), '#6c7076'],
  ]);
  const lights = mergeColored([
    [new THREE.BoxGeometry(0.14, 0.4, 0.06).translate(-0.72, 1.05, 1.79), '#ffffff'],
    [new THREE.BoxGeometry(0.14, 0.4, 0.06).translate(0.72, 1.05, 1.79), '#ffffff'],
  ]);
  return { body, detail, lights };
}
