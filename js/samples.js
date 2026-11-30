/**
 * Motorlyd fra rigtige optagelser. Optagelsen er paa forhaand delt op i hele motorcyklusser (to
 * krumtapomdrejninger) med kendt omdrejningstal. Under koersel hentes de cyklusser, der passer til det
 * aktuelle omdrejningstal, og de saettes sammen overlappende og i takt (PSOLA), saa klangen er den rigtige bils.
 */
export class GrainEngine {
  constructor(ctx, out) {
    this.ctx = ctx; this.ready = false; this.next = 0; this.F = 60; this.level = 0;
    this.out = ctx.createGain(); this.out.gain.value = 0;
    this.shelf = ctx.createBiquadFilter(); this.shelf.type = 'highshelf'; this.shelf.frequency.value = 1400; this.shelf.gain.value = -8;
    this.out.connect(this.shelf); this.shelf.connect(out);
    const N = 64; this.win = new Float32Array(N);
    for (let i = 0; i < N; i++) this.win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1));
  }

  async load(metaUrl) {
    const meta = await (await fetch(metaUrl)).json();
    const buf = await this.ctx.decodeAudioData(await (await fetch(meta.url)).arrayBuffer());
    // mono-kopi, saa hvert korn kun er én kilde
    const sr = buf.sampleRate, x = new Float32Array(buf.length);
    for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c); for (let i = 0; i < x.length; i++) x[i] += d[i] / buf.numberOfChannels; }
    this.cyc = [];
    let e = 0, n = 0;
    for (const set of meta.marks) for (let i = 0; i + 3 < set.length; i++) {
      const len = set[i + 1] - set[i];
      this.cyc.push({ s: set[i] / sr, len: len / sr, f: (meta.cyl * sr) / len, room: (set[set.length - 1] - set[i]) / sr });
      for (let k = set[i]; k < set[i + 1]; k += 4) { e += x[k] * x[k]; n++; }
    }
    this.cyc.sort((a, b) => a.f - b.f);
    this.norm = 0.12 / (Math.sqrt(e / n) + 1e-6);
    this.buf = this.ctx.createBuffer(1, x.length, sr); this.buf.copyToChannel(x, 0);
    this.meta = meta; this.cyl = meta.cyl; this.ready = true;
  }

  /** F = oensket taendingsfrekvens (Hz), level = styrke 0..1, thr = gas 0..1. Kaldes hvert billede. */
  update(F, level, thr) {
    if (!this.ready) return;
    const ctx = this.ctx, now = ctx.currentTime;
    this.out.gain.setTargetAtTime(level * this.norm, now, 0.05);
    this.shelf.gain.setTargetAtTime(-9 + thr * 12, now, 0.06);
    if (level <= 0.001) { this.next = 0; return; }
    if (this.next < now) this.next = now + 0.02;
    const C = this.cyc;
    while (this.next < now + 0.14) {
      // naermeste cyklus i omdrejninger, med lidt tilfaeldighed saa lyden ikke bliver maskinel
      let lo = 0, hi = C.length - 1;
      while (lo < hi) { const m = (lo + hi) >> 1; if (C[m].f < F) lo = m + 1; else hi = m; }
      const c = C[Math.max(0, Math.min(C.length - 1, lo + ((Math.random() * 5) | 0) - 2))];
      const rate = Math.max(0.4, Math.min(3, F / c.f));
      const cycOut = this.cyl / F, k = Math.max(1, Math.ceil(0.03 / cycOut));
      const hop = k * cycOut, durOut = 2 * hop, durSrc = Math.min(durOut * rate, c.room);
      const src = ctx.createBufferSource(), g = ctx.createGain();
      src.buffer = this.buf; src.playbackRate.value = rate;
      g.gain.value = 0; g.gain.setValueCurveAtTime(this.win, this.next, durSrc / rate);
      src.connect(g); g.connect(this.out);
      src.start(this.next, c.s, durSrc); src.stop(this.next + durSrc / rate + 0.01);
      this.next += hop;
    }
  }
}

/**
 * Motorlyd af optagelser paa faste omdrejninger (én loekke pr. 1.000 o/min).
 * Alle loekker koerer hele tiden; de to naermeste blandes og tones efter omdrejningerne.
 */
export class LoopEngine {
  constructor(ctx, dest, id, n) {
    this.ctx = ctx; this.n = n; this.ready = false; this.nodes = [];
    this.lp = ctx.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 2000; this.lp.Q.value = 0.6;
    this.out = ctx.createGain(); this.out.gain.value = 0;
    // hakkende tomgang: lydstyrken pulserer én gang pr. arbejdscyklus (to omdrejninger), som en V8 med skarp knastaksel
    this.mod = ctx.createGain(); this.mod.gain.value = 1;
    this.lfo = ctx.createOscillator(); this.lfo.type = 'triangle'; this.lfo.frequency.value = 7;
    this.lfoG = ctx.createGain(); this.lfoG.gain.value = 0;
    this.lfo.connect(this.lfoG); this.lfoG.connect(this.mod.gain); this.lfo.start();
    this.lp.connect(this.mod); this.mod.connect(this.out); this.out.connect(dest);
    this.load(id).catch((e) => { this.failed = true; console.warn('motorlyd', id, e); });
  }
  async load(id) {
    const bufs = await Promise.all(Array.from({ length: this.n }, async (_, i) => {
      const r = await fetch('sounds/packs/stuntrally/' + id + '-' + (i + 1) + '.wav');
      if (!r.ok) throw new Error(r.status + ' ' + r.url);
      return this.ctx.decodeAudioData(await r.arrayBuffer());
    }));
    this.nodes = bufs.map((b) => {
      const s = this.ctx.createBufferSource(), g = this.ctx.createGain();
      s.buffer = b; s.loop = true; g.gain.value = 0; s.connect(g); g.connect(this.lp); s.start(0, Math.random() * b.duration);
      return { s, g };
    });
    this.ready = true;
  }
  /** rpm: motorens omdrejninger, level: lydstyrke, thr: speeder 0-1, rn: 0 ved tomgang til 1 ved roed */
  update(rpm, level, thr, rn, lope = 0, lopeHz = 0, fade = 2.2) {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    // pulsen er tydeligst i tomgang og uden gas og forsvinder op ad omdrejningerne (fade styrer hvor hurtigt)
    this.lfo.frequency.setTargetAtTime(lopeHz || Math.max(4, rpm / 120), t, 0.05);
    this.lfoG.gain.setTargetAtTime(lope * Math.max(0, 1 - rn * fade) * (1 - thr * 0.6), t, 0.08);
    this.out.gain.setTargetAtTime(level, t, 0.05);
    if (level <= 0 && this.silent) return;
    this.silent = level <= 0;
    const x = Math.max(1, Math.min(this.n, rpm / 1000)), i = Math.min(this.n - 1, Math.floor(x)), f = x - i;
    for (let k = 0; k < this.n; k++) {
      const nd = this.nodes[k];
      const w = k + 1 === i ? Math.cos(f * Math.PI / 2) : k + 1 === i + 1 ? Math.sin(f * Math.PI / 2) : 0;
      nd.g.gain.setTargetAtTime(w, t, 0.03);
      nd.s.playbackRate.setTargetAtTime(Math.max(0.4, Math.min(2, rpm / ((k + 1) * 1000))), t, 0.03);
    }
    // uden gas: daempet og rund. Paa gas: aaben og skarp
    this.lp.frequency.setTargetAtTime(1100 + rn * 2600 + thr * 11000, t, 0.06);
  }
}
