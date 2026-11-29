import * as THREE from 'three';
import { mulberry, pathAt } from './geo.js';
import { buildGraph } from './graph.js';
import { buildWorld } from './world.js';
import { Terrain } from './terrain.js';
import { buildLabels } from './labels.js';
import { Player, VEHICLES } from './player.js';
import { Traffic } from './traffic.js';
import { Hud, EngineSound } from './hud.js';
import { Smoke } from './smoke.js';
import { Peds } from './peds.js';
import { Rules } from './rules.js';
import { Weather, WEATHERS } from './weather.js';
import { Police, DIFFS } from './police.js';
import { Gps } from './gps.js';
import { BALANCE, FALL } from './player.js';

const status = document.getElementById('status');
const _o = {};

async function boot() {
  const map = await (await fetch('data/map.json')).json();
  status.textContent = 'Bygger byen …';
  await new Promise((r) => setTimeout(r, 30));

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  document.getElementById('view').appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const SKY = '#b7d3ee';
  scene.background = new THREE.Color(SKY);
  scene.fog = new THREE.Fog('#c9dcee', 250, 1500);
  const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.3, 2600);

  const hemi = new THREE.HemisphereLight('#e6f1ff', '#77806a', 1.5);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#fff1d6', 2.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = -130; sc.right = 130; sc.top = 130; sc.bottom = -130; sc.near = 20; sc.far = 520;
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05;
  scene.add(sun, sun.target);

  const g = buildGraph(map);
  const hbuf = await (await fetch('data/height.bin')).arrayBuffer();
  const terrain = new Terrain(hbuf, map.terrain, map);
  const world = buildWorld(map, g, scene, terrain);
  const labels = buildLabels(map, g, scene, world.H);
  const player = new Player(scene);
  player.H = world.H;
  const traffic = new Traffic(g, scene, 270, mulberry(7));
  const bikes = new Traffic(g, scene, 75, mulberry(11), 'bike');
  const hud = new Hud(map, g);
  const sound = new EngineSound();
  const smoke = new Smoke(scene);
  const wa = new THREE.Vector3(), wb = new THREE.Vector3();
  let smokeAcc = 0;
  player.onReset = (m) => hud.message(m);

  function nearestLane(x, z, minRank) {
    let best = null, bd = 1e9, bs = 0;
    for (const e of g.edges) {
      if (e.c < minRank) continue;
      for (const d of [0, 1]) for (const p of e.lanes[d]) {
        for (let i = 0; i < p.n; i++) {
          const dd = Math.hypot(p.pts[i * 2] - x, p.pts[i * 2 + 1] - z);
          if (dd < bd) { bd = dd; best = p; bs = p.cum[i]; }
        }
        // ogsaa midt paa lange lige stykker
        for (let s = 10; s < p.len; s += 10) { pathAt(p, s, _o); const dd = Math.hypot(_o.x - x, _o.z - z); if (dd < bd) { bd = dd; best = p; bs = s; } }
      }
    }
    return { p: best, s: bs };
  }
  function putOnRoad(x, z, minRank, keepHeading) {
    const { p, s } = nearestLane(x, z, minRank);
    pathAt(p, Math.min(Math.max(s, 2), p.len - 2), _o);
    let h = Math.atan2(_o.dx, -_o.dz);
    player.place(_o.x, _o.z, h);
    camH = h;
  }

  let camH = 0, camMode = 0, started = false, mapOpen = false, time = 0;
  putOnRoad(map.start[0], map.start[1], 2);
  traffic.H = bikes.H = world.H;
  traffic.init(player);
  bikes.init(player);
  for (let i = 0; i < 14; i++) terrain.update(player.cx, player.cz);
  const peds = new Peds(g, scene, world, 150, mulberry(23));

  // ---------------------------------------------------------------- trafiktaethed og vejr
  const DENS = [['Ingen', 0, 0, 0], ['Let', 70, 18, 40], ['Normal', 160, 45, 90], ['Tæt', 270, 75, 150]];
  let dens = 2, wIdx = 0, paused = false, menuRefresh = () => {};
  const weather = new Weather(scene, sun, hemi, terrain, world.flatMats);
  function setDensity(i, quiet) {
    dens = (i + DENS.length) % DENS.length;
    const d = DENS[dens];
    traffic.limit = d[1]; bikes.limit = d[2]; peds.limit = d[3];
    menuRefresh();
    if (!quiet) hud.message('Trafiktæthed: ' + d[0], 2);
  }
  function setWeather(i, quiet) {
    wIdx = (i + WEATHERS.length) % WEATHERS.length;
    const c = weather.set(WEATHERS[wIdx]);
    player.wet = c.grip; player.trac = c.trac || c.grip; player.icy = !!c.ice; world.snow.value = c.snow ? 1 : 0; traffic.speedMul = bikes.speedMul = c.speed;
    menuRefresh();
    if (!quiet) hud.message('Vejr: ' + c.name + (c.ice ? ' – vejen er dækket af sne og glat i svingene' : c.grip < 0.95 ? ' – pas på, vejen er glat' : ''), 2.5);
  }
  const police = new Police(scene, world, traffic, hud);
  police.sound = sound;
  function setPolice(on, quiet) {
    if (police.enabled !== on) police.toggle();
    menuRefresh();
    if (!quiet) hud.message(police.enabled ? 'Politiet er på gaden' : 'Politiet er slået fra', 2);
  }
  let diffIdx = 1;
  function setDiff(i, quiet) {
    diffIdx = (i + DIFFS.length) % DIFFS.length;
    police.diff = DIFFS[diffIdx];
    menuRefresh();
    if (!quiet) hud.message('Politi: ' + police.diff.name + ' – ' + ['de kommer sjældent', 'de kommer en gang imellem', 'de kommer tit'][diffIdx] + ' og kører højst ' + Math.round(police.diff.vmax * 3.6) + ' km/t', 3);
  }
  setDiff(1, true);
  // tandhjulet aabner og lukker indstillingsmenuen
  // tandhjulet og Escape aabner pausemenuen med alle indstillinger; spillet staar stille imens
  const gearBtn = document.getElementById('gearBtn'), pauseEl = document.getElementById('pause');
  function setMenu(open) {
    if (open && !started) return;
    paused = open; pauseEl.classList.toggle('hidden', !open); gearBtn.classList.toggle('open', open);
    if (open) { for (const k in keys) keys[k] = false; menuRefresh(); if (sound.ctx) sound.ctx.suspend(); }
    else if (sound.ctx) sound.ctx.resume();
  }
  gearBtn.addEventListener('click', () => { setMenu(!paused); gearBtn.blur(); });
  document.getElementById('btnResume').addEventListener('click', () => setMenu(false));
  pauseEl.addEventListener('pointerdown', (e) => { if (e.target === pauseEl) setMenu(false); });
  function setTC(on, quiet) {
    player.tc = on;
    menuRefresh();
    if (!quiet) hud.message(on ? 'Traction control slået til' : 'Traction control slået fra – baghjulene kan spinne, og bagenden kan skride ud', 3);
  }
  setTC(true, true);
  // gearkasse: automatisk eller manuelt (F/G eller knapper paa rattet), og om koblingen skal traedes ved gearskift
  const OKEY = 'silkeborg-drive-opts';
  let opts = {};
  try { opts = JSON.parse(localStorage.getItem(OKEY) || '{}') || {}; } catch (e) { opts = {}; }
  const saveOpts = () => { try { localStorage.setItem(OKEY, JSON.stringify(opts)); } catch (e) { /* ingen lagring */ } };
  function setGearbox(manual, quiet) {
    opts.manual = !!manual; saveOpts();
    player.setManual(opts.manual);
    menuRefresh();
    if (!quiet) hud.message(opts.manual ? (player.canManual ? 'Manuelt gear – G gearer op, F gearer ned' : 'Manuelt gear – ' + player.cfg.name + ' har dog kun ét gear') : 'Automatisk gear', 2.5);
  }
  function setClutchReq(on, quiet) {
    opts.clutch = !!on; saveOpts(); menuRefresh();
    if (!quiet) hud.message(on ? 'Koblingen skal trædes ned for at skifte gear' : 'Gearskift uden kobling', 2);
  }
  const shiftGear = (d) => {
    const msg = player.shift(d, opts.clutch && !!(wheelCfg && wheelCfg.clutch));
    if (msg) hud.message(msg, 1.6);
  };
  setGearbox(!!opts.manual, true);
  setPolice(true, true);
  setDensity(2, true); setWeather(0, true);
  {
    // billeder af vejret: himmel, vej og nedboer tegnet som smaa vignetter
    const WX = {
      sol: ['#8ec5f2', '#6fae58', '#3d4046', '<circle cx="92" cy="20" r="11" fill="#ffd84a"/><g stroke="#ffd84a" stroke-width="2.5" stroke-linecap="round"><path d="M92 3v4M92 33v4M75 20h4M105 20h4M80 8l3 3M101 29l3 3M104 8l-3 3M83 29l-3 3"/></g>', 'Tørt og godt greb'],
      overskyet: ['#a9b3bc', '#64935a', '#3a3d42', '<g fill="#e8ecef"><ellipse cx="40" cy="20" rx="22" ry="9"/><ellipse cx="56" cy="14" rx="16" ry="9"/><ellipse cx="86" cy="24" rx="20" ry="8"/></g>', 'Gråt, men tørt'],
      regn: ['#7d8892', '#4f7a4c', '#24272b', '<g fill="#5e6770"><ellipse cx="38" cy="14" rx="24" ry="9"/><ellipse cx="80" cy="16" rx="26" ry="10"/></g><g stroke="#cfe2f5" stroke-width="1.6" stroke-linecap="round"><path d="M22 28l-4 10M38 30l-4 10M54 28l-4 10M70 31l-4 10M86 28l-4 10M102 30l-4 10M30 44l-3 8M62 45l-3 8M94 44l-3 8"/></g>', 'Våd og glat vej'],
      taage: ['#c2c7cb', '#8fa08c', '#7a7e82', '<g fill="#e3e6e8" opacity=".85"><rect x="0" y="18" width="120" height="9" rx="4"/><rect x="14" y="34" width="106" height="9" rx="4"/><rect x="0" y="50" width="96" height="9" rx="4"/></g>', 'Meget dårlig sigt'],
      sne: ['#ccd4db', '#f2f5f8', '#dfe5ea', '<g fill="#fff"><circle cx="14" cy="12" r="2.4"/><circle cx="36" cy="24" r="2.4"/><circle cx="58" cy="10" r="2.4"/><circle cx="80" cy="26" r="2.4"/><circle cx="102" cy="13" r="2.4"/><circle cx="24" cy="40" r="2.4"/><circle cx="68" cy="38" r="2.4"/><circle cx="96" cy="42" r="2.4"/><circle cx="46" cy="50" r="2"/><circle cx="110" cy="30" r="2"/></g>', 'Sne og spejlglat'],
    };
    const NAMES = { sol: 'Sol', overskyet: 'Overskyet', regn: 'Regn', taage: 'Tåge', sne: 'Sne' };
    const cards = document.getElementById('wxCards'), rowsEl = document.getElementById('menuRows'), upd = [];
    WEATHERS.forEach((w, i) => {
      const [sky, ground, road, extra, note] = WX[w], b = document.createElement('button');
      b.tabIndex = -1;
      b.innerHTML = '<svg viewBox="0 0 120 72"><rect width="120" height="72" fill="' + sky + '"/><rect y="46" width="120" height="26" fill="' + ground + '"/><path d="M48 72L57 46h6l9 26z" fill="' + road + '"/><path d="M60 50v4M60 58v5M60 67v5" stroke="#fff" stroke-width="1" opacity=".8"/>' + extra + '</svg>' + NAMES[w] + '<small>' + note + '</small>';
      b.addEventListener('click', () => { setWeather(i, true); b.blur(); });
      cards.appendChild(b);
      upd.push(() => b.classList.toggle('sel', wIdx === i));
    });
    const rows = [
      ['Trafik', 'T', DENS.map((d) => d[0]), () => dens, (i) => setDensity(i, true)],
      ['Politi', 'P', ['Fra', 'Til'], () => (police.enabled ? 1 : 0), (i) => setPolice(!!i, true)],
      ['Politijagt', 'O', DIFFS.map((d) => d.name), () => diffIdx, (i) => setDiff(i, true)],
      ['Traction control', 'X', ['Fra', 'Til'], () => (player.tc ? 1 : 0), (i) => setTC(!!i, true)],
      ['Gearkasse', 'N', ['Automatisk', 'Manuel'], () => (opts.manual ? 1 : 0), (i) => setGearbox(!!i, true)],
      ['Kobling ved gearskift', '–', ['Ikke krævet', 'Krævet'], () => (opts.clutch ? 1 : 0), (i) => setClutchReq(!!i, true)],
      ['Rattets drejning', '–', ['540°', '900°', '1080°'], () => [540, 900, 1080].indexOf(opts.wheelDeg || 900), (i) => { opts.wheelDeg = [540, 900, 1080][i]; saveOpts(); menuRefresh(); }],
    ];
    for (const [name, key, opts, get, set] of rows) {
      const row = document.createElement('div'), lab = document.createElement('span'), box = document.createElement('div');
      row.className = 'mrow'; lab.innerHTML = name + ' <kbd>' + key + '</kbd>';
      opts.forEach((o, i) => {
        const b = document.createElement('button'); b.tabIndex = -1; b.textContent = o;
        b.addEventListener('click', () => { set(i); b.blur(); });
        box.appendChild(b); upd.push(() => b.classList.toggle('sel', get() === i));
      });
      row.append(lab, box); rowsEl.appendChild(row);
    }
    menuRefresh = () => { for (const f of upd) f(); };
    menuRefresh();
  }
  // ---- rat og pedaler (fx Logitech G920) via browserens gamepad-stoette. Hvilken akse der er hvad, findes ved en kort opsaetning
  const WKEY = 'silkeborg-wheel';
  let wheelCfg = null;
  try { wheelCfg = JSON.parse(localStorage.getItem(WKEY) || 'null'); } catch (e) { wheelCfg = null; }
  const getPad = () => {
    const ps = navigator.getGamepads ? navigator.getGamepads() : [];
    let first = null;
    for (const p of ps) { if (!p || !p.connected) continue; if (wheelCfg && p.id === wheelCfg.id) return p; if (!first) first = p; }
    return wheelCfg ? null : first;
  };
  const cl = (v, a, b) => Math.max(a, Math.min(b, v));
  function readWheel() {
    if (!wheelCfg) return null;
    const p = getPad();
    if (!p) return null;
    const C = wheelCfg, ped = (q) => { const v = cl((p.axes[q.a] - q.rest) / (q.full - q.rest), 0, 1); return v < 0.04 ? 0 : v; };
    let st = cl((p.axes[C.steer.a] - (C.steer.lo + C.steer.hi) / 2) / ((C.steer.hi - C.steer.lo) / 2), -1, 1);
    if (Math.abs(st) < 0.01) st = 0;
    const dir = Math.sign(C.steer.hi - C.steer.lo) || 1;
    const wheel = ((p.axes[C.steer.a] - (C.steer.lo + C.steer.hi) / 2) * dir * ((opts.wheelDeg || 900) / 2) * Math.PI) / 180;      // rattets vinkel i radianer
    return { steer: st, wheel, gas: ped(C.gas), brake: ped(C.brake), clutch: C.clutch ? ped(C.clutch) : 0, hand: C.hand != null && !!(p.buttons[C.hand] && p.buttons[C.hand].pressed) };
  }
  {
    const stat = document.getElementById('wheelStat'), wiz = document.getElementById('wheelWiz'), bW = document.getElementById('btnWheel'), bOff = document.getElementById('btnWheelOff');
    let timer = null;
    const show = () => {
      const p = getPad(), any = (navigator.getGamepads ? [...navigator.getGamepads()] : []).find((q) => q && q.connected);
      const nm = (q) => q.id.replace(/\s*\(.*\)\s*$/, '');
      stat.textContent = wheelCfg ? (p ? 'I brug: ' + nm(p) : 'Indstillet, men rattet er ikke tilsluttet') : any ? 'Fundet: ' + nm(any) + ' – ikke indstillet endnu' : 'Intet rat fundet. Tilslut rattet, og tryk på en knap på det';
      bOff.classList.toggle('hidden', !wheelCfg);
    };
    addEventListener('gamepadconnected', show); addEventListener('gamepaddisconnected', show);
    setInterval(() => { if (paused && !timer) show(); }, 500);
    const stop = (msg) => { clearInterval(timer); timer = null; wiz.classList.toggle('hidden', !msg); if (msg) wiz.innerHTML = msg; show(); };
    bOff.addEventListener('click', () => { wheelCfg = null; try { localStorage.removeItem(WKEY); } catch (e) { /* ingen lagring */ } stop(''); bOff.blur(); drawBtnRows(); });
    bW.addEventListener('click', () => {
      bW.blur();
      if (timer) { stop(''); return; }
      const saved = wheelCfg; wheelCfg = null;
      const p0 = getPad();
      if (!p0) { wheelCfg = saved; stop('Jeg kan ikke se noget rat.<small>Tilslut det, tryk på en knap på rattet, og prøv igen.</small>'); return; }
      const id = p0.id, cfg = { id, steer: null, gas: null, brake: null, clutch: null, hand: null, btns: {} }, used = [], usedB = [];
      // trin: [tekst, type]. Ved hvert trin findes den akse, der har flyttet sig mest og staar stille
      const steps = [
        ['Drej rattet til VENSTRE, så langt du vil dreje for fuldt udslag – og hold det', 'left'],
        ['Drej nu rattet lige så langt til HØJRE – og hold det', 'right'],
        ['Træd SPEEDEREN helt i bund – og hold den', 'gasFull'], ['Slip speederen helt', 'gasRest'],
        ['Træd BREMSEN helt i bund – og hold den', 'brakeFull'], ['Slip bremsen helt', 'brakeRest'],
        ['Træd KOBLINGEN helt i bund – og hold den', 'clutchFull'], ['Slip koblingen helt', 'clutchRest'],
        ['Tryk på den knap, der skal være HÅNDBREMSE', 'hand'],
        ['Tryk på den paddle eller knap, der skal GEARE OP', 'gearUp'],
        ['Tryk på den paddle eller knap, der skal GEARE NED', 'gearDown'],
      ];
      let si = 0, base = null, hold = 0, lastV = 0, lastA = -1, t0 = performance.now();
      const next = () => { si++; base = null; hold = 0; lastA = -1; t0 = performance.now(); };
      wiz.classList.remove('hidden');
      timer = setInterval(() => {
        const p = [...navigator.getGamepads()].find((q) => q && q.connected && q.id === id);
        if (!p) { wheelCfg = saved; stop('Rattet forsvandt undervejs.<small>Prøv igen.</small>'); return; }
        if (si >= steps.length) {
          wheelCfg = cfg; try { localStorage.setItem(WKEY, JSON.stringify(cfg)); } catch (e) { /* ingen lagring */ }
          stop('Rat og pedaler er indstillet.<small>Læg funktioner på de andre knapper herunder, eller tryk Fortsæt og kør.</small>'); drawBtnRows(); return;
        }
        const [text, kind] = steps[si];
        if (!base) base = { axes: [...p.axes], btn: p.buttons.map((b) => b.pressed) };
        const optional = kind === 'hand' || kind === 'gearUp' || kind === 'gearDown' || kind === 'clutchFull';
        wiz.innerHTML = 'Trin ' + (si + 1) + ' af ' + steps.length + ': ' + text + (optional ? '<small>Springes over om ' + Math.max(0, Math.ceil(8 - (performance.now() - t0) / 1000)) + ' s, hvis du ' + (kind === 'clutchFull' ? 'ingen kobling har' : 'ikke trykker på noget') + '.</small>' : '<small>Tryk på knappen igen for at afbryde.</small>');
        if (kind === 'hand' || kind === 'gearUp' || kind === 'gearDown') {
          const b = p.buttons.findIndex((q, i) => q.pressed && !base.btn[i] && !usedB.includes(i));
          if (b >= 0) { if (kind === 'hand') cfg.hand = b; else cfg.btns[kind] = b; usedB.push(b); next(); } else if (performance.now() - t0 > 8000) next();
          return;
        }
        if (kind === 'clutchFull' && performance.now() - t0 > 8000) { next(); next(); return; }      // ingen kobling: spring begge trin over
        // hvilken akse leder vi paa?
        const fixed = kind === 'right' ? cfg.steer.a : kind === 'gasRest' ? cfg.gas.a : kind === 'brakeRest' ? cfg.brake.a : kind === 'clutchRest' ? cfg.clutch.a : -1;
        let a = fixed, d = 0;
        if (a < 0) { for (let i = 0; i < p.axes.length; i++) { if (used.includes(i)) continue; const dd = Math.abs(p.axes[i] - base.axes[i]); if (dd > d) { d = dd; a = i; } } }
        else d = Math.abs(p.axes[a] - (kind === 'right' ? cfg.steer.lo : kind === 'gasRest' ? cfg.gas.full : kind === 'clutchRest' ? cfg.clutch.full : cfg.brake.full));
        const v = a >= 0 ? p.axes[a] : 0, need = kind === 'left' ? 0.12 : kind === 'right' ? 0.24 : 0.5;
        if (a < 0 || d < need) { hold = 0; return; }
        if (a === lastA && Math.abs(v - lastV) < 0.02) hold++; else hold = 0;
        lastA = a; lastV = v;
        if (hold < 8) return;                                        // staar stille i ca. 0,4 s
        if (kind === 'left') { cfg.steer = { a, lo: v, hi: v }; used.push(a); }
        else if (kind === 'right') cfg.steer.hi = v;
        else if (kind === 'gasFull') { cfg.gas = { a, full: v, rest: base.axes[a] }; used.push(a); }
        else if (kind === 'gasRest') cfg.gas.rest = v;
        else if (kind === 'brakeFull') { cfg.brake = { a, full: v, rest: base.axes[a] }; used.push(a); }
        else if (kind === 'brakeRest') cfg.brake.rest = v;
        else if (kind === 'clutchFull') { cfg.clutch = { a, full: v, rest: base.axes[a] }; used.push(a); }
        else if (kind === 'clutchRest') cfg.clutch.rest = v;
        next();
      }, 50);
    });
    show();
  }
  // ---- knapper paa rattet: hver funktion svarer til en tast, saa rattet bare "trykker" paa tastaturet
  const BTN_ACTIONS = [
    ['gearUp', 'Gear op', 'KeyG'], ['gearDown', 'Gear ned', 'KeyF'], ['gearbox', 'Manuelt/automatisk gear', 'KeyN'],
    ['blinkL', 'Blink til venstre', 'KeyQ'], ['blinkR', 'Blink til højre', 'KeyE'], ['horn', 'Horn', 'KeyH'],
    ['weather', 'Skift vejr', 'KeyY'], ['camera', 'Skift kamera', 'KeyC'], ['look', 'Kig bagud (hold)', 'KeyB'],
    ['map', 'Kort', 'KeyM'], ['reset', 'Tilbage på vejen / spol tilbage', 'KeyR'], ['vehicle', 'Skift køretøj', 'KeyV'],
    ['traffic', 'Trafik', 'KeyT'], ['police', 'Politi til/fra', 'KeyP'], ['tc', 'Traction control', 'KeyX'], ['menu', 'Pause / menu', 'Escape'],
  ];
  let prevBtn = [], listenAct = null, listenT = 0, listenBase = null;
  const vkey = (type, code) => dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
  function pollWheelButtons() {
    if (!wheelCfg) return;
    const p = getPad();
    if (!p) return;
    const now = p.buttons.map((b) => !!b.pressed);
    if (listenAct) {
      // venter paa, at en knap bliver trykket for at tildele den
      const b = now.findIndex((on, i) => on && !listenBase[i] && i !== wheelCfg.hand);
      if (b >= 0) {
        wheelCfg.btns = wheelCfg.btns || {};
        for (const k in wheelCfg.btns) if (wheelCfg.btns[k] === b) delete wheelCfg.btns[k];
        wheelCfg.btns[listenAct] = b;
        try { localStorage.setItem(WKEY, JSON.stringify(wheelCfg)); } catch (e) { /* ingen lagring */ }
        listenAct = null; drawBtnRows();
      } else if (performance.now() - listenT > 7000) { listenAct = null; drawBtnRows(); }
      prevBtn = now; return;
    }
    const B = wheelCfg.btns || {};
    for (const [act, , code] of BTN_ACTIONS) {
      const bi = B[act];
      if (bi == null) continue;
      if (now[bi] && !prevBtn[bi]) vkey('keydown', code);
      else if (!now[bi] && prevBtn[bi]) vkey('keyup', code);
    }
    prevBtn = now;
  }
  const btnRowsEl = document.getElementById('wheelBtnRows');
  function drawBtnRows() {
    document.getElementById('wheelBtns').classList.toggle('hidden', !wheelCfg);
    if (!wheelCfg) return;
    btnRowsEl.innerHTML = '';
    const B = wheelCfg.btns || {};
    for (const [act, label] of BTN_ACTIONS) {
      const row = document.createElement('div'), lab = document.createElement('span'), cur = document.createElement('b');
      const set = document.createElement('button'), clr = document.createElement('button');
      row.className = 'wbRow' + (listenAct === act ? ' listen' : '');
      lab.textContent = label;
      cur.textContent = listenAct === act ? 'tryk…' : B[act] != null ? 'Knap ' + B[act] : '–';
      set.textContent = 'Tildel'; clr.textContent = '×'; set.tabIndex = clr.tabIndex = -1;
      set.addEventListener('click', () => {
        set.blur(); const p = getPad();
        if (!p) return;
        listenAct = act; listenT = performance.now(); listenBase = p.buttons.map((b) => !!b.pressed); drawBtnRows();
      });
      clr.addEventListener('click', () => { clr.blur(); delete B[act]; wheelCfg.btns = B; try { localStorage.setItem(WKEY, JSON.stringify(wheelCfg)); } catch (e) { /* ingen lagring */ } drawBtnRows(); });
      row.append(lab, cur, set, clr); btnRowsEl.appendChild(row);
    }
  }
  drawBtnRows();
  setInterval(() => { if (paused) document.getElementById('wheelBtns').classList.toggle('hidden', !wheelCfg); }, 600);
  peds.init(player);
  traffic.crossers = bikes.crossers = peds.crossers;
  const rules = new Rules(g, hud);
  rules.onFault = (type) => police.offence(type);
  peds.onHit = () => { player.v *= 0.5; rules.add('ped', 'Du påkørte en fodgænger', 3); };

  // ---------------------------------------------------------------- input
  const keys = {};
  const inp = { up: 0, down: 0, steer: 0, hand: false };
  const CAMS = ['Førsteperson', 'Bagfra', 'Fugleperspektiv'];
  // lyden maa foerst starte efter et tastetryk eller klik; goer det ved hvert af dem, saa den aldrig bliver vaek
  const wake = () => { if (!started || paused) return; sound.start(); if (sound.ctx && sound.ctx.state !== 'running') sound.ctx.resume(); };
  addEventListener('keydown', wake); addEventListener('pointerdown', wake);
  addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    keys[e.code] = true;
    if (!started) {
      started = true;
      document.getElementById('intro').classList.add('hidden');
      document.getElementById('hud').classList.remove('hidden');
      sound.start();
      return;
    }
    if (e.code === 'KeyC') { camMode = (camMode + 1) % 3; hud.message('Kamera: ' + CAMS[camMode], 1.5); }
    if (e.code === 'Escape' && !mapOpen) { setMenu(!paused); return; }
    if (paused && !['KeyT', 'KeyY', 'KeyP', 'KeyO', 'KeyX'].includes(e.code)) return;
    if (e.code === 'KeyM' || (e.code === 'Escape' && mapOpen)) { mapOpen = !mapOpen; hud.showBig(player, mapOpen); }
    if (e.code === 'KeyV') { player.setVehicle(VEHICLES[(VEHICLES.indexOf(player.vehicle) + 1) % VEHICLES.length]); hud.message('Du kører nu ' + player.cfg.name, 2.5); }
    if (e.code === 'KeyR') rDown = performance.now();
    if (e.code === 'KeyL') { sound.on = !sound.on; hud.message(sound.on ? 'Lyd til' : 'Lyd fra', 1.5); }
    if (e.code === 'KeyK') document.getElementById('help').classList.toggle('hidden');
    if (e.code === 'KeyJ' && world.track) { const q = world.track.grid(); player.place(q.x, q.z, q.h); camH = q.h; for (let i = 0; i < 14; i++) terrain.update(player.cx, player.cz); hud.message('Jyllandsringen – du holder på startgitteret', 3); }
    if (e.code === 'KeyP') setPolice(!police.enabled);
    if (e.code === 'KeyX') setTC(!player.tc);
    if (e.code === 'KeyO') setDiff(diffIdx + 1);
    if (e.code === 'KeyT') setDensity(dens + 1);
    if (e.code === 'KeyY') setWeather(wIdx + 1);
    if (e.code === 'KeyH') { traffic.honk(player); bikes.honk(player); peds.honk(player); police.honk(player); }      // dyt: folk og biler reagerer
    if (e.code === 'KeyG') shiftGear(1);
    if (e.code === 'KeyF') shiftGear(-1);
    if (e.code === 'KeyN') setGearbox(!opts.manual);
    if (e.code === 'KeyQ') player.setBlink(-1);
    if (e.code === 'KeyE') player.setBlink(1);
  });
  // R: kort tryk saetter bilen tilbage paa vejen; holdes den nede, spoles tiden tilbage
  let rDown = 0, rewinding = false;
  const hist = [];
  function resetCar() {
    if (world.track && world.track.dist(player.cx, player.cz) < 70) { const q = world.track.nearest(player.cx, player.cz); player.place(q.x, q.z, q.h); camH = q.h; hud.message('Bilen er sat tilbage på banen', 2); }
    else { putOnRoad(player.cx, player.cz, 1); hud.message('Bilen er sat tilbage på vejen', 2); }
    hist.length = 0;
  }
  addEventListener('keyup', (e) => {
    keys[e.code] = false;
    if (e.code === 'KeyR' && started && !mapOpen) { if (!rewinding && performance.now() - rDown < 300) resetCar(); rewinding = false; }
  });
  // GPS: hoejreklik paa det store kort eller minikortet saetter en rute; hoejreklik paa flaget fjerner den
  const gps = new Gps(g, world);
  hud.gps = gps;
  const setRoute = (w) => {
    if (!w) return;
    if (gps.active && Math.hypot(w[0] - gps.dest.x, w[1] - gps.dest.z) < 40) { gps.clear(); hud.message('GPS-ruten er fjernet', 2); }
    else if (gps.setDest(w[0], w[1], player)) hud.message('GPS: rute sat' + (gps.dest.name ? ' til ' + gps.dest.name : '') + ' – ' + (gps.cum[gps.cum.length - 1] / 1000).toFixed(1).replace('.', ',') + ' km', 3);
    else hud.message('Der er ingen vej derhen', 2);
    if (mapOpen) hud.showBig(player, true);
  };
  document.getElementById('bigmap').addEventListener('contextmenu', (ev) => { ev.preventDefault(); setRoute(hud.mapToWorld(ev)); });
  document.getElementById('minimap').addEventListener('contextmenu', (ev) => {
    ev.preventDefault();
    const cv = ev.currentTarget, r = cv.getBoundingClientRect(), W = cv.width, sc = W / r.width, R = W / 2, py = R * 1.3, zoom = 1.25 * (W / 220);
    const lx = ((ev.clientX - r.left) * sc - R) / zoom, ly = ((ev.clientY - r.top) * sc - py) / zoom, c = Math.cos(player.h), s2 = Math.sin(player.h);
    setRoute([player.cx + lx * c - ly * s2, player.cz + lx * s2 + ly * c]);
  });
  // klik paa det store kort: bliv sendt til naermeste vej ved det punkt
  document.getElementById('bigmap').addEventListener('click', (ev) => {
    const w = hud.mapToWorld(ev);
    if (!w) return;
    if (world.track && world.track.dist(w[0], w[1]) < 45) { const q = world.track.nearest(w[0], w[1]); player.place(q.x, q.z, q.h); camH = q.h; }
    else putOnRoad(w[0], w[1], 1);
    for (let i = 0; i < 14; i++) terrain.update(player.cx, player.cz);
    labels.update(player.cx, player.cz);
    mapOpen = false; hud.showBig(player, false);
    const near = world.nearestRoad(player.cx, player.cz);
    hud.message('Du er sendt til ' + ((near && near.name) || 'det valgte sted'), 2.5);
  });
  // frit kig i foersteperson: hold museknappen nede og traek. Slipper man, glider blikket tilbage
  const lookIn = { dx: 0, dy: 0, drag: false, back: false };
  renderer.domElement.addEventListener('pointerdown', (e) => { if (camMode === 0 && started && !paused) { lookIn.drag = true; e.preventDefault(); } });
  addEventListener('pointerup', () => { lookIn.drag = false; });
  addEventListener('pointermove', (e) => { if (lookIn.drag) { lookIn.dx += e.movementX; lookIn.dy += e.movementY; } });
  renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());
  addEventListener('blur', () => { for (const k in keys) keys[k] = false; lookIn.drag = false; });
  addEventListener('resize', () => {
    renderer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
    if (mapOpen) hud.showBig(player, true);
  });

  // ---------------------------------------------------------------- vejinfo til instrumenterne
  function roadInfo() {
    const seg = player.seg;
    const dv = Math.hypot(map.voel[0] - player.cx, map.voel[1] - player.cz);
    const dest = dv < 450 ? 'Velkommen til Voel' : 'Voel: ' + (dv / 1000).toFixed(1).replace('.', ',') + ' km';
    if (!seg) return { street: '', next: '', limit: 0, dest };
    if (seg.edge < 0) return { street: seg.name || '', next: '', limit: 0, dest };
    const e = g.edges[seg.edge];
    const fx = Math.sin(player.h), fz = -Math.cos(player.h);
    const fwd = (seg.x2 - seg.x1) * fx + (seg.z2 - seg.z1) * fz >= 0;
    // gaa frem til naeste rigtige kryds
    let node = g.nodes[fwd ? e.b : e.a], cur = e, next = '';
    for (let hop = 0; hop < 8; hop++) {
      const names = [];
      for (const o of node.edges) if (o.e !== cur && o.e.n && o.e.n !== e.n && !names.includes(o.e.n)) names.push(o.e.n);
      if (names.length) { next = names.slice(0, 2).join(' / '); break; }
      const cont = node.edges.find((o) => o.e !== cur);
      if (!cont || node.deg !== 2) break;
      cur = cont.e; node = g.nodes[cont.end === 0 ? cur.b : cur.a];
    }
    return { street: e.n || (e.rb ? 'Rundkørsel' : ''), next, limit: e.ms, dest };
  }

  // ---------------------------------------------------------------- loekke
  status.textContent = '';
  document.getElementById('intro').classList.add('ready');
  let terT = 0, lastBlink = false, lastRail = false, lastLaunch = false, lapText = '';
  let last = performance.now(), slow = 0, info = null, lblT = 0, crashT = 0;
  const look = new THREE.Vector3();

  /** Spoler spillerens koersel baglaens (dobbelt fart). Trafikken staar stille imens. */
  function rewind(dt) {
    let left = dt * 2, sn = null;
    while (left > 0 && hist.length) { sn = hist.pop(); left -= sn.dt; }
    if (!sn) { hud.message('Der er ikke mere at spole tilbage', 0.4); player.v = 0; return; }
    if (sn.veh !== player.vehicle) player.setVehicle(sn.veh);
    player.x = sn.x; player.z = sn.z; player.h = sn.h; player.v = sn.v; player.steer = sn.steer; player.drift = sn.drift;
    player.wheelie = sn.wh; player.wheelieV = sn.whv; player.rpm = sn.rpm; player.sink = 0; player.fallT = 0; player.throttle = 0; player.spin = 0; player.burnout = false;
    player.sync();
    camH = sn.camH;
    hud.message('⏪ Spoler tilbage – ' + Math.round(hist.reduce((a, q) => a + q.dt, 0)) + ' s tilbage', 0.4);
  }

  function sim(dt) {
    player.fp = camMode === 0;
    if (rewinding) { rewind(dt); return; }
    hist.push({ dt, x: player.x, z: player.z, h: player.h, v: player.v, steer: player.steer, drift: player.drift || 0, wh: player.wheelie || 0, whv: player.wheelieV || 0, rpm: player.rpm, veh: player.vehicle, camH });
    if (hist.length > 5400) hist.splice(0, 600);
    time += dt;
    const sub = Math.max(1, Math.ceil((Math.abs(player.v) * dt) / 0.7));
    for (let k = 0; k < sub; k++) player.update(dt / sub, inp, world);
    world.updateSignals(time);
    traffic.update(dt, player);
    bikes.update(dt, player);
    crashT -= dt;
    const hitB = bikes.collide(player);
    if ((traffic.collide(player) || hitB) && crashT <= 0) { crashT = 3; rules.add('crash', hitB ? 'Sammenstød med en cyklist' : 'Sammenstød med en anden bil', 3); }
    peds.update(dt, player, [traffic.cars, bikes.cars]);
    if (started) rules.update(dt, player);
    if (started) police.update(dt, player);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    let dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    pollWheelButtons();                       // knapper paa rattet (virker ogsaa i pausen og paa kortet)
    if (mapOpen) return;
    if (paused) { renderer.render(scene, camera); return; }

    rewinding = started && !!keys.KeyR && performance.now() - rDown > 300;
    inp.up = started && (keys.ArrowUp || keys.KeyW) ? 1 : 0;
    inp.down = started && (keys.ArrowDown || keys.KeyS) ? 1 : 0;
    inp.steer = started ? (keys.ArrowRight || keys.KeyD ? 1 : 0) - (keys.ArrowLeft || keys.KeyA ? 1 : 0) : 0;
    inp.hand = !!keys.Space;
    inp.wheelie = !!(keys.ShiftLeft || keys.ShiftRight);
    // rat og pedaler laegges oven i tastaturet; tasterne vinder, hvis de bruges
    const wh = started ? readWheel() : null;
    inp.direct = false; inp.noRev = false; inp.clutch = wh ? wh.clutch : 0; inp.wheel = null;
    if (wh) {
      if (!inp.down && wh.brake) inp.noRev = true;
      if (!inp.steer) { inp.steer = wh.steer; inp.direct = true; inp.wheel = wh.wheel; }
      inp.up = Math.max(inp.up, wh.gas); inp.down = Math.max(inp.down, wh.brake); inp.hand = inp.hand || wh.hand;
    }

    sim(dt);

    // daekroeg fra baghjulene
    if (player.spin > 0) {
      smokeAcc += player.spin * 75 * dt;
      player.rearWheels(wa, wb);
      const bx = -Math.sin(player.h), bz = Math.cos(player.h);
      while (smokeAcc >= 1) {
        smokeAcc -= 1;
        const w = Math.random() < 0.5 ? wa : wb, k = 1.2 + Math.random() * 2.2;
        smoke.emit(w.x + (Math.random() - 0.5) * 0.3, w.y, w.z + (Math.random() - 0.5) * 0.3,
          bx * k + (Math.random() - 0.5) * 1.6 + player.vx * 0.3, 0.5 + Math.random() * 0.9, bz * k + (Math.random() - 0.5) * 1.6 + player.vz * 0.3);
      }
    }
    smoke.update(dt);

    slow += dt; lblT += dt;
    if (world.track) {
      const ts = world.track.update(dt, player);
      lapText = ts.text;
      if (ts.finished) { ts.finished = false; hud.message(ts.lastInvalid ? 'Omgangen tæller ikke – du var uden for banen' : (ts.newBest ? 'Ny bedste omgang: ' : 'Omgangstid: ') + world.track.fmt(ts.last), 5); }
    }
    if (slow > 0.1) {
      const r = gps.update(slow, player);
      if (r === 'arrived') hud.message('🏁 Du er fremme' + (gps.dest && gps.dest.name ? ' ved ' + gps.dest.name : ''), 4);
      if (r === 'reroute') hud.message('GPS: ny rute', 1.5);
      slow = 0; info = roadInfo(); info.lap = lapText;
      if (gps.active) { info.navi = gps.instruction; info.dest = gps.leftText; }
    }
    if (lblT > 0.5) { lblT = 0; labels.update(player.cx, player.cz); }
    terT += dt;
    if (terT > 0.12) { terT = 0; terrain.update(player.cx, player.cz); }
    hud.update(dt, player, info);
    hud.wheelie(player.cfg.wheelie ? player.wheelie : 0, BALANCE, FALL);
    hud.drawMini(player, [[traffic.cars, '#30343a', 2.6], [bikes.cars, '#1c7c3c', 1.8], [peds.list, '#c2571a', 1.3], [police.cars, '#1746d1', 3.4]]);
    sound.update(player, started, dt);
    sound.horn(started && !!keys.KeyH);
    if (player.blinkOn !== lastBlink) { lastBlink = player.blinkOn; if (player.blink) sound.tick(player.blinkOn); }

    // skinne-turbo: besked og bredere synsvinkel, saa farten kan maerkes
    // launch control: klar, og afsted
    if (player.launchArmed !== lastLaunch) {
      if (player.launchArmed && started) hud.message('🚀 Launch control klar – slip mellemrum', 30);
      else if (lastLaunch && player.launchT > 0) hud.message('🚀 Launch!', 1.2);
      else if (lastLaunch) hud.message('', 0.01);
      lastLaunch = player.launchArmed;
    }
    if (player.onRail !== lastRail) { lastRail = player.onRail; if (lastRail && started) hud.message('🚄 Skinne-turbo!', 1.5); }
    const fovTo = (base) => {
      const want = base + (player.onRail ? 12 : 0);
      if (Math.abs(camera.fov - want) > 0.05) { camera.fov += (want - camera.fov) * Math.min(1, dt * 4); camera.updateProjectionMatrix(); }
    };
    // kamera
    let dh = player.h - camH;
    dh = Math.atan2(Math.sin(dh), Math.cos(dh));
    camH += dh * (1 - Math.exp(-dt * 4.5));
    const fx = Math.sin(player.h), fz = -Math.cos(player.h);
    const sp = Math.abs(player.v);
    camera.up.set(0, 1, 0);
    if (camMode === 0) {
      // foersteperson: oejet sidder i foerersaedet / paa cyklen og kigger lidt ind i svinget
      lookIn.back = !!keys.KeyB;
      player.updateHead(dt, lookIn);
      lookIn.dx = lookIn.dy = 0;
      player.eye(camera.position, look);
      camera.up.copy(player.camUp);
      player.drawGauges();
      camera.near = 0.1;      // taet naergraense, saa loftet lige over hovedet ikke skaeres vaek
      fovTo(70);
    } else {
      camera.near = 0.3;
      fovTo(62);
      if (camMode === 1) {
        const bike = !player.cfg.car, dist = (bike ? 5 : 8.2) + sp * 0.05;
        const px = player.cx - Math.sin(camH) * dist, pz = player.cz + Math.cos(camH) * dist;
        camera.position.set(px, Math.max(world.H(px, pz) + 1.2, player.y + (bike ? 2.6 : 2.9)), pz);
        look.set(player.cx + fx * 5, player.y + 1.1, player.cz + fz * 5);
      } else {
        camera.up.set(Math.sin(camH), 0, -Math.cos(camH));
        camera.position.set(player.cx, player.y + 95, player.cz);
        look.set(player.cx, player.y, player.cz);
      }
    }
    camera.lookAt(look);
    weather.update(dt, camera.position, camMode === 0);
    if (camMode === 0) { player.updateGlass(dt, weather.cfg); player.renderMirrors(renderer, scene); }

    sun.position.set(player.cx - 110, player.y + 190, player.cz + 85);
    sun.target.position.set(player.cx, player.y, player.cz);
    renderer.render(scene, camera);
  }
  labels.update(player.cx, player.cz);
  requestAnimationFrame(frame);

  window.__game = { gps, get wheelCfg() { return wheelCfg; }, readWheel, pollWheelButtons, setGearbox, shiftGear, opts, hist, set rewinding(v) { rewinding = v; }, setTC, setDiff, police, setPolice, weather, setDensity, setWeather, peds, rules, smoke, terrain, sim, inp, putOnRoad, bikes, sound, setCam(m) { camMode = m; }, map, g, world, player, traffic, hud, scene, camera, renderer, keys, get time() { return time; }, start() { started = true; document.getElementById('intro').classList.add('hidden'); document.getElementById('hud').classList.remove('hidden'); } };
}

boot().catch((e) => { status.textContent = 'Fejl: ' + e.message; console.error(e); });
