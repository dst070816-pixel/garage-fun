// Garage workbench toys on the main menu: tap them and they move and make noises.
import { audio } from './audio.js?v=11';

const SVG = {
  horn: `<svg viewBox="0 0 100 80" aria-hidden="true">
    <defs>
      <radialGradient id="tk-bulb" cx="35%" cy="35%" r="70%"><stop offset="0" stop-color="#ff8a8a"/><stop offset=".6" stop-color="#d42020"/><stop offset="1" stop-color="#6e0a0a"/></radialGradient>
      <linearGradient id="tk-brass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff1b0"/><stop offset=".45" stop-color="#d6a632"/><stop offset="1" stop-color="#7a5510"/></linearGradient>
    </defs>
    <g class="tk-bulb"><ellipse cx="22" cy="44" rx="17" ry="20" fill="url(#tk-bulb)" stroke="#3a0505" stroke-width="2"/><ellipse cx="16" cy="36" rx="5" ry="7" fill="#fff" opacity=".35"/></g>
    <rect x="36" y="38" width="14" height="12" rx="2" fill="url(#tk-brass)" stroke="#4a3208" stroke-width="1.5"/>
    <path d="M50 40 Q66 36 72 22 L94 12 L94 72 L72 62 Q66 48 50 48 Z" fill="url(#tk-brass)" stroke="#4a3208" stroke-width="2"/>
    <ellipse cx="94" cy="42" rx="4" ry="30" fill="#5a3e0a"/>
  </svg>`,
  lights: `<svg viewBox="0 0 60 100" aria-hidden="true">
    <rect x="26" y="78" width="8" height="20" fill="#3b4250"/>
    <rect x="8" y="4" width="44" height="80" rx="10" fill="#1d222b" stroke="#090b0e" stroke-width="2"/>
    <rect x="12" y="8" width="36" height="72" rx="8" fill="#2a303b"/>
    <circle class="tk-red" cx="30" cy="22" r="9"/><circle class="tk-amber" cx="30" cy="44" r="9"/><circle class="tk-green" cx="30" cy="66" r="9"/>
  </svg>`,
  spanner: `<svg viewBox="0 0 100 100" aria-hidden="true">
    <defs><linearGradient id="tk-steel" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f4f7fb"/><stop offset=".5" stop-color="#9aa4b0"/><stop offset="1" stop-color="#4b525c"/></linearGradient></defs>
    <g class="tk-spin">
      <path d="M22 14 a16 16 0 1 0 14 22 L72 72 a6 6 0 0 0 8 -8 L44 28 A16 16 0 0 0 22 14 Z M24 22 l8 0 4 7 -4 7 -8 0 -4 -7 Z" fill="url(#tk-steel)" stroke="#2b3038" stroke-width="2" fill-rule="evenodd"/>
      <circle cx="78" cy="78" r="12" fill="url(#tk-steel)" stroke="#2b3038" stroke-width="2"/><circle cx="78" cy="78" r="5" fill="#2a303b"/>
      <text x="50" y="56" font-size="7" font-family="monospace" fill="#3b4250" transform="rotate(45 50 50)">13mm</text>
    </g>
  </svg>`,
  duck: `<svg viewBox="0 0 100 90" aria-hidden="true">
    <defs><radialGradient id="tk-duck" cx="40%" cy="35%" r="70%"><stop offset="0" stop-color="#fff6a8"/><stop offset=".6" stop-color="#ffd23f"/><stop offset="1" stop-color="#c88f00"/></radialGradient></defs>
    <g class="tk-bob">
      <path d="M12 56 Q10 82 46 82 Q84 82 86 56 Q74 62 60 56 Q50 46 30 50 Q18 52 12 56 Z" fill="url(#tk-duck)" stroke="#8a6200" stroke-width="2"/>
      <circle cx="58" cy="34" r="18" fill="url(#tk-duck)" stroke="#8a6200" stroke-width="2"/>
      <path class="tk-beak" d="M74 34 Q90 32 94 38 Q86 44 74 42 Z" fill="#ff7a1a" stroke="#a84400" stroke-width="1.5"/>
      <circle cx="63" cy="29" r="3.2" fill="#111"/><circle cx="64" cy="28" r="1" fill="#fff"/>
      <path d="M30 62 Q42 56 52 66" stroke="#c88f00" stroke-width="2" fill="none"/>
      <rect x="44" y="12" width="26" height="6" rx="2" fill="#2b2f36"/><rect x="48" y="4" width="18" height="10" rx="3" fill="#2b2f36"/>
    </g>
  </svg>`,
  tyre: `<svg viewBox="0 0 100 100" aria-hidden="true">
    <defs><radialGradient id="tk-rim" cx="40%" cy="40%" r="60%"><stop offset="0" stop-color="#ffffff"/><stop offset=".5" stop-color="#aeb7c3"/><stop offset="1" stop-color="#59626e"/></radialGradient></defs>
    <g class="tk-squash">
      <circle cx="50" cy="50" r="44" fill="#16181c" stroke="#050608" stroke-width="2"/>
      <circle cx="50" cy="50" r="44" fill="none" stroke="#2a2e35" stroke-width="6" stroke-dasharray="5 4"/>
      <circle cx="50" cy="50" r="26" fill="url(#tk-rim)" stroke="#2b3038" stroke-width="2"/>
      <g stroke="#6c7480" stroke-width="5" stroke-linecap="round"><path d="M50 30 V44"/><path d="M69 44 L56 48"/><path d="M62 67 L54 55"/><path d="M38 67 L46 55"/><path d="M31 44 L44 48"/></g>
      <circle cx="50" cy="50" r="6" fill="#c42a2a" stroke="#3a0505" stroke-width="1.5"/>
    </g>
  </svg>`,
  shifter: `<svg viewBox="0 0 100 100" aria-hidden="true">
    <rect x="14" y="58" width="72" height="34" rx="8" fill="#1d222b" stroke="#090b0e" stroke-width="2"/>
    <path d="M30 66 V84 M50 66 V84 M70 66 V84 M30 75 H70" stroke="#4b5563" stroke-width="4" stroke-linecap="round"/>
    <text x="27" y="64" font-size="7" fill="#9aa5b4" font-family="monospace">1</text><text x="27" y="92" font-size="7" fill="#9aa5b4" font-family="monospace">2</text>
    <text x="47" y="64" font-size="7" fill="#9aa5b4" font-family="monospace">3</text><text x="47" y="92" font-size="7" fill="#9aa5b4" font-family="monospace">4</text>
    <text x="67" y="64" font-size="7" fill="#9aa5b4" font-family="monospace">5</text><text x="67" y="92" font-size="7" fill="#9aa5b4" font-family="monospace">6</text>
    <g class="tk-stick"><rect x="47" y="24" width="6" height="52" rx="3" fill="#aeb7c3" stroke="#2b3038" stroke-width="1.5"/>
      <circle cx="50" cy="20" r="13" fill="#111" stroke="#000" stroke-width="2"/><circle cx="46" cy="15" r="4" fill="#fff" opacity=".25"/></g>
  </svg>`,
  turbo: `<svg viewBox="0 0 100 100" aria-hidden="true">
    <defs><radialGradient id="tk-vol" cx="35%" cy="35%" r="70%"><stop offset="0" stop-color="#e3e7ec"/><stop offset=".6" stop-color="#7d8794"/><stop offset="1" stop-color="#2a2f36"/></radialGradient></defs>
    <path d="M50 8 A42 42 0 1 1 14 30 L4 30 L4 14 L30 14 A42 42 0 0 1 50 8 Z" fill="url(#tk-vol)" stroke="#20252c" stroke-width="2"/>
    <circle cx="50" cy="50" r="26" fill="#07090c"/>
    <g class="tk-spin-fast">${Array.from({ length: 10 }, (_, i) => `<path transform="rotate(${i * 36} 50 50)" d="M53 47 Q62 36 72 40 L72 44 Q62 42 54 52 Z" fill="#dfe4ea" stroke="#5b636e" stroke-width=".8"/>`).join('')}
      <circle cx="50" cy="50" r="6" fill="#e8c15a" stroke="#6b5310" stroke-width="1.5"/></g>
  </svg>`,
  oil: `<svg viewBox="0 0 100 100" aria-hidden="true">
    <defs><linearGradient id="tk-can" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#1d5e2b"/><stop offset=".4" stop-color="#3fbf5f"/><stop offset="1" stop-color="#0f3a19"/></linearGradient></defs>
    <g class="tk-tilt">
      <path d="M60 46 L94 18 L96 22 L66 54 Z" fill="#c9a227" stroke="#5a4508" stroke-width="1.5"/>
      <rect x="18" y="40" width="48" height="50" rx="8" fill="url(#tk-can)" stroke="#082010" stroke-width="2"/>
      <path d="M26 40 Q42 24 58 40" fill="none" stroke="#2b3038" stroke-width="5" stroke-linecap="round"/>
      <rect x="24" y="56" width="36" height="18" rx="3" fill="#ffd23f"/><text x="27" y="69" font-size="9" font-weight="bold" font-family="monospace" fill="#1a1203">OIL</text>
    </g>
    <circle class="tk-drop" cx="94" cy="26" r="3.5" fill="#d9a514"/>
  </svg>`,
};

