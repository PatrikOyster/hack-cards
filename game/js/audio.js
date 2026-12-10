// All sound is made on the fly with the Web Audio API: no sound files.
// To sound acoustic rather than electronic it is built from physical models:
// plucked strings (Karplus-Strong) for harp and lute, noise-driven string
// resonators for the bowed drone, formant-filtered voices for the choir, and
// filtered noise, clicks and struck partials for steel, wood, flesh and stone.
import { MONSTERS } from "./data.js";

const A4 = 440;
const hz = (semi) => A4 * Math.pow(2, semi / 12); // semitones from A4
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];

// How a monster sounds: how it attacks, what its body is made of.
const BY_NAME = new Map(MONSTERS.map((m) => [m.n, m]));
export function monsterSound(name) {
  const m = BY_NAME.get(name);
  if (!m) return { style: "claw", body: "flesh" };
  const n = m.n, b = m.b;
  const big = m.s >= 1.05 || /giant|troll|ogre|minotaur|dragon|worm|crocodile|golem/.test(n);
  let style = "bite", body = "flesh";
  if (b === "humanoid") {
    style = m.fx?.weapon ? (/ogre|giant|troll|minotaur/.test(n) ? "blunt" : /dwarf/.test(n) ? "axe" : "blade") : /vampire/.test(n) ? "bite" : /leprechaun/.test(n) ? "fist" : "claw";
    if (/golem/.test(n)) { style = "blunt"; body = "stone"; }
    if (/mummy|lich|Hollow King/.test(n)) body = "bone";
    if (/lich|Hollow King/.test(n)) style = "blade";
    if (/wraith/.test(n)) { style = "ghost"; body = "ghost"; }
  } else if (b === "insect") { style = /bee/.test(n) ? "sting" : "bite"; body = "chitin"; }
  else if (b === "spider") { body = "chitin"; }
  else if (b === "blob" || b === "cube" || b === "fungus") { style = "goo"; body = "goo"; }
  else if (b === "ghost") { style = "ghost"; body = "ghost"; }
  else if (b === "eye") { style = "none"; body = "goo"; }
  return { style, body, big, armed: !!m.fx?.weapon && b === "humanoid" };
}

// The kind of sound a weapon makes.
export function weaponKind(def) {
  if (!def) return "fist";
  switch (def.shape) {
    case "sword": case "dagger": return "blade";
    case "axe": return "axe";
    case "spear": return "spear";
    case "mace": case "hammer": case "staff": case "bow": return "blunt";
    case "arrow": return "arrow";
    default: return def.cat === "weapon" ? "blunt" : "fist";
  }
}

