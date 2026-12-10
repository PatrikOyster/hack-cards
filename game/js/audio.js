// All sound is made on the fly with the Web Audio API: no sound files.
// Ambient music (drones, slow minor chords, distant bells, dripping water)
// darkens with depth; short synthesized effects follow what happens.

const A4 = 440;
const hz = (semi) => A4 * Math.pow(2, semi / 12); // semitones from A4

export class Sound {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.depth = 1;
    this.boss = false;
    this.danger = 0;
  }

  // Must be called from a user gesture (click / key press).
  start() {
    if (this.ctx) { this.ctx.resume?.(); return; }
    let ctx;
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18; comp.ratio.value = 4;
    comp.connect(ctx.destination);
    this.master = ctx.createGain(); this.master.gain.value = this.muted ? 0 : 0.9; this.master.connect(comp);
    this.reverb = ctx.createConvolver(); this.reverb.buffer = this.impulse(3.8, 2.2);
    this.revGain = ctx.createGain(); this.revGain.gain.value = 0.9;
    this.reverb.connect(this.revGain).connect(this.master);
    this.music = ctx.createGain(); this.music.gain.value = 0.32; this.music.connect(this.master);
    this.musicRev = ctx.createGain(); this.musicRev.gain.value = 0.55; this.music.connect(this.musicRev).connect(this.reverb);
    this.sfx = ctx.createGain(); this.sfx.gain.value = 0.75; this.sfx.connect(this.master);
    this.sfxRev = ctx.createGain(); this.sfxRev.gain.value = 0.18; this.sfx.connect(this.sfxRev).connect(this.reverb);
    this.noiseBuf = this.makeNoise(2);
    this.startMusic();
  }

  setMuted(m) {
    this.muted = m;
    if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.9, this.ctx.currentTime, 0.1);
  }

  // ---------------------------------------------------------- building ----
  impulse(seconds, decay) {
    const ctx = this.ctx, len = Math.floor(ctx.sampleRate * seconds), buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return buf;
  }
  makeNoise(seconds) {
    const ctx = this.ctx, len = Math.floor(ctx.sampleRate * seconds), buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }
  env(g, t, attack, hold, release, peak) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.setValueAtTime(peak, t + attack + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + hold + release);
  }
  // A tone: type, f0 -> f1 over dur, gain, to bus. Returns stop time.
  tone({ type = "sine", f0 = 440, f1 = null, dur = 0.2, gain = 0.2, attack = 0.005, at = 0, bus = this.sfx, detune = 0, filter = null }) {
    const ctx = this.ctx, t = ctx.currentTime + at;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.detune.value = detune;
    if (f1) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    this.env(g, t, attack, 0, Math.max(0.01, dur - attack), gain);
    let node = o;
    if (filter) { const f = ctx.createBiquadFilter(); f.type = filter.type || "lowpass"; f.frequency.value = filter.f; f.Q.value = filter.q || 0.7; node.connect(f); node = f; }
    node.connect(g).connect(bus);
    o.start(t); o.stop(t + dur + 0.05);
    return t + dur;
  }
  // Filtered noise: type, f0 -> f1, q, dur, gain.
  noise({ type = "bandpass", f0 = 1000, f1 = null, q = 1, dur = 0.15, gain = 0.2, attack = 0.005, at = 0, bus = this.sfx }) {
    const ctx = this.ctx, t = ctx.currentTime + at;
    const s = ctx.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t);
    if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ctx.createGain(); this.env(g, t, attack, 0, Math.max(0.01, dur - attack), gain);
    s.connect(f).connect(g).connect(bus);
    s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.05);
  }
  // A struck bell / metal: inharmonic partials.
  bell(f, { gain = 0.12, dur = 2.5, at = 0, bus = this.sfx, partials = [1, 2.76, 5.4, 8.93] } = {}) {
    partials.forEach((p, i) => this.tone({ f0: f * p, dur: dur / (1 + i * 0.7), gain: gain / (1 + i * 1.3), at, bus, attack: 0.002 }));
  }

  // ------------------------------------------------------------- music ----
  startMusic() {
    const ctx = this.ctx;
    // the drone: two detuned saws and a sub, through a slowly breathing lowpass
    this.droneFilter = ctx.createBiquadFilter(); this.droneFilter.type = "lowpass"; this.droneFilter.frequency.value = 320; this.droneFilter.Q.value = 3;
    this.droneGain = ctx.createGain(); this.droneGain.gain.value = 0;
    this.droneGain.gain.setTargetAtTime(0.16, ctx.currentTime, 3);
    this.droneFilter.connect(this.droneGain).connect(this.music);
    this.drone = [-0.08, 0.08, 0].map((det, i) => {
      const o = ctx.createOscillator(); o.type = i < 2 ? "sawtooth" : "sine";
      o.detune.value = det * 100; o.connect(this.droneFilter); o.start(); return o;
    });
    const lfo = ctx.createOscillator(), lfoG = ctx.createGain();
    lfo.frequency.value = 0.05; lfoG.gain.value = 160; lfo.connect(lfoG).connect(this.droneFilter.frequency); lfo.start();
    // a dissonant fifth that swells in when monsters are near
    this.tension = ctx.createOscillator(); this.tension.type = "sawtooth";
    this.tensionGain = ctx.createGain(); this.tensionGain.gain.value = 0;
    const tf = ctx.createBiquadFilter(); tf.type = "lowpass"; tf.frequency.value = 500;
    const trem = ctx.createOscillator(), tremG = ctx.createGain(); trem.frequency.value = 5.5; tremG.gain.value = 0.5;
    const tremAmp = ctx.createGain(); tremAmp.gain.value = 0.5; trem.connect(tremG).connect(tremAmp.gain); trem.start();
    this.tension.connect(tf).connect(tremAmp).connect(this.tensionGain).connect(this.music); this.tension.start();
    // cave wind
    const w = ctx.createBufferSource(); w.buffer = this.noiseBuf; w.loop = true;
    const wf = ctx.createBiquadFilter(); wf.type = "bandpass"; wf.frequency.value = 380; wf.Q.value = 0.8;
    const wl = ctx.createOscillator(), wlg = ctx.createGain(); wl.frequency.value = 0.07; wlg.gain.value = 220; wl.connect(wlg).connect(wf.frequency); wl.start();
    const wg = ctx.createGain(); wg.gain.value = 0.035; w.connect(wf).connect(wg).connect(this.music); w.start();
    this.setRoot();
    this.nextChord = ctx.currentTime + 1; this.nextBell = ctx.currentTime + 4; this.nextDrip = ctx.currentTime + 2; this.nextBeat = ctx.currentTime + 1;
    this.chordStep = 0;
    this.timer = setInterval(() => this.tickMusic(), 200);
  }

  // The key sinks a little every few levels; the last level is phrygian.
  setRoot() {
    if (!this.ctx) return;
    this.root = -36 - Math.min(5, Math.floor((this.depth - 1) / 2)); // semitones from A4: starts at A1
    const t = this.ctx.currentTime;
    this.drone.forEach((o, i) => o.frequency.setTargetAtTime(hz(this.root + (i === 2 ? -12 : 0)), t, 1.5));
    this.tension.frequency.setTargetAtTime(hz(this.root + 6), t, 1);
  }
  setDepth(depth, boss = false) {
    const changed = depth !== this.depth || boss !== this.boss;
    this.depth = depth; this.boss = boss;
    if (changed && this.ctx) { this.setRoot(); this.chordStep = 0; }
  }
  setDanger(level) {
    this.danger = level;
    if (this.ctx) this.tensionGain.gain.setTargetAtTime(level * 0.05, this.ctx.currentTime, 1.2);
  }

  tickMusic() {
    const ctx = this.ctx, t = ctx.currentTime;
    if (ctx.state !== "running") return;
    // slow pad chords: i - VI - iv - v (aeolian), deeper: i - bII - i - vii (phrygian)
    if (t >= this.nextChord) {
      const deep = this.boss || this.depth >= 8;
      const prog = deep ? [[0, 3, 7], [1, 5, 8], [0, 3, 7], [-2, 2, 5]] : [[0, 3, 7], [-4, 0, 3], [-7, -4, 0], [-5, -2, 2]];
      const chord = prog[this.chordStep++ % prog.length];
      const len = deep ? 7 : 9;
      for (const n of chord) {
        for (const det of [-6, 6]) this.tone({ type: "sawtooth", f0: hz(this.root + 24 + n), dur: len + 2, gain: 0.025, attack: 3, bus: this.music, detune: det, filter: { f: 700 + this.danger * 500 } });
      }
      this.tone({ type: "sine", f0: hz(this.root + 12 + chord[0]), dur: len + 1, gain: 0.05, attack: 2.5, bus: this.music });
      this.nextChord = t + len;
    }
    // distant bells from the minor pentatonic
    if (t >= this.nextBell) {
      const scale = [0, 3, 5, 7, 10, 12, 15];
      const n = scale[Math.floor(Math.random() * scale.length)];
      this.bell(hz(this.root + 48 + n), { gain: 0.035, dur: 4, bus: this.music, partials: [1, 2.0, 3.01, 4.2] });
      if (Math.random() < 0.4) this.bell(hz(this.root + 48 + scale[Math.floor(Math.random() * scale.length)]), { gain: 0.025, dur: 4, at: 0.6, bus: this.music, partials: [1, 2.0, 3.01] });
      this.nextBell = t + 5 + Math.random() * 9;
    }
    // water dripping somewhere in the dark
    if (t >= this.nextDrip) {
      const f = 1400 + Math.random() * 1600;
      this.tone({ f0: f, f1: f * 0.45, dur: 0.12, gain: 0.04, bus: this.music });
      if (Math.random() < 0.3) this.tone({ f0: f * 1.2, f1: f * 0.5, dur: 0.1, gain: 0.025, at: 0.35, bus: this.music });
      this.nextDrip = t + 2.5 + Math.random() * 8;
    }
    // the Hollow King's lair has a heartbeat
    if (this.boss && t >= this.nextBeat) {
      for (const at of [0, 0.28]) this.tone({ f0: 62, f1: 38, dur: 0.25, gain: at ? 0.2 : 0.28, at, bus: this.music });
      this.nextBeat = t + 1.4;
    }
  }

  // ----------------------------------------------------------- effects ----
  play(name, opt = {}) {
    if (!this.ctx || this.muted || this.ctx.state !== "running") return;
    const fn = SFX[name];
    if (fn) fn(this, opt);
  }
}

