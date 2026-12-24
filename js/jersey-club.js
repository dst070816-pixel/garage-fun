// The Jersey club playlist: ten original tracks, made live from oscillators and noise
// like the rest of the music here (no samples, no real songs).
//   JERSEY_TRACKS          the tracks, 32 bars each
//   playJerseyStep(a, track, step, t, stepDur)   a = the audio object from audio.js
//
// What makes it Jersey club: 134-146 bpm, five kicks to the bar (three on the beat, then
// two that skip ahead), claps, chopped-up voices and a squeak. The squeak is a car spring.
//
// Notes are scale steps, not frequencies: 0 is the key note, 7 is the same note an octave up.
// So nothing can be out of key.

const SCALES = {
  minor: [0, 2, 3, 5, 7, 8, 10],
  major: [0, 2, 4, 5, 7, 9, 11],
  dorian: [0, 2, 3, 5, 7, 9, 10],
};
const hz = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

const BOUNCE = [0, 4, 8, 11, 14];        // the classic five
const SKIP = [0, 4, 8, 10.667, 13.333];  // same, but the end is a true triplet
const PUSH = [0, 4, 7, 11, 14];
const ROLL = [0, 4, 8, 11, 12.5, 14];

// Per track:
//   roots   the chord for each of 4 bars        chordHits  [step, length] of each chord hit; none = long pad
//   lead    4 bars of [step, note, length]
//   bass    [step, length, note above the chord's root, slide to]
//   chops   [step, note, vowel]                 squeaks    steps   (both alternate through their bars)
export const JERSEY_TRACKS = [
  {
    name: 'Squeaky Spring Bounce (Classic Club)', bpm: 138, key: 53, scale: 'minor',
    roots: [5, 6, 0, 0], kicks: [BOUNCE, BOUNCE, BOUNCE, SKIP],
    chordHits: [[0, 3], [6, 2], [11, 3]], chordVoice: 'saw',
    lead: [
      [[0, 9, 2], [3, 7, 2], [6, 4, 2], [8, 7, 3], [12, 9, 3]],
      [[0, 10, 2], [3, 8, 2], [6, 6, 2], [8, 8, 3], [12, 10, 3]],
      [[0, 11, 2], [3, 9, 2], [6, 7, 2], [8, 9, 3], [12, 7, 3]],
      [[0, 7, 2], [3, 4, 2], [6, 7, 2], [10, 6, 2], [12, 4, 4]],
    ],
    leadVoice: 'pluck',
    bass: [[0, 3, 0], [8, 2, 0], [11, 2, 0], [14, 2, 0]],
    chops: [[[2, 7, 'e'], [6, 7, 'e'], [10, 9, 'a']], [[2, 7, 'e'], [6, 7, 'e'], [10, 6, 'o'], [13, 7, 'a']]],
    squeaks: [[0, 2, 4, 6, 8, 10, 12, 14]],
  },
  {
    name: 'Penguin Pit Stop (Icy Bells)', bpm: 140, key: 57, scale: 'minor',
    roots: [0, 5, 2, 6], kicks: [BOUNCE, SKIP],
    chordHits: null, chordVoice: 'saw',
    lead: [
      [[0, 7, 2], [2, 9, 2], [4, 11, 4], [10, 9, 2], [12, 7, 4]],
      [[0, 9, 2], [2, 7, 2], [4, 12, 4], [10, 11, 2], [12, 9, 4]],
      [[0, 9, 2], [2, 11, 2], [4, 13, 4], [10, 11, 2], [12, 9, 4]],
      [[0, 8, 2], [2, 10, 2], [4, 13, 3], [8, 12, 2], [10, 10, 2], [12, 8, 4]],
    ],
    leadVoice: 'bell',
    bass: [[0, 6, 0], [8, 3, 0], [11, 3, 0], [14, 2, 0]],
    chops: [[[4, 9, 'u'], [7, 11, 'u']], [[4, 9, 'u'], [12, 7, 'o'], [14, 9, 'u']]],
    squeaks: [[], [10, 12]],
  },
  {
    name: 'Bubblegum Bumpers (Bubbly)', bpm: 142, key: 60, scale: 'major',
    roots: [3, 4, 5, 0], kicks: [BOUNCE, BOUNCE, PUSH, ROLL],
    chordHits: [[2, 2], [6, 2], [10, 2], [14, 2]], chordVoice: 'bubble',
    lead: [
      [[0, 7, 1], [2, 9, 1], [3, 10, 2], [6, 12, 2], [9, 10, 1], [11, 9, 2], [14, 7, 2]],
      [[0, 8, 1], [2, 11, 1], [3, 13, 2], [6, 11, 2], [9, 13, 1], [11, 11, 2], [14, 8, 2]],
      [[0, 9, 1], [2, 11, 1], [3, 12, 2], [6, 14, 2], [9, 12, 1], [11, 11, 2], [14, 9, 2]],
      [[0, 11, 1], [2, 9, 1], [3, 7, 2], [6, 9, 2], [9, 11, 1], [11, 9, 2], [14, 7, 2]],
    ],
    leadVoice: 'bubble',
    bass: [[0, 2, 0], [4, 2, 0], [8, 2, 0], [11, 2, 7], [14, 2, 0]],
    chops: [[[0, 7, 'i'], [3, 9, 'i'], [8, 11, 'a']], [[0, 7, 'i'], [3, 9, 'i'], [6, 7, 'i'], [12, 11, 'e'], [14, 9, 'e']]],
    squeaks: [[], [2, 4, 6]],
  },
  {
    name: 'Hippo on Hydraulics (Mega Bass)', bpm: 134, key: 55, scale: 'minor',
    roots: [0, 0, 5, 6], kicks: [BOUNCE, ROLL],
    chordHits: [[0, 2], [11, 2]], chordVoice: 'brass',
    lead: [
      [[4, 7, 1], [6, 7, 1], [7, 9, 2]],
      [[4, 7, 1], [6, 7, 1], [7, 4, 2], [12, 6, 3]],
      [[4, 7, 1], [6, 7, 1], [7, 9, 2]],
      [[4, 8, 1], [6, 8, 1], [7, 10, 2], [12, 8, 3]],
    ],
    leadVoice: 'pluck',
    bass: [[0, 7, 0, 7], [8, 3, 0], [11, 5, 4, 0]],
    chops: [[[2, 0, 'o'], [10, 0, 'o']], [[2, 0, 'o'], [10, 2, 'o'], [13, 0, 'a']]],
    squeaks: [[12, 14], []],
  },
  {
    name: 'Disco Dipstick (Disco Club)', bpm: 136, key: 57, scale: 'dorian',
    roots: [0, 3, 6, 2], kicks: [BOUNCE, BOUNCE, BOUNCE, SKIP],
    chordHits: [[0, 1], [3, 1], [6, 2], [10, 1], [13, 2]], chordVoice: 'keys',
    lead: [
      [[0, 11, 3], [4, 9, 2], [6, 7, 2], [8, 9, 6]],
      [[0, 12, 3], [4, 10, 2], [6, 9, 2], [8, 10, 6]],
      [[0, 13, 3], [4, 10, 2], [6, 8, 2], [8, 10, 6]],
      [[0, 11, 3], [4, 9, 2], [6, 8, 2], [8, 9, 3], [12, 8, 4]],
    ],
    leadVoice: 'strings',
    bass: [[0, 2, 0], [2, 2, 7], [4, 2, 0], [6, 2, 7], [8, 2, 0], [10, 1, 7], [11, 2, 0], [14, 2, 4]],
    chops: [[[4, 11, 'a'], [12, 11, 'a']], [[4, 11, 'a'], [10, 9, 'o'], [12, 7, 'a'], [14, 9, 'e']]],
    squeaks: [[], [], [], [8, 10, 12, 14]],
  },
  {
    name: 'Midnight Milkshake (Smooth)', bpm: 135, key: 58, scale: 'major',
    roots: [3, 2, 1, 0], kicks: [BOUNCE, SKIP],
    chordHits: [[0, 7], [8, 3], [11, 5]], chordVoice: 'keys',
    lead: [
      [],
      [[6, 9, 2], [8, 11, 3], [12, 8, 4]],
      [[4, 10, 2], [6, 8, 2], [8, 7, 3], [12, 5, 4]],
      [[4, 6, 2], [6, 7, 2], [8, 9, 6]],
    ],
    leadVoice: 'keys',
    bass: [[0, 6, 0], [8, 3, 0], [11, 3, 0], [14, 2, 1]],
    chops: [[[2, 9, 'u'], [3, 9, 'u'], [6, 7, 'o']], [[2, 9, 'u'], [3, 9, 'u'], [10, 11, 'a'], [14, 9, 'o']]],
    squeaks: [[], [12, 14]],
  },
  {
    name: 'Hedgehog Handbrake Turn (Turbo Speed)', bpm: 146, key: 52, scale: 'minor',
    roots: [0, 0, 3, 4], kicks: [ROLL, BOUNCE, ROLL, SKIP],
    chordHits: [[0, 1], [3, 1], [6, 1], [8, 1], [11, 1], [14, 1]], chordVoice: 'saw',
    lead: [
      [[0, 7, 1], [1, 7, 1], [3, 9, 1], [4, 7, 1], [6, 11, 1], [8, 9, 1], [9, 9, 1], [11, 7, 1], [14, 6, 1]],
      [[0, 7, 1], [1, 7, 1], [3, 9, 1], [4, 7, 1], [6, 13, 1], [8, 11, 1], [11, 9, 1], [14, 11, 1]],
      [[0, 10, 1], [1, 10, 1], [3, 12, 1], [4, 10, 1], [6, 14, 1], [8, 12, 1], [9, 12, 1], [11, 10, 1], [14, 9, 1]],
      [[0, 11, 1], [1, 11, 1], [3, 13, 1], [4, 11, 1], [6, 15, 1], [8, 13, 1], [11, 11, 1], [14, 8, 1]],
    ],
    leadVoice: 'pluck',
    bass: [[0, 3, 0], [4, 3, 0], [8, 2, 0], [11, 3, 0, 7], [14, 2, 0]],
    chops: [[[2, 7, 'e'], [3, 7, 'e'], [6, 7, 'e'], [14, 9, 'e']], [[2, 7, 'e'], [3, 7, 'e'], [10, 11, 'a'], [11, 11, 'a'], [12, 11, 'a']]],
    squeaks: [[], [0, 2, 4, 6, 8, 10, 12, 14]],
  },
  {
    name: 'Flamingo Flat Tyre (Tropical)', bpm: 137, key: 55, scale: 'major',
    roots: [0, 4, 5, 3], kicks: [BOUNCE, PUSH],
    chordHits: [[2, 2], [5, 1], [8, 2], [11, 1], [14, 2]], chordVoice: 'marimba',
    lead: [
      [[0, 11, 2], [3, 9, 2], [6, 7, 2], [8, 9, 1], [10, 11, 2], [13, 9, 2]],
      [[0, 11, 2], [3, 8, 2], [6, 6, 2], [8, 8, 1], [10, 11, 2], [13, 13, 2]],
      [[0, 12, 2], [3, 9, 2], [6, 7, 2], [8, 9, 1], [10, 12, 2], [13, 14, 2]],
      [[0, 12, 2], [3, 10, 2], [6, 7, 2], [8, 10, 1], [10, 9, 2], [13, 8, 2]],
    ],
    leadVoice: 'marimba',
    bass: [[0, 3, 0], [6, 2, 4], [8, 2, 0], [11, 2, 4], [14, 2, 0]],
    chops: [[[4, 7, 'o'], [6, 9, 'e'], [12, 11, 'o']], [[4, 7, 'o'], [6, 9, 'e'], [10, 11, 'e'], [11, 11, 'e'], [14, 7, 'o']]],
    squeaks: [[], [], [8, 10], []],
  },
  {
    name: 'Raccoon on the Roundabout (Sneaky)', bpm: 139, key: 50, scale: 'minor',
    roots: [0, 5, 3, 4], kicks: [BOUNCE, SKIP, BOUNCE, ROLL],
    chordHits: null, chordVoice: 'saw',
    lead: [
      [[0, 14, 2], [4, 11, 2], [6, 9, 2], [8, 11, 2], [12, 7, 3]],
      [[0, 14, 2], [4, 12, 2], [6, 9, 2], [8, 12, 2], [12, 7, 3]],
      [[0, 14, 2], [4, 12, 2], [6, 10, 2], [8, 12, 2], [12, 9, 3]],
      [[0, 13, 2], [4, 11, 2], [6, 8, 2], [8, 11, 2], [10, 8, 2], [12, 6, 3]],
    ],
    leadVoice: 'bell',
    bass: [[0, 3, 0], [3, 3, 0], [8, 3, 0], [11, 3, 0, -3], [14, 2, 0]],
    chops: [[[2, 7, 'o'], [10, 4, 'u']], [[2, 7, 'o'], [7, 9, 'u'], [10, 4, 'u'], [14, 7, 'u']]],
    squeaks: [[6, 14]],
  },
  {
    name: 'Wobbly Wheel Wiggle (Party Horns)', bpm: 141, key: 56, scale: 'dorian',
    roots: [0, 0, 3, 6], kicks: [BOUNCE, BOUNCE, ROLL, SKIP],
    chordHits: [[4, 1], [12, 1]], chordVoice: 'keys',
    lead: [
      [[0, 7, 2], [3, 7, 2], [6, 9, 2], [8, 11, 3], [12, 9, 1], [14, 7, 2]],
      [[0, 7, 2], [3, 7, 2], [6, 9, 2], [8, 7, 3], [14, 6, 2]],
      [[0, 10, 2], [3, 10, 2], [6, 12, 2], [8, 14, 3], [12, 12, 1], [14, 10, 2]],
      [[0, 13, 2], [3, 13, 2], [6, 10, 2], [8, 8, 3], [12, 6, 4]],
    ],
    leadVoice: 'brass',
    bass: [[0, 2, 0], [4, 2, 0], [8, 2, 0], [11, 2, 0], [14, 2, 4]],
    chops: [[[4, 7, 'e'], [12, 7, 'e']], [[4, 7, 'e'], [10, 7, 'a'], [11, 9, 'a'], [12, 11, 'e']]],
    squeaks: [[2, 6, 10, 14], []],
  },
].map((t) => ({ ...t, style: 'jersey', swing: 0 }));

