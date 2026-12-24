// Suspension lab sound, driven by what the wheel is really doing.
// Nothing here is a "sound effect on a timer": the road surface, tyre hits, oil hiss, bump stops and creaks all
// come from the lab's own numbers each frame. No beeps either: every hit is a short push that shakes a set of
// tyre, steel and body-panel resonances, the way a real one does.
// renderHit, renderGrain and renderRoad are plain maths and run in node.
import { audio } from './audio.js?v=10';

const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));

// What each layout sounds like. links = bare metal in the sound, rattle = loose parts after a big hit,
// clunk = play in the joints when the load changes direction, creak = rubber bushings, body = cabin boom.
export const LAYOUT_SOUND = {
  wishbone: { links: 0.5, rattle: 0.25, clunk: 0.35, creak: 0.25, body: 0.8, pitch: 1 },
  air: { links: 0.4, rattle: 0.15, clunk: 0.25, creak: 0.15, body: 0.7, pitch: 0.95 },
  macpherson: { links: 0.4, rattle: 0.35, clunk: 0.45, creak: 0.45, body: 1, pitch: 0.96 },
  multilink: { links: 0.35, rattle: 0.2, clunk: 0.25, creak: 0.3, body: 0.75, pitch: 1.03 },
  solid_axle: { links: 0.8, rattle: 0.9, clunk: 1, creak: 0.5, body: 1, pitch: 0.82 },
  torsion_beam: { links: 0.6, rattle: 0.6, clunk: 0.6, creak: 0.8, body: 1, pitch: 0.92 },
  pushrod: { links: 1, rattle: 0.12, clunk: 0.5, creak: 0, body: 0.35, pitch: 1.35 },
};

// Resonances: [Hz, ring time in s, level, group]. A tyre and rubber bushings swallow energy fast, so ring times are short.
const HITS = {
  // tyre meets an edge: carcass thump, air cavity near 220 Hz, tread slap, then the body answers
  tyre: {
    push: 0.013, rough: 0.7, slap: 0.5, slapHz: 1500, len: 0.6,
    modes: [
      [47, 0.05, 0.3, 'body'], [71, 0.05, 0.6, 'body'], [97, 0.04, 0.8], [134, 0.033, 0.8], [178, 0.028, 0.7],
      [221, 0.05, 0.5], [318, 0.018, 0.55], [455, 0.013, 0.45], [690, 0.009, 0.35],
      [870, 0.012, 0.22, 'links'], [1390, 0.009, 0.17, 'links'], [2240, 0.006, 0.1, 'links'],
    ],
  },
  // spring fully squashed: rubber bump stop, longer push, the whole body shell booms
  stop: {
    push: 0.02, rough: 0.5, slap: 0.3, slapHz: 800, len: 0.75,
    modes: [
      [42, 0.05, 0.15, 'body'], [61, 0.055, 0.4, 'body'], [86, 0.055, 0.9, 'body'], [121, 0.045, 0.85, 'body'], [167, 0.036, 0.75],
      [247, 0.026, 0.6], [390, 0.018, 0.45], [610, 0.014, 0.4, 'links'], [980, 0.014, 0.3, 'links'], [1720, 0.01, 0.17, 'links'],
    ],
  },
  // spring fully stretched: the damper reaches its end, metal on a thin rubber washer
  droop: {
    push: 0.006, rough: 0.6, slap: 0.35, slapHz: 2200, len: 0.5,
    modes: [
      [72, 0.05, 0.5, 'body'], [128, 0.035, 0.6], [236, 0.025, 0.55], [415, 0.022, 0.5], [730, 0.02, 0.4],
      [1180, 0.018, 0.4, 'links'], [1930, 0.013, 0.28, 'links'], [3100, 0.008, 0.16, 'links'],
    ],
  },
  // one cobblestone
  stone: {
    push: 0.009, rough: 0.9, slap: 0.45, slapHz: 1200, len: 0.22,
    modes: [
      [64, 0.028, 0.3, 'body'], [92, 0.026, 0.65], [139, 0.022, 0.75], [216, 0.028, 0.6], [330, 0.013, 0.55],
      [520, 0.01, 0.4], [940, 0.007, 0.22, 'links'],
    ],
  },
  // a joint taking up its play
  joint: {
    push: 0.004, rough: 0.5, slap: 0.15, slapHz: 2500, len: 0.2,
    modes: [
      [112, 0.022, 0.6], [205, 0.02, 0.7], [365, 0.016, 0.6], [640, 0.013, 0.5], [1080, 0.011, 0.35, 'links'], [1860, 0.007, 0.2, 'links'],
    ],
  },
};

