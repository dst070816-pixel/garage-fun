// Front page: an LA summer sunset with a slow lofi beat. "Start" opens the garage
// door and the camera follows the car inside, then the menu appears.
//   sunset-scene.js draws it, lofi.js plays it; this file is the words, buttons and timing.

import { audio } from './audio.js?v=11';
import { createSunsetScene } from './sunset-scene.js?v=2';
import { createLofi } from './lofi.js?v=1';

const MESSAGES = [
  'Warning: may cause sudden urges to say "vroom".',
  'No engines were harmed. A few spark plugs were mildly startled.',
  "Today's forecast: 100% chance of horsepower.",
  'Our mechanic is a very organised hamster. He is on his lunch break.',
  'Torque gets you moving. Horsepower keeps you going.',
  'Please keep hands, feet and sandwiches away from the spinning bits.',
  'Loading turbo… psssssh!',
  'The wind tunnel is open. Hold on to your hat.',
  'A Bugatti W16 has 64 valves. That is a lot of tiny doors opening and closing.',
  'Bumps absorbed. Potholes defeated. Snacks still missing.',
  'Engineers wanted. No experience needed, curiosity required.',
  'The first car tyres were white. Adding carbon black made them black and much tougher.',
  'Rev it like you mean it. (The virtual one, not the family car.)',
  'Fun fact: a car engine can make its pistons change direction over 100 times a second.',
  'Shhh… the spanners are sleeping.',
  'Today\u2019s lesson: every squeak is a clue.',
];

function pickMessage() {
  let last = -1;
  try { last = Number(localStorage.getItem('garage.lastMsg') ?? -1); } catch (_) {}
  let i = Math.floor(Math.random() * MESSAGES.length);
  if (i === last) i = (i + 1 + Math.floor(Math.random() * (MESSAGES.length - 1))) % MESSAGES.length;
  try { localStorage.setItem('garage.lastMsg', String(i)); } catch (_) {}
  return MESSAGES[i];
}

const CAR_COLORS = ['#c8322b', '#2a5fc0', '#e0a526', '#1f8f80', '#e0641f', '#6a45b8'];

