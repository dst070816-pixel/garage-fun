// garage.fun audio: physically-inspired engine (AudioWorklet), suspension/tyre/gearbox
// foley, wind tunnel, and a look-ahead music sequencer (two playlists) with a proper mix bus.
import { EngineSynth, registerEngine } from './engine-worklet.js?v=3';
import { JERSEY_TRACKS, playJerseyStep } from './jersey-club.js?v=1';
import { VOICES, exhaustResponse, renderTurboRelease } from './engine-voices.js?v=1';

const DNB_TRACKS = [
  {
    name: 'Moonlight Burnout (Liquid)',
    bpm: 172,
    bass: [43.65, 43.65, 34.65, 38.89], // F1, F1, C#1, D#1
    chords: [
      [174.61, 207.65, 261.63, 311.13], // Fm7
      [138.59, 174.61, 207.65, 261.63], // Dbmaj7
      [155.56, 196.00, 233.08, 293.66], // Ebmaj7
      [130.81, 155.56, 196.00, 233.08], // Cm7
    ],
    kickPatternA: [0, 10],
    kickPatternB: [0, 7, 10],
    bassSteps: [0, 6, 12],
    style: 'liquid',
  },
  {
    name: 'Kangaroo Clutch (Jump-Up)',
    bpm: 174,
    bass: [49.00, 58.27, 65.41, 43.65], // G1, Bb1, C2, F1
    chords: [
      [196.00, 233.08, 293.66],
      [233.08, 293.66, 349.23],
      [261.63, 311.13, 392.00],
      [174.61, 207.65, 261.63],
    ],
    kickPatternA: [0, 6, 10],
    kickPatternB: [0, 3, 10, 14],
    bassSteps: [0, 3, 6, 10, 14],
    style: 'jumpup',
  },
  {
    name: "Gorilla Gearbox (Jungle)",
    bpm: 168,
    bass: [55.00, 43.65, 36.71, 41.20], // A1, F1, D1, E1
    chords: [
      [220.00, 261.63, 329.63, 392.00], // Am7
      [174.61, 220.00, 261.63, 329.63], // Fmaj7
      [146.83, 174.61, 220.00, 261.63], // Dm7
      [164.81, 207.65, 246.94, 293.66], // E7
    ],
    kickPatternA: [0, 10],
    kickPatternB: [0, 6, 11],
    bassSteps: [0, 8, 12],
    style: 'jungle',
  },
  {
    name: 'Robot Rush Hour (Neuro)',
    bpm: 175,
    bass: [41.20, 41.20, 43.65, 38.89], // E1, E1, F1, D#1
    chords: [
      [164.81, 196.00, 246.94],
      [164.81, 196.00, 261.63],
      [174.61, 207.65, 261.63],
      [155.56, 196.00, 233.08],
    ],
    kickPatternA: [0, 10],
    kickPatternB: [0, 10, 13],
    bassSteps: [0, 2, 6, 10, 12],
    style: 'neuro',
  },
  {
    name: 'Turbo Lemonade (Rave)',
    bpm: 166,
    bass: [65.41, 77.78, 87.31, 98.00], // C2, Eb2, F2, G2
    chords: [
      [261.63, 311.13, 392.00],
      [233.08, 293.66, 349.23],
      [174.61, 207.65, 261.63],
      [196.00, 233.08, 293.66],
    ],
    kickPatternA: [0, 4, 8, 12],
    kickPatternB: [0, 4, 8, 10, 14],
    bassSteps: [0, 3, 6, 8, 11, 14],
    style: 'acid',
  },
  {
    name: 'Cruising on Clouds (Atmos)',
    bpm: 170,
    bass: [36.71, 49.00, 43.65, 55.00], // D1, G1, F1, A1
    chords: [
      [146.83, 185.00, 220.00, 277.18], // Dmaj7
      [196.00, 246.94, 293.66, 369.99], // Gmaj7
      [174.61, 220.00, 261.63, 329.63], // Fmaj7
      [220.00, 261.63, 329.63, 392.00], // Am7
    ],
    kickPatternA: [0, 10],
    kickPatternB: [0, 8, 10],
    bassSteps: [0, 6],
    style: 'atmos',
  },
  {
    name: 'Submarine Garage (Deep DnB)',
    bpm: 173,
    bass: [46.25, 46.25, 51.91, 41.20], // F#1, F#1, G#1, E1
    chords: [
      [185.00, 220.00, 277.18, 329.63],
      [185.00, 220.00, 277.18, 329.63],
      [207.65, 246.94, 311.13, 369.99],
      [164.81, 196.00, 246.94, 293.66],
    ],
    kickPatternA: [0, 10],
    kickPatternB: [0, 5, 10],
    bassSteps: [0, 4, 8, 12],
    style: 'liquid',
  },
  {
    name: 'Panther in the Pits (Dark Jungle)',
    bpm: 169,
    bass: [38.89, 34.65, 43.65, 32.70], // Eb1, Db1, F1, C1
    chords: [
      [155.56, 185.00, 233.08],
      [138.59, 174.61, 207.65],
      [174.61, 207.65, 261.63],
      [130.81, 155.56, 196.00],
    ],
    kickPatternA: [0, 7, 10],
    kickPatternB: [0, 6, 10, 14],
    bassSteps: [0, 6, 10],
    style: 'jungle',
  },
  {
    name: 'Neon Donuts (Future Rave)',
    bpm: 174,
    bass: [55.00, 61.74, 65.41, 49.00], // A1, B1, C2, G1
    chords: [
      [220.00, 277.18, 329.63, 415.30],
      [246.94, 293.66, 369.99, 440.00],
      [261.63, 329.63, 392.00, 493.88],
      [196.00, 246.94, 293.66, 369.99],
    ],
    kickPatternA: [0, 10],
    kickPatternB: [0, 10, 12],
    bassSteps: [0, 3, 6, 10],
    style: 'jumpup',
  },
  {
    name: 'Spark Plug Stampede (Techstep)',
    bpm: 176,
    bass: [43.65, 41.20, 46.25, 38.89], // F1, E1, F#1, Eb1
    chords: [
      [174.61, 207.65, 261.63],
      [164.81, 196.00, 246.94],
      [185.00, 220.00, 277.18],
      [155.56, 196.00, 233.08],
    ],
    kickPatternA: [0, 10],
    kickPatternB: [0, 2, 10, 14],
    bassSteps: [0, 2, 6, 8, 12, 14],
    style: 'neuro',
  },
];

