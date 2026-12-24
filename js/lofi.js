// "Sunset lofi": the slow beat on the front page. 72 beats a minute, swung,
// made live from oscillators and noise like the rest of the music here.
//   createLofi(ctx, out, verb) -> { start, stop(fadeSeconds), setLevel }

const BPM = 72;
const S16 = 60 / BPM / 4;
const BAR = S16 * 16;
const SWING = 0.17; // how late the off-beats land, as part of a 16th pair
const LEVEL = 0.8;
const hz = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

// Abmaj9, Gm9, Fm9, Ebmaj9, then a turnaround through Bb13
const CHORDS = [
  { bass: 44, keys: [60, 63, 67, 70] },
  { bass: 43, keys: [58, 62, 65, 69] },
  { bass: 41, keys: [56, 60, 63, 67] },
  { bass: 39, keys: [55, 58, 62, 65] },
  { bass: 44, keys: [60, 63, 67, 70] },
  { bass: 43, keys: [58, 62, 65, 69] },
  { bass: 41, keys: [56, 60, 63, 67] },
  { bass: 46, keys: [56, 60, 62, 67] },
];

// a few lazy notes over the top: [16th step, midi note, length in steps]
const MELODY = [
  [[6, 79, 2], [8, 75, 6]],
  [[10, 74, 2], [12, 70, 4]],
  [[4, 72, 2], [6, 75, 2], [8, 79, 7]],
  [],
  [[6, 82, 2], [8, 79, 3], [11, 75, 5]],
  [[8, 77, 2], [10, 74, 6]],
  [[4, 72, 3], [8, 75, 2], [10, 72, 6]],
  [[6, 70, 2], [8, 74, 8]],
];