const note = (tr, degree) => {
  const s = SCALES[tr.scale];
  return tr.key + 12 * Math.floor(degree / 7) + s[((degree % 7) + 7) % 7];
};
// keep a note inside one octave from `low`, so chords sit together and the bass never booms or squeals
const fold = (midi, low) => low + ((((midi - low) % 12) + 12) % 12);

// 32 bars: start gently, bounce, breathe, bounce harder, wind down
function section(bar) {
  if (bar < 4) return 'intro';
  if (bar < 12) return 'bounce';
  if (bar < 16) return 'breather';
  if (bar < 28) return 'big';
  return 'outro';
}

export function playJerseyStep(a, tr, step, t, stepDur) {
  const s = step % 16;
  const bar = Math.floor(step / 16) % 32;
  const at = (pos) => t + (pos - s) * stepDur;
  // patterns may sit between steps (triplets); each is booked by the step it falls in
  const here = (pos) => Math.floor(pos) === s;
  const part = section(bar);
  const full = part === 'bounce' || part === 'big';
  const lastBar = bar === 3 || bar === 11 || bar === 15 || bar === 27 || bar === 31;
  const drums = a.musicIn;
  const root = tr.roots[bar % 4];

  // kick: the five-kick bounce; only the three plain beats while the track winds down
  const pattern = tr.kicks[bar % tr.kicks.length];
  if (full || part === 'outro') {
    for (const k of pattern) {
      if (!here(k) || (bar === 31 && k >= 8)) continue;
      kick(a, drums, at(k), k > 8 ? 0.9 : 1);
      a.duck.gain.cancelScheduledValues(at(k));
      a.duck.gain.setValueAtTime(0.4, at(k));
      a.duck.gain.setTargetAtTime(1, at(k) + 0.02, 0.05);
    }
  }

  // claps on 2 and 4, a rising roll into each new part
  if (part !== 'intro' || bar >= 2) {
    if ((s === 4 || s === 12) && !(lastBar && s === 12)) clap(a, drums, t, part === 'breather' ? 0.6 : 1);
  }
  if (lastBar && s >= 8 && bar !== 31) {
    const v = 0.3 + (s - 8) * 0.07;
    rim(a, drums, t, v, 1 + (s - 8) * 0.05);
    if (s >= 12) rim(a, drums, t + stepDur / 2, v * 0.8, 1 + (s - 8) * 0.05);
  }
  // hats: off-beats, then busier in the last part
  if (part !== 'intro' && part !== 'breather') {
    if (s % 4 === 2) a.musicHat(drums, t, 1.3, part === 'big' && s === 14);
    else if (part === 'big' && s % 2 === 1) a.musicHat(drums, t, 0.5, false);
  }
  // an air wrench instead of a cymbal crash at the start of each part
  if (s === 0 && (bar === 4 || bar === 16)) {
    wrench(a, drums, t);
    a.noise(drums, t, 1.2, { type: 'highpass', freq: 5000, gain: 0.07, white: true });
    a.noise(a.musicVerbSend, t, 1.2, { type: 'highpass', freq: 5000, gain: 0.04, white: true });
  }

  // the squeaky spring
  const sq = tr.squeaks[bar % tr.squeaks.length];
  if (part !== 'breather' && bar >= 2 && sq.includes(s)) squeak(a, drums, t, sq.indexOf(s) % 2 === 0);

  // bass
  if (full) {
    for (const [pos, len, up, slide] of tr.bass) {
      if (pos !== s) continue;
      const base = fold(note(tr, root), 33);
      const lift = (d) => note(tr, root + d) - note(tr, root);
      bass(a, t, hz(base + lift(up)), slide === undefined ? null : hz(base + lift(slide)), len * stepDur);
    }
  }

  // chords
  const chord = [0, 2, 4, 6].map((d) => fold(note(tr, root + d), 55));
  if (tr.chordHits && part !== 'breather') {
    for (const [pos, len] of tr.chordHits) {
      if (pos === s) for (const m of chord) VOICES[tr.chordVoice](a, a.duck, t, hz(m), len * stepDur, 0.95);
    }
  } else if (s === 0) {
    a.musicPad(t, chord.map(hz), stepDur * 16, part === 'intro');
  }

  // tune: it leads the start and the breather, and comes back in the last part
  if (part !== 'outro' && !(part === 'bounce' && bar < 8)) {
    for (const [pos, deg, len] of tr.lead[bar % 4]) {
      if (pos !== s) continue;
      let m = note(tr, deg);
      while (m < 64) m += 12;
      while (m > 88) m -= 12;
      VOICES[tr.leadVoice](a, a.duck, t, hz(m), len * stepDur, 2);
    }
  }

  // chopped-up voice
  if (part !== 'breather' && bar >= 2) {
    for (const [pos, deg, vowel] of tr.chops[bar % tr.chops.length]) {
      if (pos === s) chop(a, a.duck, t, hz(fold(note(tr, deg), 60)), vowel, stepDur * 1.6);
    }
  }
}