// onEnter({ musicOn }) runs as the menu starts to appear
export function mountSplash(onEnter) {
  const root = document.createElement('section');
  root.className = 'splash';
  root.setAttribute('aria-label', 'Welcome to garage.fun');
  root.innerHTML = `
    <canvas class="splash-canvas" aria-hidden="true"></canvas>
    <div class="splash-ui">
      <div class="splash-lead">
        <h1 class="splash-title">garage.fun</h1>
        <p class="splash-sub">The car physics lab for young engineers</p>
        <button type="button" class="splash-enter">Start</button>
      </div>
      <div class="splash-foot">
        <p class="splash-msg"></p>
        <button type="button" class="splash-music"></button>
      </div>
    </div>
  `;
  root.querySelector('.splash-msg').textContent = pickMessage();
  const behind = [...document.body.children].filter((el) => el.tagName !== 'SCRIPT');
  document.body.appendChild(root);
  document.body.classList.add('splash-open');
  // the menu is underneath: keep the Tab key and screen readers out of it for now
  behind.forEach((el) => { el.inert = true; });

  const enterBtn = root.querySelector('.splash-enter');
  const musicBtn = root.querySelector('.splash-music');
  const reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  // ───────── picture ─────────
  const scene = createSunsetScene(root.querySelector('canvas'), {
    carColor: CAR_COLORS[Math.floor(Math.random() * CAR_COLORS.length)],
    still: reduced,
  });
  const t0 = performance.now();
  let enterAt = 0; // when Start was pressed
  let raf = 0;
  function frame(now) {
    const k = enterAt && !reduced ? Math.max(0, now - enterAt) / 1000 : 0;
    scene.draw((now - t0) / 1000, k);
    if (enterAt && !reduced && k >= scene.duration) { leave(); return; }
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);
  window.addEventListener('resize', scene.resize);

  // ───────── lofi ─────────
  // The garage's own music waits until we are inside.
  audio.musicEnabled = false;
  let musicOn = true;   // what the visitor wants
  let lofi = null;      // set once sound is really playing
  const paintMusicBtn = () => {
    musicBtn.textContent = !lofi ? 'Tap for music' : musicOn ? 'Music on' : 'Music off';
    if (lofi) musicBtn.setAttribute('aria-pressed', String(musicOn));
  };
  function startLofi() {
    const ctx = audio.ctx;
    if (lofi || done || !ctx || ctx.state !== 'running') return;
    lofi = createLofi(ctx, audio.master, audio.hallVerb);
    lofi.start();
    paintMusicBtn();
  }
  // Browsers keep a page silent until it is touched, so try now and again on every touch.
  function wakeSound() {
    if (lofi || done || document.hidden) return;
    const ctx = audio.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'running') startLofi();
    else ctx.resume().then(startLofi).catch(() => {});
  }
  let wasPlaying = false; // was it already playing when this press began?
  const onPressStart = () => { wasPlaying = !!lofi; };
  root.addEventListener('pointerdown', onPressStart, true);
  root.addEventListener('pointerup', wakeSound);
  musicBtn.addEventListener('click', () => {
    if (!wasPlaying) { wakeSound(); return; } // the first press only turns the sound on
    musicOn = !musicOn;
    lofi.setLevel(musicOn);
    paintMusicBtn();
  });
  paintMusicBtn();
  const autoTry = setTimeout(wakeSound, 300);

  // ───────── going in ─────────
  let done = false;

  // the car pulls gently forward and parks: no racing revs over the music
  function driveIn() {
    if (!audio.ensureContext()) return;
    const from = performance.now();
    const line = [[0, 900, 0.1], [0.25, 2100, 0.5], [0.8, 1000, 0.05], [1.3, 1300, 0.25], [2.5, 2300, 0.35], [3.3, 1100, 0], [4.1, 850, 0]];
    const step = () => {
      const e = (performance.now() - from) / 1000;
      const i = line.findIndex((p) => p[0] > e);
      if (i < 1 || done) { audio.stopEngine(); return; }
      const a = line[i - 1], b = line[i];
      const u = (e - a[0]) / (b[0] - a[0]);
      audio.updateEngine(a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u, 6, true, 0, null, { voice: 'i6_rb26' });
      requestAnimationFrame(step);
    };
    step();
  }

  function enter() {
    if (enterAt || done) return;
    enterAt = performance.now();
    enterBtn.disabled = true;
    root.classList.add('is-entering');
    wakeSound();
    if (reduced) { setTimeout(leave, 250); return; }
    driveIn();
  }

  // hand over to the menu: the lofi fades away as the garage music comes up
  function leave() {
    if (done) return;
    done = true;
    clearTimeout(autoTry);
    cancelAnimationFrame(raf);
    window.removeEventListener('resize', scene.resize);
    window.removeEventListener('keydown', onKey);
    audio.stopEngine();
    if (lofi) lofi.stop(2.2);
    behind.forEach((el) => { el.inert = false; });
    root.classList.add('is-leaving');
    document.body.classList.remove('splash-open');
    document.body.classList.add('garage-arriving');
    if (onEnter) onEnter({ musicOn });
    setTimeout(() => {
      root.remove();
      document.body.classList.remove('garage-arriving');
    }, reduced ? 250 : 1000);
  }

  const onKey = (e) => {
    wasPlaying = !!lofi;
    if (e.key !== 'Enter' && e.key !== ' ') { wakeSound(); return; }
    if (e.target === musicBtn) return; // its own click handles it
    e.preventDefault();
    if (e.repeat) return;
    if (enterAt) leave(); else enter();
  };
  window.addEventListener('keydown', onKey);
  enterBtn.addEventListener('click', (e) => { e.stopPropagation(); enter(); });
  // seen it before? tap anywhere during the drive to skip it
  root.addEventListener('click', () => { if (enterAt && performance.now() - enterAt > 400) leave(); });
}