export class Sound {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.depth = 1;
    this.boss = false;
    this.danger = 0;
    this.base = 0;
    this.plucks = new Map();
  }

  // Must be called from a user gesture (click / key press). An offline context can be passed for tests.
  start(testCtx = null) {
    if (this.ctx) { this.ctx.resume?.(); return; }
    let ctx = testCtx;
    if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; } }
    this.ctx = ctx; this.offline = !!testCtx;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.ratio.value = 3; comp.attack.value = 0.01; comp.release.value = 0.25;
    comp.connect(ctx.destination);
    this.master = ctx.createGain(); this.master.gain.value = this.muted ? 0 : 1; this.master.connect(comp);
    // a dark stone hall
    this.reverb = ctx.createConvolver(); this.reverb.buffer = this.impulse(4.2, 2.6);
    this.reverb.connect(this.master);
    this.music = ctx.createGain(); this.music.gain.value = 1; this.music.connect(this.master);
    const mr = ctx.createGain(); mr.gain.value = 0.7; this.music.connect(mr).connect(this.reverb);
    this.sfx = ctx.createGain(); this.sfx.gain.value = 1.6; this.sfx.connect(this.master);
    const sr = ctx.createGain(); sr.gain.value = 0.22; this.sfx.connect(sr).connect(this.reverb);
    this.white = this.makeNoise(2, false);
    this.brown = this.makeNoise(4, true);
    if (!testCtx) this.startMusic();
  }

  setMuted(m) {
    this.muted = m;
    if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 1, this.ctx.currentTime, 0.1);
  }

  // ---------------------------------------------------------- building ----
  impulse(seconds, decay) {
    const ctx = this.ctx, len = Math.floor(ctx.sampleRate * seconds), buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const k = 0.5 - 0.42 * (i / len); // stone swallows the highs as the tail goes on
        lp += k * ((Math.random() * 2 - 1) - lp);
        d[i] = lp * Math.pow(1 - i / len, decay) * (i < ctx.sampleRate * 0.012 ? 0 : 1);
      }
    }
    return buf;
  }
  makeNoise(seconds, brown) {
    const ctx = this.ctx, len = Math.floor(ctx.sampleRate * seconds), buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (brown) { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w;
    }
    return buf;
  }
  out(node, bus, pan) {
    if (pan && this.ctx.createStereoPanner) { const p = this.ctx.createStereoPanner(); p.pan.value = pan; node.connect(p).connect(bus); }
    else node.connect(bus);
  }
  // attack then exponential fall
  env(g, t, attack, release, peak) {
    const a = Math.max(0.001, attack);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + Math.max(0.01, release));
  }
  // a tone; used sparingly, for thuds and drips
  tone({ type = "sine", f0 = 440, f1 = null, dur = 0.2, gain = 0.2, attack = 0.003, at = 0, bus = this.sfx, filter = null, pan = 0 }) {
    const ctx = this.ctx, t = ctx.currentTime + this.base + at;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t);
    if (f1) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    this.env(g, t, attack, dur - attack, gain);
    let node = o;
    if (filter) { const f = ctx.createBiquadFilter(); f.type = filter.type || "lowpass"; f.frequency.value = filter.f; f.Q.value = filter.q || 0.7; node.connect(f); node = f; }
    node.connect(g); this.out(g, bus, pan);
    o.start(t); o.stop(t + dur + 0.05);
  }
  // filtered noise
  noise({ type = "bandpass", f0 = 1000, f1 = null, q = 1, dur = 0.15, gain = 0.2, attack = 0.002, at = 0, bus = this.sfx, brown = false, pan = 0, curve = null }) {
    const ctx = this.ctx, t = ctx.currentTime + this.base + at;
    const s = ctx.createBufferSource(); s.buffer = brown ? this.brown : this.white; s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t);
    if (curve) f.frequency.setValueCurveAtTime(curve, t, dur);
    else if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ctx.createGain(); this.env(g, t, attack, dur - attack, gain);
    s.connect(f).connect(g); this.out(g, bus, pan);
    s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.05);
  }
  // many tiny bursts: crackle, rattle, gravel, paper, bones
  clicks({ n = 10, dur = 0.3, f = 3000, q = 2, gain = 0.1, at = 0, len = 0.004, spread = 0.4, bus = this.sfx, type = "bandpass" }) {
    for (let i = 0; i < n; i++) {
      this.noise({ type, f0: f * rnd(1 - spread, 1 + spread), q, dur: len * rnd(0.6, 1.6), gain: gain * rnd(0.4, 1), at: at + Math.random() * dur, bus, pan: rnd(-0.2, 0.2) });
    }
  }
  // a body blow: pitch-dropping thump plus a puff of low noise
  thud({ f = 80, dur = 0.18, gain = 0.4, at = 0, bus = this.sfx }) {
    this.tone({ f0: f * 1.9, f1: f * 0.6, dur, gain, at, bus });
    this.noise({ type: "lowpass", f0: f * 7, q: 0.7, dur: dur * 0.6, gain: gain * 0.6, at, bus });
  }
  // struck metal: a noise tick and a few inharmonic partials
  metal({ f = 1800, dur = 0.5, gain = 0.08, at = 0, partials = [1, 2.32, 4.25, 6.63], bus = this.sfx, pan = 0 }) {
    this.noise({ type: "highpass", f0: Math.min(12000, f * 1.5), dur: 0.012, gain: gain * 1.5, at, bus, pan });
    partials.forEach((p, i) => this.tone({ f0: f * p * rnd(0.99, 1.01), dur: dur / (1 + i * 0.6), gain: gain / (1 + i), at, bus, pan, attack: 0.001 }));
  }
  // air moved by a blade or a club: a bandpass sweep that swells and fades
  swish({ f0 = 800, f1 = 2400, dur = 0.2, gain = 0.15, q = 1.5, at = 0, pan = 0 }) {
    const ctx = this.ctx, t = ctx.currentTime + this.base + at;
    const s = ctx.createBufferSource(); s.buffer = this.white; s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = "bandpass"; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.6); f.frequency.exponentialRampToValueAtTime(f0 * 0.8, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + dur * 0.55); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g); this.out(g, this.sfx, pan);
    s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  // stick-slip friction: a creak is clicks speeding up through a resonance
  creak({ f = 700, dur = 0.35, rate0 = 30, rate1 = 90, gain = 0.12, at = 0, q = 12 }) {
    gain *= 4; // narrow resonances pass little energy
    let t = 0;
    while (t < dur) {
      const r = rate0 + (rate1 - rate0) * (t / dur);
      this.noise({ f0: f * rnd(0.95, 1.05), q, dur: 0.012, gain: gain * rnd(0.6, 1), at: at + t });
      t += 1 / r;
    }
  }
  // insect wings: noise chopped at a wingbeat rate
  buzz({ f = 190, dur = 0.4, gain = 0.1, at = 0 }) {
    const ctx = this.ctx, t = ctx.currentTime + this.base + at;
    const s = ctx.createBufferSource(); s.buffer = this.white; s.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 1400; bp.Q.value = 0.8;
    const am = ctx.createGain(); am.gain.value = 0;
    const o = ctx.createOscillator(); o.type = "square"; o.frequency.value = f;
    o.connect(am.gain);
    const g = ctx.createGain(); this.env(g, t, 0.05, dur, gain);
    s.connect(bp).connect(am).connect(g).connect(this.sfx);
    s.start(t); s.stop(t + dur + 0.1); o.start(t); o.stop(t + dur + 0.1);
  }
  // wet things: a resonant lowpass that opens and closes
  squelch({ dur = 0.25, gain = 0.25, at = 0 }) {
    this.noise({ type: "lowpass", f0: 250, q: 9, dur, gain, at, curve: new Float32Array([250, 700, 1100, 600, 280]), attack: 0.01 });
  }
  // a breathy grunt: noise through the formants of "uh"
  grunt({ gain = 0.12, at = 0, high = 1 }) {
    for (const [f, a] of [[620 * high, 1], [1100 * high, 0.6], [2500 * high, 0.25]]) this.noise({ f0: f, f1: f * 0.85, q: 6, dur: 0.17, gain: gain * a, at, attack: 0.015 });
  }

  // A plucked string (Karplus-Strong), rendered once per pitch and cached.
  pluckBuffer(freq, t60, bright) {
    const key = `${freq.toFixed(1)}|${t60}|${bright.toFixed(2)}`;
    let buf = this.plucks.get(key);
    if (buf) return buf;
    if (this.plucks.size > 120) this.plucks.clear();
    const ctx = this.ctx, sr = ctx.sampleRate, len = Math.max(64, Math.floor(sr * Math.min(t60, 4) * 0.8));
    buf = ctx.createBuffer(1, len, sr);
    const y = buf.getChannelData(0);
    const period = sr / freq - 0.5, N = Math.max(2, Math.floor(period)), frac = period - N;
    const decay = Math.pow(0.001, 1 / (freq * t60));
    const a = 0.15 + bright * 0.85;
    let lp = 0, mean = 0;
    const exc = Math.min(N + 1, len);
    for (let i = 0; i < exc; i++) { lp += a * ((Math.random() * 2 - 1) - lp); y[i] = lp; mean += lp; }
    mean /= exc;
    for (let i = 0; i < exc; i++) y[i] -= mean;
    let prev = 0;
    for (let i = N + 1; i < len; i++) {
      const x = y[i - N] * (1 - frac) + y[i - N - 1] * frac;
      y[i] = decay * 0.5 * (x + prev); prev = x;
    }
    // soften the end so long notes never click
    const fade = Math.min(len, Math.floor(sr * 0.05));
    for (let i = 0; i < fade; i++) y[len - 1 - i] *= i / fade;
    this.plucks.set(key, buf);
    return buf;
  }
  pluck(freq, { gain = 0.2, at = 0, t60 = 3, bright = 0.5, pan = 0, bus = this.sfx, body = 0 } = {}) {
    const ctx = this.ctx, t = ctx.currentTime + this.base + at;
    const s = ctx.createBufferSource(); s.buffer = this.pluckBuffer(freq, t60, bright);
    const g = ctx.createGain(); g.gain.value = gain;
    let node = s;
    if (body) { const f = ctx.createBiquadFilter(); f.type = "peaking"; f.frequency.value = body; f.Q.value = 1.5; f.gain.value = 6; node.connect(f); node = f; }
    node.connect(g); this.out(g, bus, pan);
    s.start(t);
  }

  // A bowed string: noise rubbing a resonating delay line. Returns controls for long notes.
  bowed(freq, { gain = 0.05, attack = 2, dur = null, at = 0, bus = this.music, pan = 0, fb = 0.985, bright = 2200 } = {}) {
    const ctx = this.ctx, t = ctx.currentTime + this.base + at;
    const src = ctx.createBufferSource(); src.buffer = this.white; src.loop = true;
    const exc = ctx.createBiquadFilter(); exc.type = "bandpass"; exc.frequency.value = freq * 3; exc.Q.value = 0.6;
    const bowG = ctx.createGain(); bowG.gain.value = 0.25;
    // the bow pressure wavers a little, as a real bow does
    const lfo = ctx.createOscillator(), lfoG = ctx.createGain(); lfo.frequency.value = rnd(0.15, 0.35); lfoG.gain.value = 0.1; lfo.connect(lfoG).connect(bowG.gain);
    const sum = ctx.createGain();
    const delay = ctx.createDelay(1); delay.delayTime.value = 1 / freq;
    const vib = ctx.createOscillator(), vibG = ctx.createGain(); vib.frequency.value = rnd(4.6, 5.4); vibG.gain.value = 0.004 / freq; vib.connect(vibG).connect(delay.delayTime);
    // a one-pole lowpass: its gain never exceeds 1, so the loop stays stable
    const k = Math.exp(-2 * Math.PI * bright / ctx.sampleRate);
    const damp = ctx.createIIRFilter([1 - k], [1, -k]);
    const fbG = ctx.createGain(); fbG.gain.value = fb;
    src.connect(exc).connect(bowG).connect(sum);
    sum.connect(delay).connect(damp).connect(fbG).connect(sum);
    const body = ctx.createBiquadFilter(); body.type = "lowpass"; body.frequency.value = bright * 0.8;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + attack);
    sum.connect(body).connect(g); this.out(g, bus, pan);
    src.start(t); lfo.start(t); vib.start(t);
    const stop = (when, rel = 2) => {
      g.gain.cancelScheduledValues(when); g.gain.setTargetAtTime(0.0001, when, rel / 4);
      for (const n of [src, lfo, vib]) n.stop(when + rel + 0.5);
    };
    if (dur) stop(t + dur);
    return { gain: g, delay, stop, freq };
  }

  // A sung "ooh" or "aah": a buzzing source through vocal formants, a few voices together.
  sing(freq, { gain = 0.03, attack = 2.5, dur = 8, at = 0, vowel = "o", bus = this.music, voices = 3 } = {}) {
    const ctx = this.ctx, t = ctx.currentTime + this.base + at;
    const F = vowel === "a" ? [[730, 1], [1090, 0.5], [2440, 0.2]] : [[330, 1], [800, 0.35], [2300, 0.12]];
    const out = ctx.createGain(); out.gain.setValueAtTime(0.0001, t);
    out.gain.exponentialRampToValueAtTime(gain, t + attack); out.gain.setValueAtTime(gain, t + Math.max(attack, dur - 3)); out.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 3200;
    lp.connect(out); this.out(out, bus, rnd(-0.3, 0.3));
    for (let v = 0; v < voices; v++) {
      const o = ctx.createOscillator(); o.type = "sawtooth"; o.frequency.value = freq; o.detune.value = rnd(-9, 9);
      const vib = ctx.createOscillator(), vg = ctx.createGain(); vib.frequency.value = rnd(4.4, 5.6); vg.gain.value = rnd(8, 14);
      vib.connect(vg).connect(o.detune);
      const breath = ctx.createBufferSource(); breath.buffer = this.white; breath.loop = true;
      const bg = ctx.createGain(); bg.gain.value = 0.12;
      breath.connect(bg);
      for (const [f, a] of F) {
        const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = f * rnd(0.97, 1.03); bp.Q.value = f / 90;
        const fg = ctx.createGain(); fg.gain.value = a;
        o.connect(bp); bg.connect(bp); bp.connect(fg).connect(lp);
      }
      o.start(t); vib.start(t); breath.start(t, Math.random());
      o.stop(t + dur + 0.1); vib.stop(t + dur + 0.1); breath.stop(t + dur + 0.1);
    }
  }

  // A frame drum: skin thump and the slap of a hand.
  drum({ f = 62, gain = 0.3, at = 0, decay = 0.7, bus = this.music }) {
    this.tone({ f0: f * 1.5, f1: f, dur: decay, gain, at, bus });
    this.tone({ f0: f * 2.3, f1: f * 2.1, dur: decay * 0.4, gain: gain * 0.25, at, bus });
    this.noise({ type: "lowpass", f0: 600, dur: 0.05, gain: gain * 0.5, at, bus });
  }

  // ------------------------------------------------------------- music ----
  // Not a tune: a dark cave. Low strings that grind against each other, a choir far
  // away, a bell somewhere below, stones falling, water, and things breathing in the dark.
  startMusic() {
    const ctx = this.ctx;
    this.root = -24; // A2
    // the drone: a very low string, its octave, and a quiet tritone that never resolves
    this.drone = [
      this.bowed(hz(this.root - 24), { gain: 0.15, attack: 8, pan: -0.15, bright: 700 }),
      this.bowed(hz(this.root - 12), { gain: 0.065, attack: 10, pan: 0.2, bright: 1200, fb: 0.988 }),
      this.bowed(hz(this.root - 6), { gain: 0.016, attack: 16, pan: 0.4, bright: 1400 }),
    ];
    // strings a semitone apart, heard only when monsters are near: low growl and high scrape
    this.tension = this.bowed(hz(this.root - 11), { gain: 0.0001, attack: 1, pan: -0.4, fb: 0.98 });
    this.scrape = [this.bowed(hz(this.root + 25), { gain: 0.0001, attack: 1, pan: 0.5, bright: 5000, fb: 0.975 }),
      this.bowed(hz(this.root + 26), { gain: 0.0001, attack: 1, pan: -0.5, bright: 5000, fb: 0.975 })];
    // cave wind: a deep moving roar and a thin whistle through cracks
    const wind = (f, q, gain, rate, sweep) => {
      const w = ctx.createBufferSource(); w.buffer = this.brown; w.loop = true;
      const wf = ctx.createBiquadFilter(); wf.type = "bandpass"; wf.frequency.value = f; wf.Q.value = q;
      const wl = ctx.createOscillator(), wlg = ctx.createGain(); wl.frequency.value = rate; wlg.gain.value = sweep; wl.connect(wlg).connect(wf.frequency);
      const wg = ctx.createGain(); wg.gain.value = gain;
      const wa = ctx.createOscillator(), wag = ctx.createGain(); wa.frequency.value = rate * 0.7; wag.gain.value = gain * 0.8; wa.connect(wag).connect(wg.gain);
      w.connect(wf).connect(wg).connect(this.music);
      const t = ctx.currentTime + this.base; w.start(t); wl.start(t); wa.start(t);
    };
    wind(170, 0.9, 0.1, 0.05, 90);
    wind(900, 9, 0.012, 0.031, 350);
    const t = ctx.currentTime + this.base;
    this.nextSwell = t + 6; this.nextMotif = t + 3; this.nextDrip = t + 2; this.nextBeat = t + 1;
    this.nextToll = t + 14; this.nextRumble = t + 20; this.nextGrowl = t + 11; this.nextWhisper = t + 26;
    this.setRoot();
    if (!this.offline) this.timer = setInterval(() => this.tickMusic(), 120);
  }

  // The key sinks a little every couple of levels.
  setRoot() {
    if (!this.drone) return;
    this.root = -24 - Math.min(7, Math.floor((this.depth - 1) / 3));
    const t = this.ctx.currentTime;
    const set = (s, semi) => s.delay.delayTime.setTargetAtTime(1 / hz(semi), t, 2);
    set(this.drone[0], this.root - 24); set(this.drone[1], this.root - 12); set(this.drone[2], this.root - 6);
    set(this.tension, this.root - 11); set(this.scrape[0], this.root + 25); set(this.scrape[1], this.root + 26);
  }
  setDepth(depth, boss = false) {
    const changed = depth !== this.depth || boss !== this.boss;
    this.depth = depth; this.boss = boss;
    if (changed) this.setRoot();
  }
  setDanger(level) {
    this.danger = level;
    if (!this.tension) return;
    const t = this.ctx.currentTime;
    this.tension.gain.gain.setTargetAtTime(0.0001 + level * 0.06, t, 1.5);
    for (const s of this.scrape) s.gain.gain.setTargetAtTime(0.0001 + level * level * 0.012, t, 2);
  }

  // Something big breathing and growling far off.
  growl({ gain = 0.05, at = 0, pan = 0, f = 70 } = {}) {
    const ctx = this.ctx, t = ctx.currentTime + this.base + at, dur = rnd(1.4, 2.4);
    const o = ctx.createOscillator(); o.type = "sawtooth";
    o.frequency.setValueAtTime(f, t); o.frequency.linearRampToValueAtTime(f * 1.25, t + dur * 0.3); o.frequency.exponentialRampToValueAtTime(f * 0.7, t + dur);
    const rasp = ctx.createBufferSource(); rasp.buffer = this.white; rasp.loop = true;
    const rg = ctx.createGain(); rg.gain.value = 0.5;
    const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = rnd(320, 480); bp.Q.value = 2.5;
    const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 650;
    // the throat flutters
    const trem = ctx.createGain(); trem.gain.value = 0.6;
    const fl = ctx.createOscillator(), flg = ctx.createGain(); fl.frequency.value = rnd(14, 24); flg.gain.value = 0.4; fl.connect(flg).connect(trem.gain);
    const g = ctx.createGain(); this.env(g, t, dur * 0.35, dur * 0.65, gain);
    o.connect(bp); rasp.connect(rg).connect(bp); bp.connect(lp).connect(trem).connect(g); this.out(g, this.music, pan);
    for (const n of [o, rasp, fl]) { n.start(t); n.stop(t + dur + 0.1); }
  }
  // Breath that almost sounds like words.
  whisper({ gain = 0.018, at = 0, pan = 0 } = {}) {
    let a = at;
    for (let i = 0, n = 2 + Math.floor(rnd(0, 4)); i < n; i++) {
      const len = rnd(0.25, 0.7), f = rnd(1800, 4200);
      this.noise({ type: "bandpass", f0: f, f1: f * rnd(0.5, 1.6), q: rnd(3, 8), dur: len, attack: len * 0.4, gain: gain * rnd(0.6, 1), at: a, bus: this.music, pan });
      a += len + rnd(0.05, 0.35);
    }
  }

  tickMusic(now = null) {
    const ctx = this.ctx;
    if (now === null) { if (ctx.state !== "running") return; now = ctx.currentTime; }
    this.base = now - ctx.currentTime;
    const t = now, r = this.root, deep = this.boss || this.depth >= 12;
    // a choir far away holds a cluster that never settles
    if (t >= this.nextSwell) {
      const cl = pick(deep ? [[0, 1, 6], [0, 3, 6], [-1, 0, 6]] : [[0, 1], [0, 6], [0, 3, 6], [0, 1, 5]]);
      const len = rnd(12, 18);
      for (const n of cl) this.sing(hz(r + 12 + n), { gain: deep ? 0.03 : 0.022, attack: 5, dur: len, vowel: deep ? "a" : "o", voices: 2 });
      this.nextSwell = t + len + rnd(2, 9);
    }
    // the dread: two low notes a semitone apart, slow, like something stepping closer
    if (t >= this.nextMotif) {
      const up = Math.random() < 0.5, gap = rnd(1.4, 2.2);
      this.pluck(hz(r), { gain: 0.24, t60: 6, bright: 0.12, body: 110, bus: this.music, pan: -0.1 });
      this.pluck(hz(r + (up ? 1 : -1)), { gain: 0.2, t60: 6, bright: 0.12, body: 110, at: gap, bus: this.music, pan: 0.1 });
      if (Math.random() < 0.4) this.pluck(hz(r), { gain: 0.16, t60: 6, bright: 0.1, body: 110, at: gap * 2, bus: this.music });
      this.nextMotif = t + rnd(14, 26);
    }
    // a cracked bell tolling somewhere below
    if (t >= this.nextToll) {
      this.metal({ f: hz(r + 3) , dur: 7, gain: 0.035, partials: [1, 2.13, 2.97, 4.41, 5.6], bus: this.music, pan: rnd(-0.6, 0.6) });
      this.nextToll = t + rnd(28, 55);
    }
    // the rock settles: a low rumble and a trickle of stones
    if (t >= this.nextRumble) {
      this.noise({ type: "lowpass", f0: 70, f1: 140, q: 1, dur: rnd(3, 5), attack: 1.4, gain: 0.35, brown: true, bus: this.music, pan: rnd(-0.5, 0.5) });
      this.clicks({ n: 8 + Math.floor(rnd(0, 10)), dur: 1.5, f: 2200, q: 3, gain: 0.025, at: rnd(0.8, 2), bus: this.music });
      this.nextRumble = t + rnd(30, 60);
    }
    // something in the dark
    if (t >= this.nextGrowl) {
      this.growl({ gain: 0.04 + this.danger * 0.05 + (deep ? 0.02 : 0), pan: pick([-0.8, -0.5, 0.5, 0.8]), f: rnd(55, 85) });
      this.nextGrowl = t + rnd(18, 40) * (1 - this.danger * 0.4);
    }
    if (t >= this.nextWhisper) {
      this.whisper({ pan: pick([-0.9, 0.9]), gain: deep ? 0.024 : 0.016 });
      this.nextWhisper = t + rnd(35, 70);
    }
    // water dripping, with the cave answering
    if (t >= this.nextDrip) {
      const f = rnd(1100, 2400), pan = rnd(-0.8, 0.8);
      this.tone({ f0: f, f1: f * 0.5, dur: 0.08, gain: 0.045, bus: this.music, pan });
      this.tone({ f0: f, f1: f * 0.5, dur: 0.08, gain: 0.015, at: rnd(0.3, 0.5), bus: this.music, pan: -pan });
      this.nextDrip = t + rnd(2, 9);
    }
    // monsters near: your heart starts pounding, faster the closer they are
    if (this.danger > 0.3 && !this.boss && t >= this.nextBeat) {
      const g = 0.1 + this.danger * 0.16;
      this.drum({ f: 50, gain: g, decay: 0.45 }); this.drum({ f: 48, gain: g * 0.7, decay: 0.45, at: 0.26 });
      this.nextBeat = t + 1.5 - this.danger * 0.6;
    }
    // the Hollow King's lair
    if (this.boss && t >= this.nextBeat) {
      this.drum({ f: 46, gain: 0.32, decay: 0.5 }); this.drum({ f: 44, gain: 0.22, decay: 0.5, at: 0.26 });
      this.nextBeat = t + 1.1;
    }
  }

  // ----------------------------------------------------------- effects ----
  // opt.delay plays it a little later (e.g. when an arrow lands).
  play(name, opt = {}) {
    if (!this.ctx || this.muted || this.ctx.state === "closed" || (!this.offline && this.ctx.state !== "running")) return;
    const fn = SFX[name];
    if (!fn) return;
    this.base = opt.delay || 0;
    fn(this, opt);
    this.base = 0;
  }
}