// ---------- drums ----------

function kick(a, out, t, v) {
  const ctx = a.ctx;
  const o = ctx.createOscillator();
  o.frequency.setValueAtTime(210, t);
  o.frequency.exponentialRampToValueAtTime(62, t + 0.045);
  o.frequency.exponentialRampToValueAtTime(46, t + 0.2);
  const drive = ctx.createWaveShaper();
  drive.curve = a.createWarmSaturationCurve(2.4);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(0.64 * v, t + 0.002);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
  o.connect(drive).connect(g).connect(out);
  o.start(t);
  o.stop(t + 0.26);
  a.noise(out, t, 0.014, { type: 'bandpass', freq: 2600, q: 0.8, gain: 0.2 * v, attack: 0.0005, white: true });
}

function clap(a, out, t, v) {
  // several hands, never quite together
  for (const [d, g] of [[0, 0.16], [0.011, 0.14], [0.023, 0.2]]) {
    a.noise(out, t + d, d > 0.02 ? 0.13 : 0.02, { type: 'bandpass', freq: 1500, q: 1.1, gain: g * v * 3, attack: 0.0008, white: true });
  }
  a.noise(a.musicVerbSend, t + 0.02, 0.12, { type: 'bandpass', freq: 1800, q: 0.8, gain: 0.16 * v, white: true });
}