const rnd = (a, b) => a + Math.random() * (b - a);

const SFX = {
  step(s) { s.noise({ type: "lowpass", f0: rnd(260, 380), dur: 0.06, gain: 0.07, q: 2 }); },
  swing(s) { s.noise({ f0: 600, f1: 2600, q: 1.5, dur: 0.14, gain: 0.12 }); },
  miss(s) { s.noise({ f0: 1400, f1: 3500, q: 2, dur: 0.12, gain: 0.07 }); },
  hit(s) {
    s.tone({ f0: 170, f1: 55, dur: 0.12, gain: 0.35 });
    s.noise({ type: "lowpass", f0: 1500, f1: 300, dur: 0.1, gain: 0.25 });
  },
  hurt(s) {
    s.tone({ f0: 110, f1: 45, dur: 0.18, gain: 0.45 });
    s.tone({ type: "sawtooth", f0: rnd(150, 180), f1: 90, dur: 0.22, gain: 0.08, filter: { f: 700 } });
    s.noise({ type: "lowpass", f0: 900, dur: 0.12, gain: 0.25 });
  },
  die(s) {
    s.tone({ type: "sawtooth", f0: rnd(180, 240), f1: 45, dur: 0.5, gain: 0.12, filter: { f: 800 } });
    s.tone({ f0: 90, f1: 40, dur: 0.3, gain: 0.3, at: 0.05 });
  },
  dead(s) {
    s.bell(65, { gain: 0.35, dur: 6 });
    for (const n of [0, 1, 6]) s.tone({ type: "sawtooth", f0: hz(-36 + n), dur: 4, gain: 0.05, attack: 1, filter: { f: 500 } });
  },
  won(s) { [0, 4, 7, 12, 16, 19, 24].forEach((n, i) => s.bell(hz(n), { gain: 0.08, dur: 2.5, at: i * 0.12 })); },
  gold(s) { for (let i = 0; i < 4; i++) s.tone({ f0: rnd(2200, 3600), dur: 0.12, gain: 0.07, at: i * rnd(0.04, 0.08) }); },
  pickup(s) {
    s.noise({ type: "highpass", f0: 2500, dur: 0.08, gain: 0.08 });
    s.tone({ f0: 900, f1: 1300, dur: 0.07, gain: 0.05, at: 0.03 });
  },
  equip(s) {
    for (const f of [480, 1130, 1790, 2650]) s.tone({ f0: f * rnd(0.97, 1.03), dur: 0.35, gain: 0.06 });
    s.noise({ f0: 2500, q: 0.8, dur: 0.06, gain: 0.15 });
  },
  unequip(s) { for (const f of [620, 1450]) s.tone({ f0: f, dur: 0.2, gain: 0.05 }); s.noise({ type: "highpass", f0: 2000, dur: 0.07, gain: 0.08 }); },
  drop(s) { s.tone({ f0: 140, f1: 70, dur: 0.1, gain: 0.25 }); s.noise({ type: "lowpass", f0: 800, dur: 0.08, gain: 0.12 }); },
  potion(s) { for (let i = 0; i < 3; i++) s.tone({ f0: rnd(260, 340), f1: rnd(500, 650), dur: 0.09, gain: 0.18, at: i * 0.16 }); },
  scroll(s) {
    for (let i = 0; i < 4; i++) s.noise({ f0: rnd(2500, 4500), q: 1.5, dur: 0.05, gain: 0.08, at: i * 0.05 });
    s.tone({ f0: 900, f1: 2400, dur: 0.6, gain: 0.04, at: 0.2, attack: 0.2 });
    s.tone({ f0: 1350, f1: 3600, dur: 0.6, gain: 0.025, at: 0.25, attack: 0.2 });
  },
  eat(s) { for (let i = 0; i < 4; i++) s.noise({ type: "lowpass", f0: rnd(1200, 2200), dur: 0.06, gain: 0.18, at: i * 0.13 }); },
  identify(s) { s.bell(hz(19), { gain: 0.06, dur: 1.2 }); s.bell(hz(26), { gain: 0.05, dur: 1.4, at: 0.12 }); },
  heal(s) { [0, 4, 7, 12].forEach((n, i) => s.tone({ f0: hz(7 + n), dur: 0.5, gain: 0.05, at: i * 0.07, attack: 0.03 })); },
  levelup(s) { [0, 4, 7, 12, 7, 12, 16].forEach((n, i) => s.bell(hz(n + 3), { gain: 0.06, dur: 1.2, at: i * 0.09, partials: [1, 2, 3] })); },
  throw(s) { s.noise({ f0: 500, f1: 1800, q: 2, dur: 0.22, gain: 0.1 }); },
  shatter(s) {
    s.noise({ type: "highpass", f0: 3500, dur: 0.25, gain: 0.25 });
    for (let i = 0; i < 6; i++) s.tone({ f0: rnd(2800, 6500), dur: rnd(0.1, 0.35), gain: 0.04, at: rnd(0, 0.08) });
  },
  zap(s, { kind }) {
    switch (kind) {
      case "fire": s.noise({ type: "lowpass", f0: 400, f1: 1800, dur: 0.6, gain: 0.35, attack: 0.08 }); s.tone({ type: "sawtooth", f0: 90, f1: 60, dur: 0.6, gain: 0.08, filter: { f: 400 } }); break;
      case "cold": s.noise({ type: "highpass", f0: 5000, dur: 0.5, gain: 0.12, attack: 0.05 }); for (let i = 0; i < 5; i++) s.tone({ f0: rnd(2000, 4000), dur: 0.4, gain: 0.04, at: i * 0.06 }); break;
      case "lightning": for (let i = 0; i < 8; i++) s.noise({ type: "highpass", f0: rnd(1500, 4000), dur: 0.04, gain: 0.3, at: i * rnd(0.02, 0.06) }); s.tone({ f0: 60, f1: 30, dur: 0.5, gain: 0.3, at: 0.1 }); break;
      case "sleep": s.tone({ f0: 900, f1: 300, dur: 0.7, gain: 0.07, attack: 0.1 }); s.tone({ f0: 1200, f1: 400, dur: 0.7, gain: 0.04, attack: 0.1, detune: 20 }); break;
      case "dig": s.noise({ type: "lowpass", f0: 300, dur: 0.6, gain: 0.35 }); s.tone({ type: "square", f0: 55, dur: 0.5, gain: 0.06, filter: { f: 300 } }); break;
      case "teleport": case "slow": s.tone({ f0: kind === "slow" ? 800 : 300, f1: kind === "slow" ? 200 : 1800, dur: 0.45, gain: 0.07 }); break;
      default: s.tone({ type: "square", f0: 1400, f1: 180, dur: 0.3, gain: 0.07, filter: { f: 2500 } }); s.tone({ f0: 2100, f1: 300, dur: 0.3, gain: 0.05 });
    }
  },
  teleport(s) { s.tone({ f0: 200, f1: 2200, dur: 0.5, gain: 0.08 }); s.noise({ f0: 800, f1: 6000, q: 3, dur: 0.5, gain: 0.06 }); },
  magic(s) { s.tone({ f0: 600, f1: 1800, dur: 0.5, gain: 0.05, attack: 0.1 }); s.noise({ f0: 3000, q: 4, dur: 0.4, gain: 0.04 }); },
  boom(s) { s.noise({ type: "lowpass", f0: 600, f1: 80, dur: 0.9, gain: 0.6 }); s.tone({ f0: 70, f1: 30, dur: 0.8, gain: 0.5 }); },
  trap(s, { kind }) {
    if (kind === "land mine") return SFX.boom(s);
    if (kind === "fire trap") return SFX.zap(s, { kind: "fire" });
    if (kind === "teleport trap") return SFX.teleport(s);
    if (kind === "sleeping gas trap") { s.noise({ type: "highpass", f0: 1800, dur: 1.2, gain: 0.12, attack: 0.1 }); return; }
    if (kind === "trap door" || kind === "pit") { s.tone({ f0: 500, f1: 80, dur: 0.6, gain: 0.1 }); s.tone({ f0: 90, f1: 40, dur: 0.2, gain: 0.35, at: 0.55 }); return; }
    if (kind === "squeaky board") { s.tone({ type: "sawtooth", f0: 700, f1: 950, dur: 0.25, gain: 0.06, filter: { type: "bandpass", f: 900, q: 4 } }); return; }
    if (kind === "magic trap") return SFX.magic(s);
    // arrow, dart, bear trap: a sharp mechanical snap
    s.noise({ type: "highpass", f0: 2500, dur: 0.04, gain: 0.35 });
    for (const f of [900, 2100]) s.tone({ f0: f, dur: 0.15, gain: 0.06 });
    if (kind !== "bear trap") s.noise({ f0: 1200, f1: 3000, q: 3, dur: 0.15, gain: 0.08, at: 0.03 });
  },
  found(s) { s.tone({ f0: hz(14), dur: 0.25, gain: 0.05 }); s.tone({ f0: hz(10), dur: 0.35, gain: 0.05, at: 0.12 }); },
  descend(s) {
    for (let i = 0; i < 5; i++) s.noise({ type: "lowpass", f0: rnd(300, 500), dur: 0.08, gain: 0.12, at: i * 0.16 });
    s.noise({ type: "lowpass", f0: 200, dur: 1.4, gain: 0.15, attack: 0.4 });
  },
};