function normalise(d, peak = 1) {
  let m = 0;
  for (let i = 0; i < d.length; i++) m = Math.max(m, Math.abs(d[i]));
  if (m) for (let i = 0; i < d.length; i++) d[i] *= peak / m;
  return d;
}

// Adds one resonance, shaken by the push `x`, to `out`. `level` is its own peak.
function ring(out, x, sr, hz, tau, level, at = 0) {
  const r = Math.exp(-1 / (sr * tau));
  const a1 = 2 * r * Math.cos((2 * Math.PI * hz) / sr);
  const a2 = -r * r;
  const n = Math.min(out.length - at, x.length + Math.ceil(sr * tau * 8));
  if (n <= 0) return;
  const y = new Float32Array(n);
  let y1 = 0;
  let y2 = 0;
  for (let i = 0; i < n; i++) {
    const v = (i < x.length ? x[i] : 0) + a1 * y1 + a2 * y2;
    y[i] = v - y2; // keep the ringing, drop the slow push itself: a speaker can't play it
    y2 = y1;
    y1 = v;
  }
  normalise(y, level);
  for (let i = 0; i < n; i++) out[at + i] += y[i];
}

// The push itself: a rounded bump of force, roughened because rubber and grit never press evenly.
function push(sr, seconds, rough, rand) {
  const n = Math.max(8, Math.floor(sr * seconds));
  const x = new Float32Array(n);
  for (let i = 0; i < n; i++) x[i] = Math.sin((Math.PI * i) / n) ** 2 * (1 + (rand() * 2 - 1) * rough);
  return x;
}

export function renderHit(sr, kind, layout = 'wishbone', rand = Math.random) {
  const h = HITS[kind];
  const s = LAYOUT_SOUND[layout] || LAYOUT_SOUND.wishbone;
  const out = new Float32Array(Math.floor(sr * h.len));
  const x = push(sr, h.push * (0.85 + rand() * 0.3), h.rough, rand);
  for (const [hz, tau, level, group] of h.modes) {
    const f = hz * (group === 'body' ? 1 : s.pitch) * (0.95 + rand() * 0.1);
    ring(out, x, sr, f, tau * (0.85 + rand() * 0.3), level * (group ? s[group] : 1) * (0.75 + rand() * 0.5));
  }
  // tread slap and grit: a puff of noise that gets duller as it dies
  let lp = 0;
  let lp2 = 0;
  let hp = 0;
  const slap = h.slap * 2.2;
  for (let i = 0; i < out.length; i++) {
    const t = i / sr;
    const env = Math.min(1, t / 0.0015) * (Math.exp(-t / 0.014) + 0.16 * Math.exp(-t / 0.07));
    if (t > 0.45 || (t > 0.01 && env < 1e-4)) break;
    const a = 1 - Math.exp((-2 * Math.PI * (180 + h.slapHz * Math.exp(-t / 0.03))) / sr);
    lp += a * (rand() * 2 - 1 - lp);
    lp2 += a * (lp - lp2);
    hp += 0.008 * (lp2 - hp);
    out[i] += (lp2 - hp) * env * slap;
  }
  // brackets, clips and trim shaking for a moment afterwards
  if (kind === 'tyre' || kind === 'stop' || kind === 'droop') {
    const count = Math.round(s.rattle * 11);
    for (let i = 0; i < count; i++) {
      const t = 0.022 + rand() ** 1.5 * 0.2;
      const level = s.rattle * 0.13 * Math.exp(-t / 0.09) * (0.4 + rand());
      const tick = push(sr, 0.0015, 0.6, rand);
      for (const hz of [410, 890, 1650]) ring(out, tick, sr, hz * (0.8 + rand() * 0.4), 0.006, level * (500 / (hz + 250)), Math.floor(t * sr));
    }
  }
  // no clicks: fade the last tenth
  const fade = Math.floor(out.length * 0.1);
  for (let i = 0; i < fade; i++) out[out.length - 1 - i] *= i / fade;
  return normalise(out, 1);
}