function rim(a, out, t, v, up) {
  a.tone(out, t, 0.05, { type: 'triangle', freq: 420 * up, freqEnd: 300 * up, gain: 0.16 * v });
  a.noise(out, t, 0.06, { type: 'bandpass', freq: 3200 * up, q: 0.8, gain: 0.2 * v, white: true });
}

function wrench(a, out, t) {
  for (let i = 0; i < 9; i++) {
    a.noise(out, t + i * 0.021, 0.018, { type: 'bandpass', freq: 2100, q: 2.5, gain: 0.13 * (1 - i * 0.07), attack: 0.0008, white: true });
  }
}

// A car spring pressed down and let go: up-squeak, down-squeak.
function squeak(a, out, t, down) {
  const ctx = a.ctx;
  const [f0, f1, f2] = down ? [980, 1500, 1320] : [1240, 1020, 860];
  const o = ctx.createOscillator();
  o.type = 'triangle';
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(f1, t + 0.05);
  o.frequency.exponentialRampToValueAtTime(f2, t + 0.1);
  const rasp = ctx.createOscillator(); // metal catching on metal
  rasp.type = 'sawtooth';
  rasp.frequency.value = down ? 96 : 78;
  const depth = ctx.createGain();
  depth.gain.value = 150;
  rasp.connect(depth).connect(o.frequency);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(0.095, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
  o.connect(g).connect(out);
  for (const n of [o, rasp]) { n.start(t); n.stop(t + 0.12); }
}

// ---------- bass and voice ----------

function bass(a, t, freq, slideTo, len) {
  const ctx = a.ctx;
  const end = t + len * 0.95;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(0.15, t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.085, end - 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, end + 0.03);
  // driven, so small tablet speakers still play a bass line
  const drive = ctx.createWaveShaper();
  drive.curve = a.createWarmSaturationCurve(3.2);
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 900;
  drive.connect(lp).connect(g).connect(a.duck);
  for (const [type, mult, level] of [['sine', 1, 0.7], ['triangle', 2, 0.16]]) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq * mult, t);
    if (slideTo) {
      o.frequency.setValueAtTime(freq * mult, t + len * 0.45);
      o.frequency.exponentialRampToValueAtTime(slideTo * mult, t + len * 0.75);
    }
    const lv = ctx.createGain();
    lv.gain.value = level;
    o.connect(lv).connect(drive);
    o.start(t);
    o.stop(end + 0.05);
  }
}

