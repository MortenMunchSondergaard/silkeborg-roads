import * as THREE from 'three';

/** Daekroeg: en pulje af bloede, voksende skyer der driver op og fortoner sig. */
export class Smoke {
  constructor(scene, count = 220) {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 64;
    const x = cv.getContext('2d'), g = x.createRadialGradient(32, 32, 2, 32, 32, 31);
    g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(0.5, 'rgba(240,240,240,0.5)'); g.addColorStop(1, 'rgba(230,230,230,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.parts = [];
    for (let i = 0; i < count; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0 }));
      s.visible = false; s.renderOrder = 26;
      scene.add(s);
      this.parts.push({ s, life: 0, max: 1, vx: 0, vy: 0, vz: 0, size: 1 });
    }
    this.next = 0;
  }
  emit(x, y, z, vx, vy, vz) {
    const p = this.parts[this.next];
    this.next = (this.next + 1) % this.parts.length;
    p.life = p.max = 1.8 + Math.random() * 1.4;
    p.vx = vx; p.vy = vy; p.vz = vz; p.size = 0.5 + Math.random() * 0.4;
    p.s.position.set(x, y, z); p.s.visible = true;
    p.s.material.rotation = Math.random() * 6.28;
  }
  update(dt) {
    for (const p of this.parts) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) { p.s.visible = false; continue; }
      const t = 1 - p.life / p.max;
      p.vx *= 1 - dt * 1.2; p.vz *= 1 - dt * 1.2;
      p.s.position.x += p.vx * dt; p.s.position.y += p.vy * dt; p.s.position.z += p.vz * dt;
      const sc = p.size + t * 4.2;
      p.s.scale.set(sc, sc, 1);
      p.s.material.opacity = 0.55 * (1 - t) * Math.min(1, t * 8);
    }
  }
}