// One tiny slip of a rubber bushing. A creak is many of these, spaced by how far the arm has moved.
export function renderGrain(sr, rand = Math.random) {
  const out = new Float32Array(Math.floor(sr * 0.07));
  const x = push(sr, 0.003, 0.8, rand);
  for (const [hz, tau, level] of [[165, 0.009, 0.7], [340, 0.008, 1], [610, 0.006, 0.6], [1120, 0.004, 0.25]]) {
    ring(out, x, sr, hz * (0.93 + rand() * 0.14), tau, level * (0.6 + rand() * 0.8));
  }
  return normalise(out, 1);
}

// Tyre on tarmac: low rumble, the tyre's air cavity and the tread hum that peaks near 900 Hz. Loops without a seam.
export function renderRoad(sr, seconds = 5, rand = Math.random) {
  const n = Math.floor(sr * seconds);
  const over = Math.floor(sr * 0.4);
  const raw = new Float32Array(n + over);
  // [Hz, width as Q, level]; each band is noise through a two-pole resonator
  for (const [hz, q, level] of [[60, 0.9, 0.35], [105, 0.9, 0.6], [221, 5, 0.32], [420, 0.7, 0.45], [900, 0.9, 0.38], [1900, 0.7, 0.1]]) {
    const r = Math.exp((-Math.PI * hz) / q / sr);
    const a1 = 2 * r * Math.cos((2 * Math.PI * hz) / sr);
    const a2 = -r * r;
    const y = new Float32Array(raw.length);
    let y1 = 0;
    let y2 = 0;
    let sum = 0;
    for (let i = 0; i < y.length; i++) {
      const v = rand() * 2 - 1 + a1 * y1 + a2 * y2;
      y[i] = v - y2; // zero at 0 Hz and at the top, so each band stays a band
      y2 = y1;
      y1 = v;
      sum += y[i] * y[i];
    }
    const k = level / Math.sqrt(sum / y.length);
    for (let i = 0; i < y.length; i++) raw[i] += y[i] * k;
  }
  const out = raw.slice(0, n);
  for (let i = 0; i < over; i++) {
    const k = i / over;
    out[i] = raw[i] * Math.sqrt(k) + raw[n + i] * Math.sqrt(1 - k);
  }
  return normalise(out, 1);
}

// The little pump that fills air bags: one piston thumping about 40 times a second in a rubber-mounted metal can.
export function renderPump(sr, rand = Math.random) {
  const beats = 42;
  const out = new Float32Array(sr + Math.floor(sr * 0.1));
  for (let i = 0; i < beats; i++) {
    const at = Math.max(0, Math.floor(((i + (rand() - 0.5) * 0.08) / beats) * sr));
    const x = push(sr, 0.005, 0.9, rand);
    for (const [hz, tau, level] of [[84, 0.012, 0.6], [170, 0.01, 0.7], [390, 0.006, 0.45], [820, 0.004, 0.25], [1700, 0.002, 0.12]]) {
      ring(out, x, sr, hz * (0.97 + rand() * 0.06), tau, level * (0.8 + rand() * 0.4), at);
    }
  }
  const loop = out.slice(0, sr);
  for (let i = sr; i < out.length; i++) loop[i - sr] += out[i]; // the last beat rings on into the first, so there is no seam
  return normalise(loop, 1);
}

const VARIANTS = 4; // of every hit, so no two in a row are the same

class SuspensionSound {
  constructor() {
    this.buffers = new Map();
    this.turn = 0;
    this.nodes = null;
    this.wheels = [];
    this.onHide = () => { if (document.hidden) this.quiet(); };
  }

  buffer(key, render) {
    let b = this.buffers.get(key);
    if (!b) {
      const ctx = audio.ctx;
      const data = render(ctx.sampleRate);
      b = ctx.createBuffer(1, data.length, ctx.sampleRate);
      b.copyToChannel(data, 0);
      this.buffers.set(key, b);
    }
    return b;
  }

  // strength 0-1: harder hits are louder and brighter.
  hit(kind, strength, { layout = 'wishbone', pan = 0, level = 1 } = {}) {
    const ctx = audio.ctx;
    if (!ctx || !audio.enabled) return;
    const s = clamp(strength, 0.03);
    this.turn += 1;
    const v = this.turn % VARIANTS;
    const src = ctx.createBufferSource();
    src.buffer = this.buffer(`${kind}|${layout}|${v}`, (sr) => renderHit(sr, kind, layout));
    src.playbackRate.value = 0.95 + Math.random() * 0.1;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 0.5;
    lp.frequency.value = 650 * 11 ** s;
    const g = ctx.createGain();
    g.gain.value = 1.15 * level * s ** 0.75;
    const p = ctx.createStereoPanner();
    p.pan.value = pan;
    src.connect(lp).connect(g).connect(p).connect(audio.sfx());
    src.start();
  }