// A sung vowel: a buzzing "voice box" through the three resonances a mouth makes.
const VOWELS = {
  a: [850, 1350, 2800],
  e: [540, 2050, 2850],
  i: [340, 2500, 3200],
  o: [500, 920, 2650],
  u: [370, 850, 2500],
};
function chop(a, out, t, freq, vowel, len) {
  const ctx = a.ctx;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(0.42, t + 0.014);
  g.gain.setValueAtTime(0.38, t + len * 0.6);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  g.connect(out);
  const room = ctx.createGain();
  room.gain.value = 0.35;
  g.connect(room).connect(a.musicVerbSend);
  const mouth = VOWELS[vowel].map((f, i) => {
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = f;
    bp.Q.value = [6, 9, 11][i];
    const lv = ctx.createGain();
    lv.gain.value = [1, 0.75, 0.35][i];
    bp.connect(lv).connect(g);
    return bp;
  });
  for (const cents of [-8, 8]) {
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.detune.value = cents;
    o.frequency.setValueAtTime(freq * 0.9, t); // scoops up into the note
    o.frequency.exponentialRampToValueAtTime(freq, t + 0.035);
    for (const bp of mouth) o.connect(bp);
    o.start(t);
    o.stop(t + len + 0.02);
  }
  // breath at the front, like the h in "hey"
  a.noise(g, t, 0.035, { type: 'bandpass', freq: 2200, q: 0.8, gain: 0.25, white: true });
}