const TOYS = [
  { id: 'horn', label: 'Honk!' },
  { id: 'lights', label: 'Start lights' },
  { id: 'spanner', label: 'Spanner' },
  { id: 'duck', label: 'Pit duck' },
  { id: 'tyre', label: 'Bouncy tyre' },
  { id: 'shifter', label: 'Gear stick' },
  { id: 'turbo', label: 'Turbo' },
  { id: 'oil', label: 'Oil can' },
];

function ready() {
  const ctx = audio.ensureContext();
  if (!ctx || !audio.enabled || !audio.sfxBus) return null;
  return ctx;
}

const SOUNDS = {
  horn(el) {
    const ctx = ready(); if (!ctx) return;
    const t = ctx.currentTime, out = audio.sfx();
    // bulb horn: reedy saw pair through a brass formant, slight pitch droop as the bulb empties
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 1.4;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.22, t + 0.03); g.gain.setValueAtTime(0.2, t + 0.22); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
    f.connect(g).connect(out);
    for (const det of [0, 7]) {
      const o = ctx.createOscillator(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(330 + det, t); o.frequency.linearRampToValueAtTime(300 + det, t + 0.4);
      o.connect(f); o.start(t); o.stop(t + 0.45);
    }
    audio.noise(out, t, 0.08, { type: 'highpass', freq: 3000, gain: 0.03 });
  },
  lights(el) {
    const ctx = ready();
    const stage = ((+el.dataset.stage || 0) + 1) % 4;
    el.dataset.stage = stage;
    el.classList.remove('s1', 's2', 's3');
    if (stage) el.classList.add(`s${stage}`);
    if (!ctx) return;
    const t = ctx.currentTime, out = audio.sfx();
    if (stage === 1 || stage === 2) audio.tone(out, t, 0.22, { type: 'square', freq: 660, gain: 0.05 });
    if (stage === 3) { audio.tone(out, t, 0.5, { type: 'square', freq: 1320, gain: 0.06 }); setTimeout(() => audio.playTurboBOV(0.8), 260); }
  },
  spanner() {
    const ctx = ready(); if (!ctx) return;
    const t = ctx.currentTime;
    audio.metal(audio.sfx(), t + 0.02, 1180, 0.09, 0.9);
    audio.metal(audio.sfx(), t + 0.36, 1240, 0.05, 0.6);
    audio.noise(audio.sfx(), t + 0.02, 0.05, { type: 'bandpass', freq: 5000, q: 2, gain: 0.05, white: true });
  },
  duck() {
    const ctx = ready(); if (!ctx) return;
    const t = ctx.currentTime, out = audio.sfx();
    // rubber squeak: whistle through the hole with fast wobble
    const o = ctx.createOscillator(); o.type = 'triangle';
    o.frequency.setValueAtTime(950, t); o.frequency.exponentialRampToValueAtTime(1700, t + 0.12); o.frequency.exponentialRampToValueAtTime(1150, t + 0.3);
    const lfo = ctx.createOscillator(); lfo.frequency.value = 38; const lg = ctx.createGain(); lg.gain.value = 60; lfo.connect(lg).connect(o.frequency);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.12, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
    o.connect(g).connect(out); o.start(t); lfo.start(t); o.stop(t + 0.35); lfo.stop(t + 0.35);
    audio.noise(out, t, 0.25, { type: 'bandpass', freq: 2400, q: 3, gain: 0.03 });
  },
  tyre() {
    audio.playThud(0.7);
    setTimeout(() => audio.playThud(0.35), 330);
    setTimeout(() => audio.playThud(0.15), 560);
  },
  shifter(el) {
    const gear = ((+el.dataset.gear || 0) % 6) + 1;
    el.dataset.gear = gear;
    const pos = { 1: [-20, -6], 2: [-20, 12], 3: [0, -6], 4: [0, 12], 5: [20, -6], 6: [20, 12] }[gear];
    el.style.setProperty('--sx', `${pos[0]}px`);
    el.style.setProperty('--sy', `${pos[1]}px`);
    audio.playShiftClunk();
  },
  turbo() {
    const ctx = ready(); if (!ctx) return;
    const t = ctx.currentTime, out = audio.sfx();
    audio.tone(out, t, 0.9, { type: 'sine', freq: 1800, freqEnd: 7200, gain: 0.035, attack: 0.2 });
    audio.noise(out, t, 0.9, { type: 'bandpass', freq: 900, freqEnd: 3500, q: 1.2, gain: 0.08, attack: 0.3 });
    setTimeout(() => audio.playTurboBOV(1), 820);
  },
  oil() {
    const ctx = ready(); if (!ctx) return;
    const t = ctx.currentTime, out = audio.sfx();
    // thumb-pump can: two "plink-psst" squirts
    for (const d of [0, 0.22]) {
      audio.tone(out, t + d, 0.07, { type: 'sine', freq: 520, freqEnd: 240, gain: 0.08 });
      audio.noise(out, t + d + 0.02, 0.12, { type: 'bandpass', freq: 2600, q: 1.5, gain: 0.05 });
    }
    audio.tone(out, t + 0.55, 0.12, { type: 'sine', freq: 300, freqEnd: 900, gain: 0.07 });
  },
};

// slot = the empty box under the menu's sunset window
export function mountTrinkets(slot) {
  if (!slot || document.querySelector('.workbench')) return;
  const bench = document.createElement('section');
  bench.className = 'workbench';
  bench.setAttribute('aria-label', 'Garage toys');
  bench.innerHTML = `
    <div class="workbench-shelf">
      ${TOYS.map((t) => `<button type="button" class="trinket tk-${t.id}" data-toy="${t.id}" aria-label="${t.label}">
        <span class="trinket-art">${SVG[t.id].replace('<svg', '<svg preserveAspectRatio="xMidYMax meet"')}</span><span class="trinket-label">${t.label}</span></button>`).join('')}
    </div>`;
  slot.appendChild(bench);

  bench.addEventListener('click', (e) => {
    const btn = e.target.closest('.trinket');
    if (!btn) return;
    const id = btn.dataset.toy;
    SOUNDS[id]?.(btn);
    if (id !== 'lights' && id !== 'shifter') {
      btn.classList.remove('is-playing');
      void btn.offsetWidth; // restart the animation on every tap
      btn.classList.add('is-playing');
      clearTimeout(btn._tk);
      btn._tk = setTimeout(() => btn.classList.remove('is-playing'), 1100);
    }
  });
}