// The sound of a blow landing, by weapon and by what it hits.
function impact(s, kind, body, heavy = 1) {
  switch (kind) {
    case "blade": // cut flesh: a wet slap and a slice
      s.noise({ f0: 2200, q: 0.8, dur: 0.06, gain: 0.22 * heavy });
      s.thud({ f: 95, dur: 0.12, gain: 0.3 * heavy });
      break;
    case "axe": // a chop
      s.thud({ f: 80, dur: 0.16, gain: 0.42 * heavy });
      s.noise({ f0: 900, q: 1.5, dur: 0.08, gain: 0.25 * heavy });
      break;
    case "spear": case "arrow": // a stab, a thunk
      s.noise({ f0: 1100, q: 3, dur: 0.035, gain: 0.25 * heavy });
      s.thud({ f: 120, dur: 0.1, gain: 0.3 * heavy });
      break;
    case "thrown":
      s.thud({ f: 110, dur: 0.12, gain: 0.3 * heavy });
      s.noise({ f0: 1600, q: 1, dur: 0.05, gain: 0.15 * heavy });
      break;
    case "blunt": // a heavy crunching thud
      s.thud({ f: 62, dur: 0.22, gain: 0.5 * heavy });
      s.clicks({ n: 5, dur: 0.05, f: 1400, gain: 0.12 * heavy, type: "lowpass", q: 1 });
      break;
    case "bite": // jaws: a snap and a tear
      s.clicks({ n: 2, dur: 0.05, f: 2600, q: 3, gain: 0.25 });
      s.noise({ f0: 1500, f1: 700, q: 1.5, dur: 0.12, gain: 0.15, at: 0.03 });
      s.thud({ f: 110, dur: 0.08, gain: 0.2 * heavy });
      break;
    case "claw": // a rake of claws
      for (let i = 0; i < 3; i++) s.noise({ f0: 3500, f1: 1800, q: 2, dur: 0.07, gain: 0.12, at: i * 0.035 });
      s.thud({ f: 100, dur: 0.08, gain: 0.2 * heavy });
      break;
    case "sting": s.noise({ f0: 4000, q: 4, dur: 0.03, gain: 0.25 }); s.thud({ f: 140, dur: 0.06, gain: 0.15 }); break;
    case "goo": s.squelch({ dur: 0.25, gain: 0.3 }); break;
    case "ghost": s.noise({ type: "lowpass", f0: 400, f1: 1400, q: 4, dur: 0.4, gain: 0.15, attack: 0.1 }); break;
    default: s.thud({ f: 90, dur: 0.12, gain: 0.35 * heavy }); // a fist
  }
  if (body === "bone") s.clicks({ n: 4, dur: 0.06, f: 2400, q: 4, gain: 0.18 });
  if (body === "stone") s.metal({ f: 700, dur: 0.12, gain: 0.08, partials: [1, 1.7, 2.9] });
  if (body === "chitin") s.clicks({ n: 4, dur: 0.05, f: 3200, q: 2, gain: 0.16 });
  if (body === "goo" && kind !== "goo") s.squelch({ dur: 0.18, gain: 0.2 });
}