// ---------- instruments: (a, out, t, freq, length, volume) ----------

// two-operator bell / electric piano / mallet: a sine with a second sine shaking it
function struck(ratio, bite, ring, level) {
  return (a, out, t, f, len, v) => {
    const ctx = a.ctx;
    const dur = Math.max(ring, len);
    const car = ctx.createOscillator();
    car.frequency.value = f;
    const mod = ctx.createOscillator();
    mod.frequency.value = f * ratio;
    const idx = ctx.createGain();
    idx.gain.setValueAtTime(f * bite, t);
    idx.gain.exponentialRampToValueAtTime(f * bite * 0.05, t + dur * 0.5);
    mod.connect(idx).connect(car.frequency);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(level * v, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    car.connect(g);
    sendOut(a, g, out, 0.4);
    for (const o of [car, mod]) { o.start(t); o.stop(t + dur + 0.02); }
  };
}

// saws through a closing filter
function saws({ detune, open, shut, attack, level, tail, q = 1, type = 'sawtooth' }) {
  return (a, out, t, f, len, v) => {
    const ctx = a.ctx;
    const end = t + len + tail;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = q;
    lp.frequency.setValueAtTime(attack > 0.01 ? shut : open, t);
    if (attack > 0.01) lp.frequency.exponentialRampToValueAtTime(open, t + attack * 1.5);
    lp.frequency.exponentialRampToValueAtTime(shut, end);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(level * v, t + attack);
    g.gain.exponentialRampToValueAtTime(level * v * 0.5, t + Math.max(attack + 0.01, len));
    g.gain.exponentialRampToValueAtTime(0.0001, end);
    lp.connect(g);
    sendOut(a, g, out, 0.35);
    for (const d of detune) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = f;
      o.detune.value = d;
      o.connect(lp);
      o.start(t);
      o.stop(end + 0.02);
    }
  };
}