export const PLAYLISTS = [
  { id: 'dnb', label: 'Drum & bass', tracks: DNB_TRACKS },
  { id: 'jersey', label: 'Jersey club', tracks: JERSEY_TRACKS },
];

// ---------------------------------------------------------------------------
// Mixing: every sound goes to the SFX bus or the music bus. Both pass through a
// shared master chain (EQ → glue compressor → limiter). Short "garage" and long
// "hall" reverbs are generated procedurally and used as sends.
// ---------------------------------------------------------------------------

const LOOKAHEAD_S = 0.14; // how far ahead the music scheduler books notes
const TICK_MS = 25;

class RetroAudio {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.musicEnabled = true;
    this.musicVolume = 0.85;
    this.musicGain = null;
    this.engineNodes = null;
    this.windNodes = null;
    this.noiseBuffer = null;
    this.whiteBuffer = null;
    this.creakBuffers = [];
    this.lastSqueezeTime = 0;
    this.lastImpactTime = 0;

    this.musicTimer = null;
    this.musicStep = 0;
    this.nextStepTime = 0;
    this.musicStarted = false;
    this.playlist = PLAYLISTS[0];
    this.trackIndex = 0;
    this.lastTrack = {}; // playlist id -> track it was on, so switching back carries on there
    this.onTrackChange = null;

    this.engineMode = null; // null while loading, then 'worklet' or 'main-thread'
    this.workletLoading = null;
    this.responses = new Map();
    this.releases = new Map();