const SFX = {
  // footsteps: a heel on stone, crunching gravel in corridors, a hollow knock in doorways
  step(s, { surface }) {
    if (surface === "gravel") s.clicks({ n: 9, dur: 0.07, f: 2000, q: 1, gain: 0.15, spread: 0.6, len: 0.006 });
    s.noise({ type: "lowpass", f0: surface === "wood" ? 500 : 900, q: surface === "wood" ? 4 : 1, dur: 0.05, gain: 0.09 });
    s.thud({ f: surface === "wood" ? 140 : 70, dur: 0.06, gain: 0.08 });
  },
  swing(s, { kind }) {
    switch (kind) {
      case "blade": s.swish({ f0: 900, f1: 3800, dur: 0.17, gain: 0.13, q: 2.5 }); break;
      case "axe": s.swish({ f0: 450, f1: 1700, dur: 0.24, gain: 0.16, q: 1.4 }); break;
      case "spear": s.swish({ f0: 900, f1: 2600, dur: 0.11, gain: 0.12, q: 2 }); break;
      case "blunt": s.swish({ f0: 260, f1: 900, dur: 0.28, gain: 0.2, q: 1.1 }); break;
      default: s.swish({ f0: 350, f1: 800, dur: 0.12, gain: 0.08, q: 1 });
    }
  },
  impact(s, { kind, body, heavy }) { impact(s, kind, body, heavy); },
  // a monster attacks: what you hear before it lands
  mattack(s, { n }) {
    const ms = monsterSound(n);
    switch (ms.style) {
      case "blade": case "axe": case "blunt": case "fist": SFX.swing(s, { kind: ms.style }); break;
      case "bite": s.noise({ f0: 900, f1: 500, q: 2, dur: 0.14, gain: ms.big ? 0.35 : 0.2 }); if (ms.big) s.noise({ type: "lowpass", f0: 300, q: 2, dur: 0.4, gain: 0.18, brown: true }); break; // a snarl
      case "sting": s.buzz({ f: 210, dur: 0.35, gain: 0.12 }); break;
      case "ghost": s.noise({ f0: 500, f1: 1500, q: 3, dur: 0.6, gain: 0.08, attack: 0.25 }); break;
      case "goo": s.squelch({ dur: 0.3, gain: 0.12 }); break;
      case "claw": s.swish({ f0: 600, f1: 1500, dur: 0.15, gain: 0.08, q: 1.5 }); break;
    }
  },
  // the hero is hit
  hurt(s, { n }) {
    const ms = n ? monsterSound(n) : { style: "fist" };
    impact(s, ms.style === "none" ? "fist" : ms.style, "flesh", ms.big ? 1.3 : 1);
    s.grunt({ gain: 0.13, at: 0.03 });
  },
  // a monster falls
  die(s, { n }) {
    const ms = monsterSound(n);
    s.thud({ f: ms.big ? 45 : 75, dur: ms.big ? 0.5 : 0.22, gain: ms.big ? 0.55 : 0.32, at: 0.12 });
    if (ms.big) s.noise({ type: "lowpass", f0: 200, dur: 1.2, gain: 0.25, brown: true, at: 0.12 });
    else s.noise({ type: "lowpass", f0: 700, dur: 0.15, gain: 0.12, at: 0.14 });
    if (ms.armed) { s.metal({ f: 1300, dur: 0.4, gain: 0.07, at: 0.2, pan: 0.2 }); s.metal({ f: 1100, dur: 0.3, gain: 0.05, at: 0.32 }); }
    if (ms.body === "bone") s.clicks({ n: 18, dur: 0.45, f: 2000, q: 3, gain: 0.16, at: 0.1, len: 0.008 });
    if (ms.body === "stone") s.clicks({ n: 14, dur: 0.6, f: 900, q: 1.5, gain: 0.2, at: 0.1, len: 0.012 });
    if (ms.body === "chitin") s.clicks({ n: 10, dur: 0.15, f: 3000, q: 2, gain: 0.15, at: 0.05 });
    if (ms.body === "goo") s.squelch({ dur: 0.45, gain: 0.3 });
    if (ms.body === "ghost") s.noise({ f0: 1500, f1: 300, q: 3, dur: 1.2, gain: 0.1, attack: 0.05 });
  },
  dead(s) {
    s.drum({ f: 45, gain: 0.5, decay: 2.5, bus: s.sfx });
    s.sing(hz(-36), { gain: 0.05, attack: 1.2, dur: 6, vowel: "a", bus: s.sfx, voices: 3 });
    s.sing(hz(-33), { gain: 0.04, attack: 1.5, dur: 6, vowel: "a", bus: s.sfx, voices: 2 });
    s.bowed(hz(-41), { gain: 0.09, attack: 1, dur: 5, bus: s.sfx });
  },
  won(s) {
    [0, 2, 4, 7, 9, 12, 14, 16, 19, 24].forEach((n, i) => s.pluck(hz(n - 5), { gain: 0.16, t60: 3, bright: 0.6, at: i * 0.07, pan: -0.4 + i * 0.09 }));
    for (const n of [0, 4, 7]) s.sing(hz(n - 17), { gain: 0.035, attack: 1, dur: 5, vowel: "a", bus: s.sfx });
  },
  gold(s) {
    for (let i = 0; i < 5; i++) s.metal({ f: rnd(2800, 4200), dur: 0.18, gain: 0.07, at: i * rnd(0.035, 0.07), partials: [1, 2.7, 5.1], pan: rnd(-0.3, 0.3) });
  },
  pickup(s) {
    s.noise({ f0: 2600, q: 0.8, dur: 0.06, gain: 0.18 });
    s.noise({ f0: 1800, q: 0.8, dur: 0.07, gain: 0.15, at: 0.07 });
  },
  equip(s, { cat }) {
    if (cat === "weapon") { // drawing steel
      s.noise({ f0: 3000, f1: 6500, q: 9, dur: 0.35, gain: 0.08, attack: 0.05 });
      s.metal({ f: 2400, dur: 0.6, gain: 0.03, at: 0.3 });
    } else if (cat === "armor") { // buckles, mail and leather
      s.clicks({ n: 22, dur: 0.35, f: 4200, q: 3, gain: 0.07 });
      s.creak({ f: 520, dur: 0.18, gain: 0.05, at: 0.1 });
      s.thud({ f: 120, dur: 0.08, gain: 0.12, at: 0.3 });
    } else s.metal({ f: 3200, dur: 0.35, gain: 0.04, partials: [1, 2.9] }); // a ring or amulet
  },
  unequip(s) { s.clicks({ n: 8, dur: 0.15, f: 3500, q: 2, gain: 0.06 }); s.noise({ f0: 2000, q: 0.8, dur: 0.08, gain: 0.06 }); },
  drop(s, { cat }) {
    if (cat === "weapon" || cat === "armor") { s.metal({ f: 900, dur: 0.25, gain: 0.07, partials: [1, 2.1, 3.7] }); s.clicks({ n: 3, dur: 0.15, f: 2000, gain: 0.08, at: 0.05 }); }
    else if (cat === "potion") s.metal({ f: 2600, dur: 0.15, gain: 0.04, partials: [1, 2.4] });
    s.thud({ f: 120, dur: 0.07, gain: 0.12 });
  },
  potion(s) { // a cork, then a few gulps
    s.tone({ f0: 700, f1: 300, dur: 0.035, gain: 0.15 });
    s.noise({ f0: 2000, q: 1, dur: 0.015, gain: 0.15 });
    for (let i = 0; i < 3; i++) s.noise({ f0: rnd(500, 650), f1: 260, q: 8, dur: 0.13, gain: 0.6, at: 0.3 + i * 0.22, attack: 0.02 });
  },
  scroll(s) { // unrolling parchment, then a faint shimmer of magic
    s.clicks({ n: 26, dur: 0.45, f: 3800, q: 1, gain: 0.16, len: 0.006 });
    [0, 7, 12, 19].forEach((n, i) => s.pluck(hz(n + 12), { gain: 0.05, t60: 2.5, bright: 0.7, at: 0.45 + i * 0.08, pan: rnd(-0.4, 0.4) }));
  },
  eat(s) { for (let i = 0; i < 4; i++) { s.clicks({ n: 6, dur: 0.06, f: 1600, q: 1, gain: 0.1, at: i * 0.2, type: "lowpass" }); s.thud({ f: 150, dur: 0.05, gain: 0.06, at: i * 0.2 }); } },
  identify(s) { s.pluck(hz(12), { gain: 0.1, t60: 2.5, bright: 0.6 }); s.pluck(hz(19), { gain: 0.1, t60: 3, bright: 0.6, at: 0.15 }); },
  heal(s) { [0, 4, 7, 12, 16].forEach((n, i) => s.pluck(hz(n), { gain: 0.08, t60: 3, bright: 0.5, at: i * 0.06, pan: -0.3 + i * 0.15 })); },
  levelup(s) { [0, 2, 4, 5, 7, 9, 11, 12, 16, 19].forEach((n, i) => s.pluck(hz(n - 2), { gain: 0.12, t60: 2.5, bright: 0.65, at: i * 0.05, pan: -0.4 + i * 0.09 })); },
  throw(s, { kind, fired, flight = 0.3 }) {
    if (fired) { // a bowstring's twang and an arrow's hiss
      s.pluck(rnd(92, 104), { gain: 0.5, t60: 0.35, bright: 0.95 });
      s.noise({ f0: 1800, q: 1, dur: 0.02, gain: 0.25 });
      s.noise({ f0: 3200, f1: 2200, q: 4, dur: flight, gain: 0.05, attack: 0.02 });
    } else if (kind === "potion") s.swish({ f0: 400, f1: 900, dur: 0.25, gain: 0.08 });
    else { // a spinning blade whirrs
      for (let i = 0; i * 0.06 < flight; i++) s.swish({ f0: 700, f1: 1600, dur: 0.06, gain: 0.2, at: i * 0.06 });
    }
  },
  // an arrow or blade clatters on the stone floor
  clatter(s, { kind }) {
    if (kind === "arrow") { s.noise({ f0: 2500, q: 2, dur: 0.025, gain: 0.4 }); s.clicks({ n: 4, dur: 0.2, f: 1800, q: 2, gain: 0.3, at: 0.03, len: 0.008 }); }
    else { s.metal({ f: 1500, dur: 0.3, gain: 0.12, partials: [1, 2.3, 4.1] }); s.clicks({ n: 3, dur: 0.2, f: 2200, gain: 0.25, at: 0.06, len: 0.008 }); }
  },
  shatter(s) {
    s.noise({ type: "highpass", f0: 3000, dur: 0.18, gain: 0.25 });
    s.clicks({ n: 16, dur: 0.3, f: 5000, q: 3, gain: 0.08 });
    for (let i = 0; i < 7; i++) s.tone({ f0: rnd(3000, 7000), dur: rnd(0.05, 0.25), gain: 0.025, at: rnd(0, 0.12) });
    s.noise({ type: "lowpass", f0: 900, q: 6, dur: 0.25, gain: 0.08, at: 0.05 }); // the splash
  },
  zap(s, { kind }) {
    switch (kind) {
      case "fire": // a roar of flame with crackling
        s.noise({ type: "lowpass", f0: 250, f1: 1800, q: 1, dur: 0.8, gain: 0.45, attack: 0.12, brown: true });
        s.noise({ f0: 600, f1: 1200, q: 0.6, dur: 0.7, gain: 0.15, attack: 0.1 });
        s.clicks({ n: 25, dur: 0.9, f: 2500, q: 1, gain: 0.1 });
        break;
      case "cold": // ice cracking and a cold hiss
        s.noise({ type: "highpass", f0: 4500, dur: 0.6, gain: 0.1, attack: 0.08 });
        s.clicks({ n: 30, dur: 0.6, f: 4500, q: 4, gain: 0.08 });
        for (let i = 0; i < 4; i++) s.metal({ f: rnd(2500, 4000), dur: 0.2, gain: 0.025, at: rnd(0, 0.5), partials: [1, 2.6] });
        break;
      case "lightning": // a crack and rolling thunder
        s.noise({ type: "highpass", f0: 1500, dur: 0.05, gain: 0.5 });
        s.clicks({ n: 10, dur: 0.15, f: 3000, q: 1, gain: 0.25 });
        s.noise({ type: "lowpass", f0: 180, dur: 1.8, gain: 0.5, attack: 0.05, brown: true, at: 0.05 });
        break;
      case "sleep": // a soft, sinking sigh
        s.noise({ f0: 1200, f1: 400, q: 2, dur: 1, gain: 0.08, attack: 0.3 });
        [12, 7, 3, 0].forEach((n, i) => s.pluck(hz(n + 12), { gain: 0.05, t60: 2, bright: 0.4, at: i * 0.12 }));
        break;
      case "dig": // grinding rock and falling stones
        s.noise({ type: "lowpass", f0: 280, dur: 0.8, gain: 0.45, brown: true, attack: 0.05 });
        s.clicks({ n: 22, dur: 0.8, f: 900, q: 1.5, gain: 0.18, len: 0.012 });
        break;
      case "teleport": SFX.teleport(s); break;
      case "slow": s.noise({ f0: 2500, f1: 300, q: 3, dur: 0.6, gain: 0.1, attack: 0.05 }); break;
      default: // a magic missile: a rushing shove of force
        s.noise({ f0: 600, f1: 2500, q: 2, dur: 0.3, gain: 0.2, attack: 0.05 });
        s.thud({ f: 70, dur: 0.2, gain: 0.3, at: 0.25 });
    }
  },
  teleport(s) {
    s.noise({ f0: 300, f1: 4500, q: 3, dur: 0.5, gain: 0.12, attack: 0.2 });
    [0, 5, 10, 15, 20].forEach((n, i) => s.pluck(hz(n + 7), { gain: 0.08, t60: 1.5, bright: 0.7, at: 0.1 + i * 0.05 }));
  },
  magic(s) {
    s.noise({ f0: 1500, f1: 4000, q: 3, dur: 0.6, gain: 0.12, attack: 0.2 });
    [0, 7, 12, 16].forEach((n, i) => s.pluck(hz(n + 12), { gain: 0.1, t60: 2, bright: 0.6, at: i * 0.07, pan: rnd(-0.4, 0.4) }));
  },
  boom(s) {
    s.noise({ type: "highpass", f0: 800, dur: 0.06, gain: 0.4 });
    s.noise({ type: "lowpass", f0: 350, f1: 60, dur: 1.6, gain: 0.8, brown: true });
    s.thud({ f: 40, dur: 0.6, gain: 0.6 });
    s.clicks({ n: 30, dur: 1.2, f: 1200, q: 1.2, gain: 0.15, at: 0.2, len: 0.01 });
  },
  trap(s, { kind }) {
    switch (kind) {
      case "land mine": return SFX.boom(s);
      case "fire trap": return SFX.zap(s, { kind: "fire" });
      case "teleport trap": return SFX.teleport(s);
      case "magic trap": return SFX.magic(s);
      case "sleeping gas trap": s.noise({ type: "highpass", f0: 2200, dur: 1.4, gain: 0.12, attack: 0.08 }); s.clicks({ n: 2, dur: 0.05, f: 1500, q: 4, gain: 0.2 }); return;
      case "squeaky board": s.creak({ f: 820, dur: 0.4, rate0: 25, rate1: 120, gain: 0.18, q: 14 }); return;
      case "pit": case "trap door": // boards give way, a fall, a thump, dust and pebbles
        s.creak({ f: 400, dur: 0.15, rate0: 60, rate1: 140, gain: 0.12 });
        s.noise({ type: "lowpass", f0: 900, f1: 300, dur: 0.45, gain: 0.08, at: 0.1 });
        s.thud({ f: 55, dur: 0.3, gain: 0.55, at: 0.5 });
        s.clicks({ n: 12, dur: 0.6, f: 1100, q: 1.5, gain: 0.1, at: 0.55, len: 0.01 });
        s.grunt({ gain: 0.12, at: 0.55 });
        return;
      case "bear trap": // heavy iron jaws
        s.noise({ f0: 2000, q: 2, dur: 0.02, gain: 0.3 });
        s.metal({ f: 520, dur: 0.6, gain: 0.12, partials: [1, 2.2, 3.9, 5.6] });
        s.thud({ f: 90, dur: 0.12, gain: 0.3 });
        s.grunt({ gain: 0.12, at: 0.08 });
        return;
      default: // arrow and dart traps: a click, a twang, a hiss
        s.noise({ f0: 2200, q: 4, dur: 0.015, gain: 0.25 });
        s.pluck(rnd(140, 170), { gain: 0.35, t60: 0.3, bright: 0.9, at: 0.05 });
        s.noise({ f0: 3200, f1: 2200, q: 4, dur: 0.18, gain: 0.06, at: 0.06 });
    }
  },
  // wooden doors: creaking hinges, a latch, a heavy boot
  door(s, { kind }) {
    switch (kind) {
      case "open": s.noise({ f0: 1800, q: 4, dur: 0.02, gain: 0.25 }); s.creak({ f: 520, dur: 0.5, rate0: 18, rate1: 50, gain: 0.08, at: 0.05 }); break;
      case "close": s.creak({ f: 480, dur: 0.25, rate0: 30, rate1: 60, gain: 0.06 }); s.thud({ f: 90, dur: 0.15, gain: 0.35, at: 0.25 }); s.noise({ f0: 1600, q: 3, dur: 0.02, gain: 0.2, at: 0.27 }); break;
      case "stuck": s.thud({ f: 110, dur: 0.1, gain: 0.25 }); s.noise({ f0: 1500, q: 4, dur: 0.02, gain: 0.15 }); break;
      case "kick": s.thud({ f: 75, dur: 0.2, gain: 0.55 }); s.noise({ type: "lowpass", f0: 900, dur: 0.12, gain: 0.25 }); break;
      case "break": s.thud({ f: 65, dur: 0.3, gain: 0.6 }); s.clicks({ n: 18, dur: 0.4, f: 1100, q: 1.5, gain: 0.2, len: 0.01 }); s.noise({ type: "lowpass", f0: 1200, f1: 300, dur: 0.4, gain: 0.25 }); break;
      case "lock": case "unlock": s.metal({ f: 1700, dur: 0.15, gain: 0.08, partials: [1, 2.4] }); s.noise({ f0: 2500, q: 3, dur: 0.02, gain: 0.2, at: 0.08 }); break;
    }
  },
  found(s) { s.pluck(hz(-2), { gain: 0.12, t60: 2.5, bright: 0.5 }); s.pluck(hz(-7), { gain: 0.12, t60: 3, bright: 0.5, at: 0.2 }); },
  descend(s) {
    for (let i = 0; i < 6; i++) { s.noise({ type: "lowpass", f0: 900, dur: 0.05, gain: 0.1 * (1 - i * 0.12), at: i * 0.22 }); s.thud({ f: 70, dur: 0.06, gain: 0.08 * (1 - i * 0.12), at: i * 0.22 }); }
    s.noise({ type: "lowpass", f0: 160, dur: 2, gain: 0.15, attack: 0.6, brown: true });
  },
};