export function createLofi(ctx, out, verb) {
  const bus = ctx.createGain();
  bus.gain.value = 0;
  // worn tape: no deep rumble, no sharp top
  const tape = ctx.createBiquadFilter();
  tape.type = 'lowpass';
  tape.frequency.value = 7500;
  tape.Q.value = 0.4;
  const low = ctx.createBiquadFilter();
  low.type = 'highpass';
  low.frequency.value = 38;
  bus.connect(low).connect(tape).connect(out);

  const drums = ctx.createGain();
  drums.connect(bus);
  const music = ctx.createGain(); // dips a little under each kick
  music.connect(bus);
  const send = ctx.createGain();
  send.gain.value = 0.3;
  music.connect(send);
  // the reverb send follows the fade, so nothing rings on after stop()
  const sendFade = ctx.createGain();
  sendFade.gain.value = 0;
  send.connect(sendFade).connect(verb);

  const wobble = ctx.createOscillator(); // slow tape wobble, in cents
  wobble.frequency.value = 0.43;
  const wobbleAmt = ctx.createGain();
  wobbleAmt.gain.value = 7;
  wobble.connect(wobbleAmt);

  const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const nd = noise.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;

  // vinyl: soft hiss with a few small clicks, looped
  const vinyl = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
  const vd = vinyl.getChannelData(0);
  let lp = 0;
  for (let i = 0; i < vd.length; i++) {
    lp += 0.25 * ((Math.random() * 2 - 1) - lp);
    vd[i] = lp * 0.02;
  }
  for (let c = 0; c < 34; c++) {
    const at = Math.floor(Math.random() * (vd.length - 200));
    const a = 0.05 + Math.random() * 0.14;
    for (let i = 0; i < 90; i++) vd[at + i] += (Math.random() * 2 - 1) * a * Math.exp(-i / 14);
  }
  const vinylSrc = ctx.createBufferSource();
  vinylSrc.buffer = vinyl;
  vinylSrc.loop = true;
  const vinylGain = ctx.createGain();
  vinylGain.gain.value = 0.4;
  vinylSrc.connect(vinylGain).connect(bus);

  // electric piano: a sine whose edge comes from a second, quickly fading sine
  function key(t, midi, len, vel) {
    const f = hz(midi);
    const car = ctx.createOscillator();
    car.frequency.value = f;
    const mod = ctx.createOscillator();
    mod.frequency.value = f;
    const idx = ctx.createGain();
    idx.gain.setValueAtTime(f * 1.5 * vel, t);
    idx.gain.exponentialRampToValueAtTime(f * 0.12, t + 0.9);
    mod.connect(idx).connect(car.frequency);
    const tine = ctx.createOscillator();
    tine.frequency.value = f * 4;
    const tg = ctx.createGain();
    tg.gain.setValueAtTime(0.09 * vel, t);
    tg.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.16 * vel, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.065 * vel, t + Math.max(0.2, len * 0.8));
    g.gain.exponentialRampToValueAtTime(0.0001, t + len + 0.35);
    wobbleAmt.connect(car.detune);
    wobbleAmt.connect(mod.detune);
    car.connect(g);
    tine.connect(tg).connect(g);
    g.connect(music);
    for (const o of [car, mod, tine]) { o.start(t); o.stop(t + len + 0.4); }
    car.onended = () => { try { wobbleAmt.disconnect(car.detune); wobbleAmt.disconnect(mod.detune); } catch (_) {} g.disconnect(); };
  }

  function bass(t, midi, len, vel) {
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.value = hz(midi);
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 420;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.24 * vel, t + 0.02);
    g.gain.setValueAtTime(0.24 * vel, t + len * 0.6);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(f).connect(g).connect(music);
    o.start(t);
    o.stop(t + len + 0.02);
  }

  function hit(t, dur, type, freq, q, gain) {
    const s = ctx.createBufferSource();
    s.buffer = noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(drums);
    s.start(t, Math.random() * 0.5, dur + 0.02);
  }

  function kick(t, vel) {
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(118, t);
    o.frequency.exponentialRampToValueAtTime(49, t + 0.09);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.5 * vel, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    o.connect(g).connect(drums);
    o.start(t);
    o.stop(t + 0.32);
    music.gain.setValueAtTime(1, t);
    music.gain.linearRampToValueAtTime(0.72, t + 0.03);
    music.gain.linearRampToValueAtTime(1, t + 0.3);
  }

  function snare(t, vel) {
    hit(t, 0.17, 'bandpass', 1700, 0.6, 0.85 * vel);
    hit(t, 0.05, 'highpass', 3200, 0.5, 0.2 * vel);
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(205, t);
    o.frequency.exponentialRampToValueAtTime(160, t + 0.08);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.16 * vel, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
    o.connect(g).connect(drums);
    o.start(t);
    o.stop(t + 0.13);
  }

  function playBar(n, t0) {
    const i = n % 8;
    const c = CHORDS[i];
    const at = (step) => t0 + (step + (step % 2 ? SWING * 2 : 0)) * S16;
    // chord, gently strummed, with a softer push later in the bar
    c.keys.forEach((m, j) => key(at(0) + j * 0.018, m, BAR * 0.56, 0.95));
    c.keys.slice(1).forEach((m, j) => key(at(10) + j * 0.014, m, BAR * 0.3, 0.6));
    bass(at(0), c.bass, S16 * 6, 1);
    bass(at(10), c.bass, S16 * 4, 0.8);
    // let the first bar breathe: just the piano and bass
    if (n > 0) {
      kick(at(0), 1);
      kick(at(10), 0.8);
      if (i % 2) kick(at(7), 0.5);
      snare(at(4) + 0.012, 1);
      snare(at(12) + 0.012, 1);
      if (i === 7) snare(at(15), 0.35);
      for (let s = 0; s < 16; s += 2) hit(at(s), 0.045, 'highpass', 6500, 0.6, s % 4 ? 0.2 : 0.12);
      if (i % 2 === 0) hit(at(11), 0.03, 'highpass', 6500, 0.6, 0.09);
    }
    if (n > 1) for (const [s, m, len] of MELODY[i]) key(at(s) + 0.02, m, len * S16, 0.62);
  }

  let timer = null, nextBar = 0, n = 0, begun = false, gone = false;
  function tick() {
    // book well ahead, so a busy frame or a slow timer never drops a beat
    if (nextBar < ctx.currentTime - 0.1) nextBar = ctx.currentTime + 0.05;
    while (nextBar < ctx.currentTime + 1.4) { playBar(n++, nextBar); nextBar += BAR; }
  }
  function fade(to, seconds) {
    for (const [g, v] of [[bus.gain, to], [sendFade.gain, to / LEVEL]]) {
      g.cancelScheduledValues(ctx.currentTime);
      g.setValueAtTime(g.value, ctx.currentTime);
      g.linearRampToValueAtTime(v, ctx.currentTime + Math.max(0.02, seconds));
    }
  }

  return {
    playBar, bar: BAR, // used for offline test renders
    setLevel: (on, seconds = 0.4) => fade(on ? LEVEL : 0, seconds),
    start(fadeIn = 0.5) {
      if (begun || gone) return;
      begun = true;
      wobble.start();
      vinylSrc.start();
      nextBar = ctx.currentTime + 0.06;
      fade(LEVEL, fadeIn);
      tick();
      timer = setInterval(tick, 250);
    },
    stop(fadeOut = 1.5) {
      if (gone) return;
      gone = true;
      clearInterval(timer);
      if (!begun) return;
      fade(0, fadeOut);
      setTimeout(() => {
        try { wobble.stop(); vinylSrc.stop(); } catch (_) {}
        bus.disconnect();
        sendFade.disconnect();
        tape.disconnect();
      }, fadeOut * 1000 + 200);
    },
  };
}