  // Used outside the lab (the menu transition).
  bump(strength) {
    if (audio.ensureContext()) this.hit('tyre', strength);
  }

  start() {
    const ctx = audio.ctx;
    const road = this.buffer('road', renderRoad);
    const loop = (offset) => {
      const src = ctx.createBufferSource();
      src.buffer = road;
      src.loop = true;
      src.start(0, offset);
      return src;
    };
    const rollSrc = loop(0);
    const roll = ctx.createBiquadFilter();
    roll.type = 'lowpass';
    roll.Q.value = 0.3;
    const rollGain = ctx.createGain();
    rollGain.gain.value = 0;
    rollSrc.connect(roll).connect(rollGain).connect(audio.sfx());

    // oil squirting through the damper valves: soft, wide noise, one per wheel
    const oil = [0, 1].map((i) => {
      const src = ctx.createBufferSource();
      src.buffer = audio.whiteBuffer;
      src.loop = true;
      src.start(0, i * 0.4);
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.Q.value = 0.7;
      const soft = ctx.createBiquadFilter();
      soft.type = 'lowpass';
      soft.frequency.value = 2600;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      const pan = ctx.createStereoPanner();
      src.connect(band).connect(soft).connect(gain).connect(pan).connect(audio.sfx());
      return { src, band, gain, pan };
    });
    // air bags: a hiss at the valve and the pump that fills them
    const level = () => { const g = ctx.createGain(); g.gain.value = 0; g.connect(audio.sfx()); return g; };
    const hissSrc = ctx.createBufferSource();
    hissSrc.buffer = audio.whiteBuffer;
    hissSrc.loop = true;
    const hissBand = ctx.createBiquadFilter();
    hissBand.type = 'bandpass';
    hissBand.frequency.value = 3400;
    hissBand.Q.value = 0.5;
    const hiss = level();
    hissSrc.connect(hissBand).connect(hiss);
    hissSrc.start();
    const pumpSrc = ctx.createBufferSource();
    pumpSrc.buffer = this.buffer('pump', renderPump);
    pumpSrc.loop = true;
    const pump = level();
    pumpSrc.connect(pump);
    pumpSrc.start();
    this.nodes = { rollSrc, roll, rollGain, oil, hissSrc, hiss, pumpSrc, pump };
    document.addEventListener('visibilitychange', this.onHide);
  }

  quiet() {
    if (!this.nodes) return;
    const now = audio.ctx.currentTime;
    this.nodes.rollGain.gain.setTargetAtTime(0, now, 0.04);
    for (const g of [this.nodes.hiss, this.nodes.pump, ...this.nodes.oil.map((o) => o.gain)]) g.gain.setTargetAtTime(0, now, 0.04);
  }