    // Pictures stop when the page is hidden, but sound would carry on: nobody wants to hunt for the tab that is revving.
    this.asleep = false;
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.ctx && this.ctx.state !== 'closed') {
        this.asleep = true;
        this.ctx.suspend().catch(() => {});
      } else if (!document.hidden && this.asleep) {
        this.asleep = false;
        this.ctx.resume().catch(() => {});
      }
    });
  }

  // ---------- context & buses ----------

  getCurrentTrackName() {
    return this.track.name;
  }

  get track() {
    return this.playlist.tracks[this.trackIndex];
  }

  nextTrack() {
    return this.playTrack((this.trackIndex + 1) % this.playlist.tracks.length);
  }

  setPlaylist(id) {
    const next = PLAYLISTS.find((p) => p.id === id);
    if (!next || next === this.playlist) return this.getCurrentTrackName();
    this.lastTrack[this.playlist.id] = this.trackIndex;
    this.playlist = next;
    return this.playTrack(this.lastTrack[id] || 0);
  }

  playTrack(index) {
    this.trackIndex = index;
    this.musicStep = 0;
    if (this.musicTimer) {
      this.stopMusic();
      this.dropHeldNotes();
      this.startMusic();
    }
    if (this.onTrackChange) this.onTrackChange(this.getCurrentTrackName());
    return this.getCurrentTrackName();
  }

  ensureContext() {
    if (!this.enabled && !this.musicEnabled) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx({ latencyHint: 'interactive' });
      this.buildBuses();
      this.loadWorklet();
    }
    if (!['running', 'closed'].includes(this.ctx.state) && !this.asleep) { // 'suspended', or 'interrupted' by a call on an iPhone
      this.ctx.resume().then(() => {
        if (this.musicEnabled && !this.musicStarted) this.startMusic();
      }).catch(() => {});
    }
    if (this.musicEnabled && !this.musicStarted) this.startMusic();
    return this.ctx;
  }

  buildBuses() {
    const ctx = this.ctx;
    this.noiseBuffer = this.createPinkNoiseBuffer(2.0);
    this.whiteBuffer = this.createWhiteNoiseBuffer(1.0);
    this.creakBuffers = [0, 1, 2, 3].map((i) => this.createCreakBuffer(i));

    // master chain
    const lowShelf = ctx.createBiquadFilter();
    lowShelf.type = 'lowshelf';
    lowShelf.frequency.value = 90;
    lowShelf.gain.value = 2.5;
    const highShelf = ctx.createBiquadFilter();
    highShelf.type = 'highshelf';
    highShelf.frequency.value = 9000;
    highShelf.gain.value = 1.5;
    const glue = ctx.createDynamicsCompressor();
    glue.threshold.value = -18;
    glue.knee.value = 8;
    glue.ratio.value = 3;
    glue.attack.value = 0.012;
    glue.release.value = 0.18;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -2;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.08;
    this.master = ctx.createGain();
    this.master.gain.value = 0.9;
    this.master.connect(lowShelf).connect(highShelf).connect(glue).connect(limiter).connect(ctx.destination);

    // reverbs
    this.garageVerb = ctx.createConvolver();
    this.garageVerb.buffer = this.createImpulse(0.9, 3.2, 2500);
    this.hallVerb = ctx.createConvolver();
    this.hallVerb.buffer = this.createImpulse(2.6, 2.4, 6000);
    const gv = ctx.createGain();
    gv.gain.value = 0.55;
    this.garageVerb.connect(gv).connect(this.master);
    const hv = ctx.createGain();
    hv.gain.value = 0.5;
    this.hallVerb.connect(hv).connect(this.master);

    // SFX bus: dry + a touch of workshop room
    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = 1;
    this.sfxBus.connect(this.master);
    this.sfxSend = ctx.createGain();
    this.sfxSend.gain.value = 0.22;
    this.sfxBus.connect(this.sfxSend).connect(this.garageVerb);

    // Music bus with its own glue compressor and reverb send
    this.musicGain = ctx.createGain();
    this.musicGain.gain.value = this.musicVolume * 0.8;
    const musicComp = ctx.createDynamicsCompressor();
    musicComp.threshold.value = -14;
    musicComp.ratio.value = 2.5;
    musicComp.attack.value = 0.005;
    musicComp.release.value = 0.12;
    this.musicIn = ctx.createGain();
    this.musicIn.connect(musicComp).connect(this.musicGain).connect(this.master);
    this.musicVerbSend = ctx.createGain();
    this.musicVerbSend.gain.value = 1;
    this.musicVerbSend.connect(this.hallVerb);
    // "duck" bus: pads & bass pump against the kick (side-chain feel)
    this.duck = ctx.createGain();
    this.duck.connect(this.musicIn);
  }

  loadWorklet() {
    const ctx = this.ctx;
    if (this.workletLoading) return;
    // Three ways to run the same engine, best first: the worklet file, the same code from a blob (some sandboxed
    // pages refuse the file), and last the main thread. There is no simpler "beep" engine any more.
    const add = (url) => ctx.audioWorklet.addModule(url);
    const fromSource = () => {
      const code = `const S = ${EngineSynth.toString()};\n(${registerEngine.toString()})(S);`;
      const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
      return add(url).finally(() => URL.revokeObjectURL(url));
    };
    this.workletLoading = (ctx.audioWorklet
      ? add(new URL('./engine-worklet.js?v=3', import.meta.url).href).catch(fromSource)
      : Promise.reject(new Error('no AudioWorklet')))
      .then(() => { this.engineMode = 'worklet'; }, () => { this.engineMode = 'main-thread'; });
  }

  sfx() {
    return this.sfxBus || this.ctx.destination;
  }

  // ---------- buffers ----------

  createPinkNoiseBuffer(seconds) {
    const ctx = this.ctx;
    const len = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const out = buffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
    }
    return buffer;
  }

  createWhiteNoiseBuffer(seconds) {
    const ctx = this.ctx;
    const len = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const out = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) out[i] = Math.random() * 2 - 1;
    return buffer;
  }

  // Stereo reverb impulse: decaying noise, darker as it fades (like a real room).
  createImpulse(seconds, decay, brightHz) {
    const ctx = this.ctx;
    const sr = ctx.sampleRate;
    const len = Math.floor(sr * seconds);
    const buf = ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        const cutoff = brightHz * (1 - t * 0.85);
        const a = 1 - Math.exp((-2 * Math.PI * cutoff) / sr);
        lp += a * ((Math.random() * 2 - 1) - lp);
        // a few early reflections, then the diffuse tail
        const early = i < sr * 0.04 && i % Math.floor(sr * (0.007 + ch * 0.002)) === 0 ? 0.6 : 0;
        d[i] = (lp + early) * Math.pow(1 - t, decay);
      }
    }
    return buf;
  }

  // Rubber bushing creak: stick-slip — a chain of tiny irregular "grabs", each
  // ringing the metal bracket. Pre-rendered so it costs nothing at play time.
  createCreakBuffer(variant) {
    const ctx = this.ctx;
    const sr = ctx.sampleRate;
    const len = Math.floor(sr * 0.32);
    const buf = ctx.createBuffer(1, len, sr);
    const d = buf.getChannelData(0);
    const modes = [
      [520 + variant * 60, 0.012],
      [1180 + variant * 90, 0.006],
      [2650 + variant * 140, 0.003],
    ];
    let t = 0;
    let rate = 45 + variant * 12; // grabs per second, accelerates then slows
    while (t < len) {
      const env = Math.sin((t / len) * Math.PI);
      const amp = (0.4 + Math.random() * 0.6) * env;
      for (const [f, tau] of modes) {
        const w = (2 * Math.PI * f) / sr;
        const n = Math.min(len - t, Math.floor(sr * tau * 5));
        const ph = Math.random() * Math.PI;
        for (let k = 0; k < n; k++) d[t + k] += Math.sin(w * k + ph) * Math.exp(-k / (sr * tau)) * amp * 0.5;
      }
      rate *= 1 + (Math.random() - 0.4) * 0.15;
      t += Math.floor(sr / Math.max(25, Math.min(140, rate)) * (0.7 + Math.random() * 0.6));
    }
    let peak = 0;
    for (let i = 0; i < len; i++) peak = Math.max(peak, Math.abs(d[i]));
    for (let i = 0; i < len; i++) d[i] /= peak || 1;
    return buf;
  }

  createWarmSaturationCurve(amount = 3.2) {
    this.curveCache = this.curveCache || new Map();
    if (this.curveCache.has(amount)) return this.curveCache.get(amount);
    const n = 1024;
    const curve = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / n - 1;
      curve[i] = Math.tanh(x * amount) / Math.tanh(amount);
    }
    this.curveCache.set(amount, curve);
    return curve;
  }

  // ---------- small helpers ----------

  noise(dest, t, dur, { type = 'bandpass', freq = 1000, q = 1, gain = 0.1, attack = 0.002, white = false, freqEnd = null, rate = 1 } = {}) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = white ? this.whiteBuffer : this.noiseBuffer;
    src.loop = true;
    src.playbackRate.value = rate;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    if (freqEnd) f.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(dest);
    src.start(t, Math.random() * 0.8);
    src.stop(t + dur + 0.02);
    return g;
  }

  tone(dest, t, dur, { type = 'sine', freq = 440, freqEnd = null, gain = 0.1, attack = 0.002, curve = 'exp' } = {}) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (freqEnd) o.frequency.exponentialRampToValueAtTime(freqEnd, t + dur * (curve === 'fast' ? 0.35 : 1));
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + dur + 0.02);
    return g;
  }

  // Struck metal: a few inharmonic partials that ring and die at different rates.
  metal(dest, t, base, gain, decay = 0.25) {
    const partials = [[1, 1], [2.76, 0.55], [5.4, 0.3], [8.93, 0.16]];
    for (const [m, a] of partials) {
      this.tone(dest, t, decay / Math.sqrt(m), { freq: base * m * (1 + (Math.random() - 0.5) * 0.01), gain: gain * a, attack: 0.001 });
    }
  }

  // ---------- master switches ----------

  setEnabled(val) {
    this.enabled = val;
    if (!val) {
      this.stopEngine();
      this.stopWind();
    }
  }

  setMusicVolume(val) {
    this.musicVolume = Math.max(0, Math.min(1, val));
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(this.musicVolume * 0.8, this.ctx.currentTime, 0.03);
    }
  }

  getMusicOut() {
    return this.musicIn || this.ctx.destination;
  }

  setMusicEnabled(val) {
    this.musicEnabled = val;
    if (!val) this.stopMusic();
    else if (this.ctx) this.startMusic();
  }

  // ---------- music: look-ahead sequencer ----------

  startMusic() {
    if (!this.musicEnabled || this.musicTimer || !this.ctx) return;
    this.musicStarted = true;
    this.nextStepTime = this.ctx.currentTime + 0.08;
    this.musicTimer = setInterval(() => this.scheduleMusic(), TICK_MS);
  }

  stopMusic() {
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    this.musicStarted = false;
  }

  // Long notes of the old track would clash with the new one, so fade their bus and start a clean one.
  dropHeldNotes() {
    const old = this.duck;
    const now = this.ctx.currentTime;
    old.gain.cancelScheduledValues(now);
    old.gain.setTargetAtTime(0, now, 0.03);
    setTimeout(() => old.disconnect(), 400);
    this.duck = this.ctx.createGain();
    this.duck.connect(this.musicIn);
  }

  scheduleMusic() {
    if (!this.musicEnabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (this.nextStepTime < now - 0.25) this.nextStepTime = now + 0.05; // tab was asleep
    while (this.nextStepTime < now + LOOKAHEAD_S) {
      if (this.musicStep > 0 && this.musicStep % 512 === 0) {
        this.nextTrack();
        return;
      }
      const track = this.track;
      const stepDur = 60 / track.bpm / 4;
      // gentle swing on off-beat 16ths
      const swing = this.musicStep % 2 === 1 ? stepDur * (track.swing ?? 0.08) : 0;
      this.playStep(track, this.musicStep, this.nextStepTime + swing, stepDur);
      this.nextStepTime += stepDur;
      this.musicStep++;
    }
  }

  playStep(tr, step, t, stepDur) {
    if (tr.style === 'jersey') { playJerseyStep(this, tr, step, t, stepDur); return; }
    const s = step % 16;
    const bar = Math.floor(step / 16) % 8;
    const phraseBar = bar % 4;
    const isFillBar = phraseBar === 3;
    const out = this.getMusicOut();
    const style = tr.style;
    const intro = Math.floor(step / 16) < 2; // first 2 bars: no kick/bass, filtered build

    // Kick
    const kicks = bar % 2 === 0 ? tr.kickPatternA : tr.kickPatternB;
    if (!intro && kicks.includes(s)) {
      this.musicKick(out, t, style);
      // pump the pads/bass bus
      this.duck.gain.cancelScheduledValues(t);
      this.duck.gain.setValueAtTime(0.35, t);
      this.duck.gain.setTargetAtTime(1, t + 0.02, 0.06);
    }

    // Snare + ghost notes + fills
    const isSnare = s === 4 || s === 12 || (isFillBar && (s === 13 || s === 14 || s === 15));
    const isGhost = !isSnare && (s === 7 || s === 15 || (style === 'jungle' && (s === 9 || s === 2)));
    if (isSnare) this.musicSnare(out, t, isFillBar && s > 12 ? 0.7 : 1);
    else if (isGhost) this.musicSnare(out, t, 0.28);

    // Hats: closed 8ths, shuffle 16ths, open hat on the off-beat
    const vel = 0.6 + Math.random() * 0.4;
    if (s % 2 === 0) this.musicHat(out, t, s % 4 === 2 ? 0.9 * vel : 0.55 * vel, s === 10 || s === 2);
    else if (style === 'jungle' || style === 'neuro' || (isFillBar && s > 8)) this.musicHat(out, t, 0.3 * vel, false);
    // ride / shaker texture on liquid & atmos
    if ((style === 'liquid' || style === 'atmos') && s % 4 === 3) this.musicShaker(out, t);

    // Bass
    if (!intro && tr.bassSteps.includes(s)) {
      const octave = bar >= 4 && s === 12 ? 2 : 1;
      const next = tr.bassSteps.find((x) => x > s);
      const len = ((next === undefined ? 16 : next) - s) * stepDur;
      this.musicBass(t, tr.bass[phraseBar] * octave, Math.min(len, stepDur * 6), style, step);
    }

    // Chords / pads / stabs
    if (s === 0 || (style === 'jungle' && s === 6) || ((style === 'jumpup' || style === 'acid') && s === 10)) {
      const chord = tr.chords[phraseBar % tr.chords.length];
      if (style === 'jumpup' || style === 'acid' || (style === 'jungle' && s === 6)) this.musicStab(t, chord);
      else if (s === 0) this.musicPad(t, chord, stepDur * 16, intro);
    }

    // Reese/sub drop marker: reverse-cymbal riser into each 8-bar phrase
    if (bar === 7 && s === 8) {
      this.noise(this.musicVerbSend, t, stepDur * 8, { type: 'highpass', freq: 3000, freqEnd: 9000, gain: 0.05, attack: stepDur * 7.5 });
    }
    // Crash on the downbeat of each phrase
    if (bar === 0 && s === 0 && step > 0) {
      this.noise(out, t, 1.4, { type: 'highpass', freq: 5000, gain: 0.09, white: true });
      this.noise(this.musicVerbSend, t, 1.4, { type: 'highpass', freq: 5000, gain: 0.05, white: true });
    }
  }

  musicKick(out, t, style) {
    const ctx = this.ctx;
    // body: pitch-dropping sine through gentle saturation
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(style === 'neuro' ? 170 : 150, t);
    o.frequency.exponentialRampToValueAtTime(48, t + 0.06);
    o.frequency.exponentialRampToValueAtTime(40, t + 0.3);
    const sh = ctx.createWaveShaper();
    sh.curve = this.createWarmSaturationCurve(1.8);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.55, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);
    o.connect(sh).connect(g).connect(out);
    o.start(t);
    o.stop(t + 0.4);
    // beater click
    this.noise(out, t, 0.012, { type: 'highpass', freq: 3500, gain: 0.16, attack: 0.0005, white: true });
  }

  musicSnare(out, t, v) {
    // drum shell tone + snappy wires + room
    this.tone(out, t, 0.11, { type: 'triangle', freq: 210, freqEnd: 165, gain: 0.16 * v });
    this.tone(out, t, 0.06, { type: 'sine', freq: 330, freqEnd: 260, gain: 0.07 * v });
    this.noise(out, t, 0.17, { type: 'bandpass', freq: 3800, q: 0.6, gain: 0.2 * v, white: true });
    this.noise(out, t, 0.09, { type: 'highpass', freq: 7000, gain: 0.06 * v, white: true });
    if (v > 0.5) this.noise(this.musicVerbSend, t, 0.2, { type: 'bandpass', freq: 2500, q: 0.7, gain: 0.12 * v, white: true });
  }

  musicHat(out, t, v, open) {
    const ctx = this.ctx;
    const pan = ctx.createStereoPanner();
    pan.pan.value = 0.25;
    pan.connect(out);
    // metallic: several square partials + white noise, high-passed
    const dur = open ? 0.22 : 0.045;
    this.noise(pan, t, dur, { type: 'highpass', freq: 7500, gain: 0.075 * v, white: true, attack: 0.0008 });
    this.noise(pan, t, dur * 0.8, { type: 'bandpass', freq: 10500, q: 1.5, gain: 0.05 * v, white: true, attack: 0.0008 });
  }

  musicShaker(out, t) {
    const pan = this.ctx.createStereoPanner();
    pan.pan.value = -0.3;
    pan.connect(out);
    this.noise(pan, t, 0.07, { type: 'bandpass', freq: 6000, q: 0.9, gain: 0.03, white: true, attack: 0.02 });
  }

  musicBass(t, freq, len, style, step) {
    const ctx = this.ctx;
    const out = this.duck;
    const end = t + len;
    // clean sub keeps the low end solid
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(freq, t);
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(0.0001, t);
    sg.gain.linearRampToValueAtTime(0.32, t + 0.008);
    sg.gain.setValueAtTime(0.3, end - 0.03);
    sg.gain.exponentialRampToValueAtTime(0.0001, end);
    sub.connect(sg).connect(out);
    sub.start(t);
    sub.stop(end + 0.02);

    // mid-bass character layer (Reese / wobble / acid) an octave up
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    const sh = ctx.createWaveShaper();
    sh.curve = this.createWarmSaturationCurve(style === 'neuro' ? 3.5 : 2.2);
    const mg = ctx.createGain();
    mg.gain.setValueAtTime(0.0001, t);
    mg.gain.linearRampToValueAtTime(style === 'atmos' ? 0.05 : 0.11, t + 0.01);
    mg.gain.setValueAtTime(style === 'atmos' ? 0.05 : 0.1, end - 0.03);
    mg.gain.exponentialRampToValueAtTime(0.0001, end);
    const oscs = [];
    const detunes = style === 'acid' ? [0] : [-9, 9, 0];
    for (const d of detunes) {
      const o = ctx.createOscillator();
      o.type = style === 'acid' ? 'sawtooth' : style === 'liquid' || style === 'atmos' ? 'triangle' : 'sawtooth';
      o.frequency.setValueAtTime(freq * 2, t);
      o.detune.value = d;
      o.connect(lp);
      o.start(t);
      o.stop(end + 0.02);
      oscs.push(o);
    }
    if (style === 'acid') {
      lp.Q.value = 14;
      const accent = step % 3 === 0;
      lp.frequency.setValueAtTime(accent ? 2400 : 1200, t);
      lp.frequency.exponentialRampToValueAtTime(220, t + Math.min(len, 0.25));
    } else if (style === 'jumpup') {
      // wobble: LFO on the cutoff, synced to 1/8 notes
      lp.Q.value = 6;
      lp.frequency.value = 500;
      const lfo = ctx.createOscillator();
      const lg = ctx.createGain();
      lfo.frequency.value = (this.track.bpm / 60) * 2;
      lg.gain.value = 420;
      lfo.connect(lg).connect(lp.frequency);
      lfo.start(t);
      lfo.stop(end + 0.02);
    } else if (style === 'neuro') {
      lp.Q.value = 8;
      lp.frequency.setValueAtTime(1800, t);
      lp.frequency.exponentialRampToValueAtTime(260, end);
    } else {
      lp.Q.value = 2;
      lp.frequency.setValueAtTime(700, t);
      lp.frequency.exponentialRampToValueAtTime(320, end);
    }
    lp.connect(sh).connect(mg).connect(out);
  }

  // Lush pad: detuned saw stack, slow attack, stereo spread, long reverb.
  musicPad(t, chord, len, filtered) {
    const ctx = this.ctx;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 0.8;
    lp.frequency.setValueAtTime(filtered ? 500 : 1400, t);
    lp.frequency.linearRampToValueAtTime(filtered ? 900 : 2400, t + len * 0.5);
    lp.frequency.linearRampToValueAtTime(filtered ? 700 : 1600, t + len);
    const g = ctx.createGain();
    const style = this.track.style;
    const peak = style === 'atmos' || style === 'liquid' ? 0.03 : 0.02;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + len * 0.18);
    g.gain.setValueAtTime(peak, t + len * 0.8);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len + 0.4);
    lp.connect(g);
    g.connect(this.duck);
    g.connect(this.musicVerbSend);
    chord.forEach((f, i) => {
      for (const d of [-12, 12]) {
        const o = ctx.createOscillator();
        o.type = style === 'atmos' ? 'triangle' : 'sawtooth';
        o.frequency.value = f;
        o.detune.value = d + (Math.random() - 0.5) * 4;
        const p = ctx.createStereoPanner();
        p.pan.value = (d < 0 ? -1 : 1) * (0.3 + i * 0.12);
        o.connect(p).connect(lp);
        o.start(t);
        o.stop(t + len + 0.5);
      }
    });
  }

  // Rave stab: short bright chord hit with a filter snap.
  musicStab(t, chord) {
    const ctx = this.ctx;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 3;
    lp.frequency.setValueAtTime(5000, t);
    lp.frequency.exponentialRampToValueAtTime(600, t + 0.25);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.05, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
    lp.connect(g);
    g.connect(this.musicIn);
    g.connect(this.musicVerbSend);
    for (const f of chord) {
      for (const d of [-7, 7]) {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = f * 2;
        o.detune.value = d;
        o.connect(lp);
        o.start(t);
        o.stop(t + 0.34);
      }
    }
  }

  // ---------- UI + drivetrain one-shots ----------

  playClick() {
    const ctx = this.ensureContext();
    if (!ctx || !this.enabled) return;
    const t = ctx.currentTime;
    // tactile switch: tiny plastic tick + short body
    this.noise(this.sfx(), t, 0.012, { type: 'bandpass', freq: 4200, q: 2, gain: 0.12, attack: 0.0005, white: true });
    this.tone(this.sfx(), t, 0.03, { type: 'sine', freq: 1500, freqEnd: 700, gain: 0.04, attack: 0.0005 });
  }

  // Something pops up: two quick, bright notes going up.
  playPop() {
    const ctx = this.ensureContext();
    if (!ctx || !this.enabled) return;
    const t = ctx.currentTime;
    this.tone(this.sfx(), t, 0.12, { type: 'triangle', freq: 620, freqEnd: 900, gain: 0.3, attack: 0.001 });
    this.tone(this.sfx(), t + 0.07, 0.2, { type: 'triangle', freq: 1240, gain: 0.25, attack: 0.001 });
  }

  // Dog rings engaging: a solid low clunk plus a metallic ring.
  playShiftClunk() {
    const ctx = this.ensureContext();
    if (!ctx || !this.enabled) return;
    const t = ctx.currentTime;
    const out = this.sfx();
    this.tone(out, t, 0.12, { type: 'sine', freq: 140, freqEnd: 55, gain: 0.32, attack: 0.001 });
    this.noise(out, t, 0.05, { type: 'bandpass', freq: 1800, q: 1.2, gain: 0.16, attack: 0.0006, white: true });
    this.metal(out, t + 0.004, 640, 0.05, 0.18);
    // lever detent click a moment later
    this.noise(out, t + 0.035, 0.015, { type: 'highpass', freq: 3000, gain: 0.07, attack: 0.0005, white: true });
  }

  // Clutch dumped: driveline shunt — deep thump and a rattle of backlash.
  playClutchSlam() {
    const ctx = this.ensureContext();
    if (!ctx || !this.enabled) return;
    const t = ctx.currentTime;
    const out = this.sfx();
    this.tone(out, t, 0.18, { type: 'sine', freq: 90, freqEnd: 34, gain: 0.34, attack: 0.002 });
    for (let i = 0; i < 4; i++) {
      this.noise(out, t + i * 0.018 + Math.random() * 0.006, 0.02, { type: 'bandpass', freq: 900 + Math.random() * 500, q: 3, gain: 0.07 / (i + 1), attack: 0.0005, white: true });
    }
  }

  // Gear grind: teeth clashing hundreds of times a second — rough, buzzy, metallic.
  playGearGrind() {
    const ctx = this.ensureContext();
    if (!ctx || !this.enabled) return;
    const t = ctx.currentTime;
    const out = this.sfx();
    const dur = 0.32;
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(380, t);
    o.frequency.linearRampToValueAtTime(260, t + dur);
    // amplitude-modulate with noise for the ragged tooth impacts
    const am = ctx.createGain();
    am.gain.value = 0;
    const n = ctx.createBufferSource();
    n.buffer = this.whiteBuffer;
    n.loop = true;
    const nf = ctx.createBiquadFilter();
    nf.type = 'lowpass';
    nf.frequency.value = 600;
    n.connect(nf).connect(am.gain);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1400;
    bp.Q.value = 1.4;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.5, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(am).connect(bp).connect(g).connect(out);
    o.start(t);
    o.stop(t + dur + 0.02);
    n.start(t);
    n.stop(t + dur + 0.02);
    this.noise(out, t, dur, { type: 'bandpass', freq: 3200, q: 2, gain: 0.07, white: true });
    this.metal(out, t, 820, 0.03, 0.2);
  }

  // Turbo letting go of its air. style: 'bov' (pssshh) or 'flutter' (stu-tu-tu); by default what the engine has.
  playTurboBOV(intensity = 1, style = null) {
    const ctx = this.ensureContext();
    if (!ctx || !this.enabled) return;
    const k = Math.min(1.4, Math.max(0.3, intensity));
    const kind = style || (this.engineNodes && this.engineNodes.voice.release) || 'bov';
    const size = Math.round(k * 5) / 5;
    const key = `${kind}${size}`;
    let buf = this.releases.get(key);
    if (!buf) {
      const data = renderTurboRelease(ctx.sampleRate, size, kind);
      buf = ctx.createBuffer(1, data.length, ctx.sampleRate);
      buf.copyToChannel(data, 0);
      this.releases.set(key, buf);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = 0.94 + Math.random() * 0.12; // never exactly the same twice
    const g = ctx.createGain();
    g.gain.value = 0.3 + 0.12 * k;
    src.connect(g).connect(this.sfx());
    src.start();
  }

  // Bang in the exhaust of the running engine, e.g. when a game draws a flame. 0.3 = pop, 1.5 = gunshot.
  // (Overrun and rev limiter pops happen by themselves.)
  playBackfire(strength = 1) {
    if (this.enabled && this.engineNodes) this.engineNodes.send({ backfire: strength });
  }

  // ---------- suspension & tyre ----------

  // Tyre / bump-stop impact: body thump + rubber slap + metallic clunk.
  playThud(strength = 0.5) {
    const ctx = this.ensureContext();
    if (!ctx || !this.enabled) return;
    const t = ctx.currentTime;
    if (t - this.lastImpactTime < 0.06) return;
    this.lastImpactTime = t;
    const s = Math.min(1, Math.max(0.1, strength));
    const out = this.sfx();
    // chassis thump (felt more than heard)
    this.tone(out, t, 0.22, { type: 'sine', freq: 78, freqEnd: 36, gain: 0.25 + s * 0.3, attack: 0.002 });
    this.tone(out, t, 0.1, { type: 'triangle', freq: 160, freqEnd: 90, gain: 0.08 * s, attack: 0.001 });
    // rubber slap of the tyre carcass
    this.noise(out, t, 0.07, { type: 'bandpass', freq: 520, q: 1.1, gain: 0.2 * s, attack: 0.001 });
    this.noise(out, t, 0.03, { type: 'highpass', freq: 2500, gain: 0.05 * s, attack: 0.0005, white: true });
    // hard hits ring the suspension metal and set the coil spring humming
    if (s > 0.45) {
      this.metal(out, t + 0.003, 310 + Math.random() * 40, 0.06 * s, 0.22);
      this.tone(out, t + 0.01, 0.5, { type: 'sine', freq: 2900 + Math.random() * 300, gain: 0.008 * s, attack: 0.003 });
    }
  }

  // ABS working: the soft knock of its valves, felt through the pedal. Kept apart from playThud so it never hides a real hit.
  playAbsPulse() {
    const ctx = this.ensureContext();
    if (!ctx || !this.enabled) return;
    const t = ctx.currentTime;
    this.tone(this.sfx(), t, 0.12, { type: 'sine', freq: 90, freqEnd: 48, gain: 0.12, attack: 0.002 });
    this.noise(this.sfx(), t, 0.04, { type: 'bandpass', freq: 520, q: 1.1, gain: 0.04, attack: 0.001 });
  }

  playTireSkid(intensity = 0.5) {
    const ctx = this.ensureContext();
    if (!ctx || !this.enabled) return;
    const t = ctx.currentTime;
    const out = this.sfx();
    // squeal: narrow resonances wobbling as the tread stick-slips
    for (const f of [1050, 1580]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(f, t);
      o.frequency.linearRampToValueAtTime(f * (0.96 + Math.random() * 0.06), t + 0.12);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = f;
      bp.Q.value = 12;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.06 * intensity, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
      o.connect(bp).connect(g).connect(out);
      o.start(t);
      o.stop(t + 0.15);
    }
    this.noise(out, t, 0.12, { type: 'bandpass', freq: 1300, q: 3, gain: 0.05 * intensity });
  }

  // Damper working: hydraulic oil hiss through the valves + bushing creak.
  playSuspensionSqueeze(velocity = 1) {
    const ctx = this.ensureContext();
    if (!ctx || !this.enabled) return;
    const t = ctx.currentTime;
    if (t - this.lastSqueezeTime < 0.13) return;
    this.lastSqueezeTime = t;
    const v = Math.min(1, Math.max(0.18, velocity));
    const out = this.sfx();

    // oil forced through shim stack: rising, "whooshy" band of noise
    this.noise(out, t, 0.16, { type: 'bandpass', freq: 700 + v * 1200, freqEnd: 400, q: 2.2, gain: 0.05 * v, attack: 0.02 });
    // gas/oil gurgle
    this.noise(out, t, 0.1, { type: 'lowpass', freq: 260, gain: 0.06 * v, attack: 0.01 });

    // rubber bushing creak (stick-slip), varied each time
    if (this.creakBuffers.length && Math.random() < 0.75) {
      const src = ctx.createBufferSource();
      src.buffer = this.creakBuffers[Math.floor(Math.random() * this.creakBuffers.length)];
      src.playbackRate.value = 0.8 + Math.random() * 0.45;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 280;
      const g = ctx.createGain();
      g.gain.value = 0.11 * v;
      const pan = ctx.createStereoPanner();
      pan.pan.value = (Math.random() - 0.5) * 0.5;
      src.connect(hp).connect(g).connect(pan).connect(out);
      src.start(t);
    }

    if (v > 0.55) this.playThud(v * 0.45);
  }

  // ---------- engine ----------

  // engine-worklet.js makes the raw exhaust and engine-bay sound; the exhaust part then goes through a
  // recorded exhaust response, which gives it the depth of a real pipe in real air.
  startEngine() {
    const ctx = this.ensureContext();
    if (!ctx || this.engineNodes || !this.engineMode) return;
    const masterGain = ctx.createGain();
    masterGain.gain.value = 0.0001;
    masterGain.connect(this.sfx());
    const conv = ctx.createConvolver();
    conv.normalize = false;
    const wet = ctx.createGain();
    const dry = ctx.createGain();
    conv.connect(wet).connect(masterGain);
    dry.connect(masterGain);

    let source;
    let send;
    let set;
    if (this.engineMode === 'worklet') {
      source = new AudioWorkletNode(ctx, 'garage-engine', { numberOfInputs: 0, numberOfOutputs: 2, outputChannelCount: [2, 2] });
      source.connect(conv, 0);
      source.connect(dry, 0);
      source.connect(masterGain, 1);
      send = (m) => source.port.postMessage(m);
      set = (k, v) => source.parameters.get(k).setValueAtTime(v, ctx.currentTime);
    } else {
      const synth = new EngineSynth(ctx.sampleRate);
      const now = { rpm: 900, throttle: 0, boost: 0, cut: 0 };
      source = ctx.createScriptProcessor(1024, 1, 4);
      source.onaudioprocess = (e) => {
        const o = [0, 1, 2, 3].map((c) => e.outputBuffer.getChannelData(c));
        for (let i = 0; i < 1024; i += 128) {
          synth.render(o.map((x) => x.subarray(i, i + 128)), 128, now.rpm, now.throttle, now.boost, now.cut > 0.5);
        }
      };
      const split = ctx.createChannelSplitter(4);
      const pair = (a, b) => {
        const m = ctx.createChannelMerger(2);
        split.connect(m, a, 0);
        split.connect(m, b, 1);
        return m;
      };
      source.connect(split);
      const exhaust = pair(0, 1);
      exhaust.connect(conv);
      exhaust.connect(dry);
      pair(2, 3).connect(masterGain);
      send = (m) => {
        if (m.engine) synth.setEngine(m.engine);
        if (m.backfire) synth.backfire(m.backfire);
      };
      set = (k, v) => { now[k] = v; };
    }
    this.engineNodes = { source, send, set, conv, wet, dry, masterGain, voice: {}, cylinders: 0 };
  }

  // pattern: real firing angles and banks, [{ angle, bank }]; without it the engine fires evenly.
  // voice: a key of VOICES in engine-voices.js. cut: true while the rev limiter cuts the spark.
  updateEngine(rpm, throttle, cylinders = 4, running = true, boostPsi = 0, pattern = null, { voice = 'i4', cut = false } = {}) {
    if (!this.enabled || !running) {
      if (this.engineNodes && this.ctx) {
        this.engineNodes.masterGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.08);
      }
      return;
    }
    if (!this.engineNodes) this.startEngine();
    const n = this.engineNodes;
    if (!n || !this.ctx) return;
    if (n.cylinders !== cylinders || n.pattern !== pattern || n.voiceKey !== voice) {
      Object.assign(n, { cylinders, pattern, voiceKey: voice, voice: VOICES[voice] || VOICES.i4 });
      n.send({ engine: { cylinders, pattern, voice: n.voice } });
      n.conv.buffer = this.exhaustBuffer(n.voice.ir);
      const dry = n.voice.dry ?? 0.2;
      n.dry.gain.value = dry;
      n.wet.gain.value = 1 - dry;
    }
    n.set('rpm', rpm);
    n.set('throttle', Math.max(0, Math.min(1, throttle)));
    n.set('boost', Math.max(0, boostPsi));
    n.set('cut', cut ? 1 : 0);
    n.masterGain.gain.setTargetAtTime(0.65, this.ctx.currentTime, 0.05);
  }

  exhaustBuffer(name) {
    let buf = this.responses.get(name);
    if (!buf) {
      const data = exhaustResponse(name, this.ctx.sampleRate);
      buf = this.ctx.createBuffer(1, data.length, this.ctx.sampleRate);
      buf.copyToChannel(data, 0);
      this.responses.set(name, buf);
    }
    return buf;
  }

  stopEngine() {
    const n = this.engineNodes;
    if (!n) return;
    this.engineNodes = null;
    try {
      n.masterGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.02); // no click
      setTimeout(() => {
        n.send({ stop: true });
        if (n.source.onaudioprocess) n.source.onaudioprocess = null;
        n.source.disconnect();
        n.masterGain.disconnect();
      }, 150);
    } catch (_) {}
  }

  // ---------- wind tunnel ----------

  startWind() {
    const ctx = this.ensureContext();
    if (!ctx || this.windNodes) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const white = ctx.createBufferSource();
    white.buffer = this.whiteBuffer;
    white.loop = true;

    const rumble = ctx.createBiquadFilter();
    rumble.type = 'lowpass';
    rumble.frequency.value = 180;
    const rush = ctx.createBiquadFilter();
    rush.type = 'bandpass';
    rush.frequency.value = 600;
    rush.Q.value = 0.7;
    // whistle off the wing edges and mirrors
    const whistle = ctx.createBiquadFilter();
    whistle.type = 'bandpass';
    whistle.frequency.value = 2200;
    whistle.Q.value = 18;
    const whistleG = ctx.createGain();
    whistleG.gain.value = 0;

    // turbulent gusts: slow random-ish wobble on the level
    const gust = ctx.createOscillator();
    gust.frequency.value = 0.37;
    const gust2 = ctx.createOscillator();
    gust2.frequency.value = 0.83;
    const gustG = ctx.createGain();
    gustG.gain.value = 0.0;
    gust.connect(gustG);
    gust2.connect(gustG);

    // tunnel fan blade hum
    const fan = ctx.createOscillator();
    fan.type = 'triangle';
    fan.frequency.value = 40;
    const fanF = ctx.createBiquadFilter();
    fanF.type = 'lowpass';
    fanF.frequency.value = 200;
    const fanG = ctx.createGain();
    fanG.gain.value = 0;

    const gain = ctx.createGain();
    gain.gain.value = 0.0001;
    gustG.connect(gain.gain);

    src.connect(rumble).connect(gain);
    src.connect(rush).connect(gain);
    white.connect(whistle).connect(whistleG).connect(gain);
    fan.connect(fanF).connect(fanG).connect(this.sfx());
    gain.connect(this.sfx());

    src.start();
    white.start();
    gust.start();
    gust2.start();
    fan.start();
    this.windNodes = { src, white, rumble, rush, whistle, whistleG, gust, gust2, gustG, fan, fanG, gain };
  }

  updateWind(windKmh, cd = 0.32) {
    if (!this.enabled || windKmh < 5) {
      if (this.windNodes && this.ctx) {
        this.windNodes.gain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.06);
        this.windNodes.fanG.gain.setTargetAtTime(0, this.ctx.currentTime, 0.1);
        this.windNodes.gustG.gain.setTargetAtTime(0, this.ctx.currentTime, 0.1);
      }
      return;
    }
    if (!this.windNodes) this.startWind();
    const w = this.windNodes;
    if (!w || !this.ctx) return;
    const now = this.ctx.currentTime;
    const ratio = Math.min(1, windKmh / 320);
    const level = 0.03 + Math.pow(ratio, 1.4) * 0.3;
    w.rumble.frequency.setTargetAtTime(140 + ratio * 380 + cd * 180, now, 0.05);
    w.rush.frequency.setTargetAtTime(320 + ratio * 1600, now, 0.05);
    w.whistle.frequency.setTargetAtTime(1400 + ratio * 2600, now, 0.08);
    w.whistleG.gain.setTargetAtTime(ratio * ratio * 0.5 * (0.6 + cd), now, 0.08);
    w.gain.gain.setTargetAtTime(level, now, 0.05);
    w.gustG.gain.setTargetAtTime(level * 0.18, now, 0.1);
    w.fan.frequency.setTargetAtTime(25 + ratio * 70, now, 0.2);
    w.fanG.gain.setTargetAtTime(0.03 + ratio * 0.05, now, 0.2);
  }

  stopWind() {
    const w = this.windNodes;
    if (!w) return;
    try {
      w.src.stop();
      w.white.stop();
      w.gust.stop();
      w.gust2.stop();
      w.fan.stop();
      w.gain.disconnect();
      w.fanG.disconnect();
    } catch (_) {}
    this.windNodes = null;
  }
}

export const audio = window.__garageAudio || (window.__garageAudio = new RetroAudio());