function bubble(a, out, t, f, len, v) {
  const ctx = a.ctx;
  const o = ctx.createOscillator();
  o.frequency.setValueAtTime(f * 0.6, t);
  o.frequency.exponentialRampToValueAtTime(f, t + 0.03);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(0.13 * v, t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
  o.connect(g);
  a.tone(g, t, 0.08, { type: 'square', freq: f * 2, gain: 0.12 });
  sendOut(a, g, out, 0.35);
  o.start(t);
  o.stop(t + 0.26);
}

function sendOut(a, node, out, wet) {
  node.connect(out);
  const send = a.ctx.createGain();
  send.gain.value = wet;
  node.connect(send).connect(a.musicVerbSend);
}

const VOICES = {
  bell: struck(3.5, 1.6, 0.9, 0.1),
  keys: struck(1, 1.3, 0.5, 0.11),
  marimba: struck(4, 0.9, 0.32, 0.14),
  bubble,
  pluck: saws({ detune: [-6, 6], open: 4200, shut: 500, attack: 0.003, level: 0.055, tail: 0.12, q: 2 }),
  saw: saws({ detune: [-10, 10], open: 3200, shut: 500, attack: 0.004, level: 0.045, tail: 0.1 }),
  brass: saws({ detune: [-7, 0, 7], open: 2600, shut: 700, attack: 0.025, level: 0.055, tail: 0.07 }),
  strings: saws({ detune: [-12, 0, 12], open: 3800, shut: 1400, attack: 0.05, level: 0.04, tail: 0.18 }),
};