  /**
   * Once per frame, after the rig has moved everything.
   * layout: the lab's id. rolling = is there a road (the Manual plate only goes up and down). speed km/h, damper 0-100.
   * air: 1 = the pump is filling the bags, -1 = the valve is letting air out.
   * wheels: [{ pan, load, jolt, travel, travelV, bottom, top }]: load and jolt (the sudden part of the push from the road)
   * as a share of the parked wheel's load, travel in mm (> 0 = squashed), travelV in mm/s, bottom/top = at the end stops.
   */
  update(dt, { layout, rolling, rough, speed, damper, wheels, air = 0 }) {
    const ctx = audio.ctx;
    if (!ctx || ctx.state !== 'running' || dt <= 0) return;
    if (!audio.enabled) { this.quiet(); this.wheels = []; return; }
    if (!this.nodes) this.start();
    const sound = LAYOUT_SOUND[layout] || LAYOUT_SOUND.wishbone;
    const now = ctx.currentTime;
    if (wheels.length !== this.wheels.length) this.wheels = [];

    let grip = 0;
    wheels.forEach((w, i) => {
      const was = this.wheels[i];
      const next = { ...w, lastHit: was ? was.lastHit : 0, gap: was ? was.gap : 0, slip: was ? was.slip : 0 };
      if (was) this.feel(was, next, w, { dt, now, sound, layout });
      this.wheels[i] = next;
      grip += clamp(w.load, 0, 1.6) / wheels.length;

      const o = this.nodes.oil[i];
      const v = Math.abs(w.travelV);
      const flow = clamp((v - 30) / 650);
      o.pan.pan.value = w.pan;
      o.band.frequency.setTargetAtTime((w.travelV > 0 ? 520 : 820) + flow * 900, now, 0.02);
      o.gain.gain.setTargetAtTime(0.13 * flow ** 0.9 * (0.45 + damper / 90), now, 0.018);
    });
    for (let i = wheels.length; i < 2; i++) this.nodes.oil[i].gain.gain.setTargetAtTime(0, now, 0.03);

    this.nodes.hiss.gain.setTargetAtTime(air < 0 ? 0.16 : air > 0 ? 0.02 : 0, now, air < 0 ? 0.03 : 0.09);
    this.nodes.pump.gain.setTargetAtTime(air > 0 ? 0.2 : 0, now, 0.07);
    const fast = rolling ? clamp(speed / 90) : 0;
    this.nodes.roll.frequency.setTargetAtTime(260 + fast * 2600, now, 0.08);
    this.nodes.rollGain.gain.setTargetAtTime(0.3 * fast ** 1.2 * grip * (rough ? 1.7 : 1), now, 0.02);
  }

  // Compares this frame with the last one and plays what the parts did in between.
  feel(was, next, w, { dt, now, sound, layout }) {
    const at = { layout, pan: w.pan };

    // 1. the road hits the tyre: play it as the push peaks, so the strength is the real one
    if (was.jolt > 0.16 && w.jolt < was.jolt && now - was.lastHit > was.gap) {
      this.hit(was.jolt < 0.9 ? 'stone' : 'tyre', clamp(was.jolt / 2.2) ** 0.75, at);
      next.lastHit = now;
      next.gap = 0.055 + Math.random() * 0.05; // cobbles come too fast to hear one by one
    }

    // 2. the suspension runs out of travel
    const v = Math.abs(w.travelV);
    if (w.bottom && !was.bottom) this.hit('stop', clamp(Math.max(v, Math.abs(was.travelV)) / 1500, 0.2), at);
    if (w.top && !was.top) this.hit('droop', clamp(Math.max(v, Math.abs(was.travelV)) / 1500, 0.15), at);

    // 3. the load changes direction and the joints take up their play
    if (was.travel * w.travel < 0 && v > 220) this.hit('joint', clamp(v / 2200) * sound.clunk, { ...at, level: 0.6 });

    // 4. rubber sticks and slips as the arm swings; quick moves slide instead of creaking
    next.slip += Math.abs(w.travel - was.travel);
    const creak = sound.creak * clamp((260 - v) / 180) * clamp(v / 25) * clamp(Math.abs(w.travel) / 25);
    if (next.slip > 2.4) {
      if (creak > 0.03) this.creak(creak, dt, Math.min(3, Math.floor(next.slip / 2.4)), w.pan);
      next.slip = Math.random() * 1.6;
    }
  }

  creak(level, dt, count, pan) {
    const ctx = audio.ctx;
    for (let i = 0; i < count; i++) {
      const src = ctx.createBufferSource();
      src.buffer = this.buffer(`grain|${Math.floor(Math.random() * 6)}`, renderGrain);
      src.playbackRate.value = 0.85 + Math.random() * 0.3;
      const g = ctx.createGain();
      g.gain.value = 0.07 * level * (0.4 + Math.random() * 0.6);
      const p = ctx.createStereoPanner();
      p.pan.value = pan;
      src.connect(g).connect(p).connect(audio.sfx());
      src.start(ctx.currentTime + ((i + Math.random()) / count) * dt);
    }
  }

  stop() {
    this.wheels = [];
    const n = this.nodes;
    if (!n) return;
    this.quiet();
    this.nodes = null;
    document.removeEventListener('visibilitychange', this.onHide);
    const end = audio.ctx.currentTime + 0.3;
    for (const src of [n.rollSrc, n.hissSrc, n.pumpSrc]) src.stop(end);
    for (const o of n.oil) o.src.stop(end);
  }
}

export const suspensionSound = new SuspensionSound();
