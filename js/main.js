import { mountSplash } from './splash.js?v=9';
import { mountTrinkets } from './trinkets.js?v=7';
import { mountSunsetWindow } from './sunset-scene.js?v=2';
import { drawCover } from './covers.js?v=10';
import { playGameTransition } from './game-transition.js?v=12';
import { audio, PLAYLISTS } from './audio.js?v=12';
import { mountTinker } from './tinker.js?v=15';
import { mountHelp } from './help.js?v=13';
import { mountGuide } from './guide.js?v=14';
import { readSetup } from './setup-link.js?v=2';
import { nameSliders } from './control-names.js?v=1';
import { mountSuspensionLab } from './games/suspension-lab.js?v=17';
import { mountEngineSim } from './games/engine-sim.js?v=20';
import { mountIconicEngines } from './games/iconic-engines.js?v=24';
import { mountWindTunnel } from './games/wind-tunnel.js?v=10';
import { mountDynoTuner } from './games/dyno-tuner.js?v=18';
import { mountDrivetrainJoints } from './games/drivetrain-joints.js?v=12';
import { mountBatteryTrip } from './games/battery-trip.js?v=1';
import { mountBrakeLab } from './games/brake-lab.js?v=2';

const GAMES = [
  {
    id: 'suspension-lab',
    title: 'Suspension Physics Lab',
    desc: 'Send seven real suspension designs over bumps, potholes and kerbs, and see how each one copes.',
    mount: mountSuspensionLab,
    art: `
      <svg viewBox="0 0 320 168" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <radialGradient id="g-susp" cx="55%" cy="45%" r="70%"><stop offset="0%" stop-color="#243247"/><stop offset="100%" stop-color="#0f1520"/></radialGradient>
          <linearGradient id="m-blue" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#4ea8de"/><stop offset="100%" stop-color="#1d4ed8"/></linearGradient>
          <linearGradient id="m-tire" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#11151c"/><stop offset="50%" stop-color="#2c3340"/><stop offset="100%" stop-color="#0d1017"/></linearGradient>
        </defs>
        <rect width="320" height="168" fill="url(#g-susp)"/>
        <rect x="0" y="138" width="320" height="30" fill="#1b222e"/>
        <rect x="206" y="134" width="76" height="10" rx="2" fill="#ffd23f" stroke="#16161a" stroke-width="2"/>
        <path d="M22 30 H112 Q128 30 134 52 L116 54 Q108 46 98 56 V118 H22 Z" fill="url(#m-blue)" stroke="#0d1117" stroke-width="2.5"/>
        <rect x="36" y="54" width="66" height="54" rx="5" fill="#2b3342" stroke="#16161a" stroke-width="2"/>
        <polygon points="98,58 198,52 198,59 98,66" fill="#ffd23f" stroke="#16161a" stroke-width="2"/>
        <polygon points="98,96 202,102 202,112 98,107" fill="#ff7b00" stroke="#16161a" stroke-width="2"/>
        <line x1="106" y1="38" x2="152" y2="104" stroke="#d4a338" stroke-width="8" stroke-linecap="round"/>
        <path d="M112 46 L124 44 L116 56 L130 54 L122 66 L136 64 L128 76 L142 74 L134 86 L148 84 L140 96" stroke="#2ec4b6" stroke-width="3.5" fill="none" stroke-linejoin="round"/>
        <rect x="214" y="24" width="46" height="110" rx="10" fill="url(#m-tire)" stroke="#090b0e" stroke-width="2.5"/>
        <rect x="202" y="48" width="12" height="62" rx="2" fill="#9aa5b4" stroke="#16161a" stroke-width="1.5"/>
        <rect x="198" y="56" width="10" height="22" rx="2" fill="#ff4d4d" stroke="#16161a" stroke-width="1.5"/>
        <circle cx="98" cy="62" r="5" fill="#ffd23f" stroke="#16161a" stroke-width="2"/>
        <circle cx="98" cy="102" r="5.5" fill="#ffd23f" stroke="#16161a" stroke-width="2"/>
      </svg>
    `,
  },
  {
    id: 'engine-sim',
    title: 'Engine & Gearbox Sim',
    desc: 'Look inside a running engine. Work the clutch, change gear and rev it to the limiter.',
    mount: mountEngineSim,
    art: `
      <svg viewBox="0 0 320 168" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <radialGradient id="g-eng" cx="40%" cy="40%" r="75%"><stop offset="0%" stop-color="#2a2228"/><stop offset="100%" stop-color="#11141c"/></radialGradient>
          <linearGradient id="m-steel" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#eceff4"/><stop offset="100%" stop-color="#6c7a89"/></linearGradient>
        </defs>
        <rect width="320" height="168" fill="url(#g-eng)"/>
        <rect x="24" y="22" width="150" height="22" rx="5" fill="#ff4d4d" stroke="#16161a" stroke-width="2.5"/>
        <rect x="28" y="42" width="142" height="104" rx="8" fill="#252c3a" stroke="#9aa5b4" stroke-width="2.5"/>
        <rect x="44" y="52" width="38" height="58" fill="#0e1218"/>
        <rect x="114" y="52" width="38" height="58" fill="#0e1218"/>
        <rect x="46" y="54" width="34" height="18" fill="rgba(85,200,255,0.45)"/>
        <rect x="48" y="68" width="30" height="22" rx="2" fill="url(#m-steel)" stroke="#16161a" stroke-width="2"/>
        <rect x="118" y="56" width="30" height="22" rx="2" fill="url(#m-steel)" stroke="#16161a" stroke-width="2"/>
        <line x1="63" y1="90" x2="63" y2="124" stroke="#9aa5b4" stroke-width="7" stroke-linecap="round"/>
        <line x1="133" y1="78" x2="133" y2="124" stroke="#9aa5b4" stroke-width="7" stroke-linecap="round"/>
        <circle cx="63" cy="124" r="13" fill="#4c566a" stroke="#16161a" stroke-width="2"/>
        <circle cx="133" cy="124" r="13" fill="#4c566a" stroke="#16161a" stroke-width="2"/>
        <rect x="196" y="30" width="98" height="108" rx="12" fill="#e8e4d8" stroke="#16161a" stroke-width="3"/>
        <path d="M218 52 V116 M245 52 V116 M272 52 V116 M218 84 H272" stroke="#16161a" stroke-width="6.5" stroke-linecap="round"/>
        <circle cx="245" cy="52" r="12" fill="#ff4d4d" stroke="#16161a" stroke-width="2.5"/>
        <circle cx="241" cy="48" r="3" fill="#ffa8a8"/>
      </svg>
    `,
  },
  {
    id: 'iconic-engines',
    title: 'Iconic Engines & 7-Speed Sim',
    desc: 'Rev ten famous engines, from a MotoGP V4 to the Bugatti W16 and a spinning rotary.',
    mount: mountIconicEngines,
    art: `
      <svg viewBox="0 0 320 168" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <radialGradient id="g-ico" cx="50%" cy="50%" r="70%"><stop offset="0%" stop-color="#2b261e"/><stop offset="100%" stop-color="#11141c"/></radialGradient>
          <linearGradient id="m-bezel" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#9aa5b4"/><stop offset="100%" stop-color="#2e3440"/></linearGradient>
        </defs>
        <rect width="320" height="168" fill="url(#g-ico)"/>
        <rect x="20" y="24" width="154" height="120" rx="10" fill="#1c222d" stroke="#4c566a" stroke-width="2.5"/>
        <g fill="#11151c" stroke="#4c566a" stroke-width="1.5">
          <rect x="34" y="34" width="24" height="44"/><rect x="66" y="34" width="24" height="44"/><rect x="98" y="34" width="24" height="44"/><rect x="130" y="34" width="24" height="44"/>
          <rect x="34" y="90" width="24" height="44"/><rect x="66" y="90" width="24" height="44"/><rect x="98" y="90" width="24" height="44"/><rect x="130" y="90" width="24" height="44"/>
        </g>
        <g fill="#e5e9f0" stroke="#16161a" stroke-width="1.5">
          <rect x="37" y="42" width="18" height="14"/><rect x="69" y="54" width="18" height="14"/><rect x="101" y="40" width="18" height="14"/><rect x="133" y="50" width="18" height="14"/>
          <rect x="37" y="102" width="18" height="14"/><rect x="69" y="94" width="18" height="14"/><rect x="101" y="108" width="18" height="14"/><rect x="133" y="98" width="18" height="14"/>
        </g>
        <circle cx="244" cy="84" r="50" fill="url(#m-bezel)"/>
        <circle cx="244" cy="84" r="43" fill="#0e1218"/>
        <path d="M276 54 A40 40 0 0 1 280 108" stroke="#ff3b3b" stroke-width="5" fill="none"/>
        <line x1="244" y1="84" x2="274" y2="54" stroke="#ff3b3b" stroke-width="3.5" stroke-linecap="round"/>
        <circle cx="244" cy="84" r="6" fill="#ffd23f" stroke="#16161a" stroke-width="1.5"/>
      </svg>
    `,
  },
  {
    id: 'wind-tunnel',
    title: 'Aero Load-Scale Wind Tunnel',
    desc: 'Set the splitter and wing, turn the wind up to 320 km/h and watch the car press down.',
    mount: mountWindTunnel,
    art: `
      <svg viewBox="0 0 320 168" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <radialGradient id="g-aero" cx="50%" cy="50%" r="75%"><stop offset="0%" stop-color="#19283c"/><stop offset="100%" stop-color="#0d131c"/></radialGradient>
        </defs>
        <rect width="320" height="168" fill="url(#g-aero)"/>
        <line x1="0" y1="138" x2="320" y2="138" stroke="#3a86ff" stroke-width="3"/>
        <path d="M8 52 Q 115 52 155 36 T 308 50" stroke="#2ec4b6" stroke-width="2.5" fill="none" stroke-dasharray="18 8"/>
        <path d="M8 74 Q 115 74 150 56 T 308 72" stroke="#38ef7d" stroke-width="2.5" fill="none" stroke-dasharray="22 8"/>
        <path d="M8 96 Q 100 96 135 80 T 308 94" stroke="#2ec4b6" stroke-width="2.5" fill="none" stroke-dasharray="16 8"/>
        <path d="M62 126 L68 104 L112 96 L146 74 L204 76 L246 98 L254 126 H232 A16 16 0 0 0 200 126 H128 A16 16 0 0 0 96 126 Z" fill="#3a86ff" stroke="#0d1117" stroke-width="2.5"/>
        <polygon points="118,96 146,79 196,80 222,96" fill="#182232"/>
        <rect x="236" y="70" width="26" height="7" transform="rotate(14 248 74)" fill="#ffd23f" stroke="#16161a" stroke-width="2"/>
        <circle cx="112" cy="126" r="14" fill="#16161a" stroke="#cfd8e3" stroke-width="2.5"/>
        <circle cx="216" cy="126" r="14" fill="#16161a" stroke="#cfd8e3" stroke-width="2.5"/>
      </svg>
    `,
  },
  {
    id: 'dyno-tuner',
    title: 'Rolling-Road Dyno Tuner',
    desc: 'Strap a car to the rollers, tune it, and watch the power curve climb.',
    mount: mountDynoTuner,
    art: `
      <svg viewBox="0 0 320 168" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <radialGradient id="g-dyno" cx="50%" cy="40%" r="75%"><stop offset="0%" stop-color="#281c24"/><stop offset="100%" stop-color="#11151d"/></radialGradient>
        </defs>
        <rect width="320" height="168" fill="url(#g-dyno)"/>
        <rect x="16" y="106" width="184" height="12" fill="#222733" stroke="#ffd23f" stroke-width="2"/>
        <circle cx="138" cy="116" r="8" fill="#9aa5b4" stroke="#16161a" stroke-width="2"/>
        <circle cx="158" cy="116" r="8" fill="#9aa5b4" stroke="#16161a" stroke-width="2"/>
        <path d="M40 104 L46 84 L84 70 L132 70 L166 86 L170 104 Z" fill="#3a86ff" stroke="#16161a" stroke-width="2.5"/>
        <circle cx="72" cy="102" r="12" fill="#16161a" stroke="#d8dee9" stroke-width="2.5"/>
        <circle cx="148" cy="102" r="12" fill="#16161a" stroke="#d8dee9" stroke-width="2.5"/>
        <circle cx="258" cy="60" r="36" fill="#11151c" stroke="#8892a4" stroke-width="4.5"/>
        <line x1="258" y1="60" x2="282" y2="38" stroke="#ff3b3b" stroke-width="3.5" stroke-linecap="round"/>
        <circle cx="258" cy="60" r="4.5" fill="#ffd23f"/>
        <path d="M20 154 Q 105 144 185 126 T 302 132" stroke="#ff4d4d" stroke-width="3.5" fill="none"/>
        <path d="M20 158 Q 105 130 185 135 T 302 146" stroke="#ffd23f" stroke-width="2.5" fill="none"/>
      </svg>
    `,
  },
  {
    id: 'drivetrain-joints',
    title: 'Drivetrain & Axle Linkages Lab',
    desc: 'Spin and bend the joints that carry power to the wheels. Then find out why one wheel on ice can leave a car stuck.',
    mount: mountDrivetrainJoints,
    art: `
      <svg viewBox="0 0 320 168" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <radialGradient id="g-jnt" cx="50%" cy="50%" r="70%"><stop offset="0%" stop-color="#1b2b34"/><stop offset="100%" stop-color="#0f151d"/></radialGradient>
          <linearGradient id="m-shaft" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#d8dee9"/><stop offset="50%" stop-color="#7c8798"/><stop offset="100%" stop-color="#2e3440"/></linearGradient>
        </defs>
        <rect width="320" height="168" fill="url(#g-jnt)"/>
        <rect x="20" y="70" width="96" height="24" rx="4" fill="url(#m-shaft)" stroke="#16161a" stroke-width="2"/>
        <g transform="translate(154, 82) rotate(22)">
          <rect x="28" y="-12" width="112" height="24" rx="4" fill="#70a1ff" stroke="#16161a" stroke-width="2"/>
          <rect x="8" y="-26" width="22" height="52" rx="4" fill="#ff7b00" stroke="#16161a" stroke-width="2"/>
        </g>
        <rect x="112" y="56" width="22" height="52" rx="4" fill="#cfd8e3" stroke="#16161a" stroke-width="2"/>
        <circle cx="148" cy="82" r="22" fill="#2e3440" stroke="#ffd23f" stroke-width="3"/>
        <rect x="143" y="54" width="10" height="56" rx="3" fill="#ffd23f" stroke="#16161a" stroke-width="1.5"/>
        <circle cx="148" cy="56" r="7" fill="#ff4d4d" stroke="#16161a" stroke-width="2"/>
        <circle cx="148" cy="108" r="7" fill="#ff4d4d" stroke="#16161a" stroke-width="2"/>
        <circle cx="132" cy="82" r="7" fill="#eceff4" stroke="#16161a" stroke-width="2"/>
        <circle cx="164" cy="82" r="7" fill="#eceff4" stroke="#16161a" stroke-width="2"/>
      </svg>
    `,
  },
  {
    id: 'brake-lab',
    title: 'Brake Lab',
    desc: 'Pick a road, set the speed and press Go! Will the car stop before the cone?',
    mount: mountBrakeLab,
    art: `
      <svg viewBox="0 0 320 168" xmlns="http://www.w3.org/2000/svg">
        <rect width="320" height="168" fill="#8a4f78"/>
        <rect y="112" width="320" height="56" fill="#454952"/>
        <path d="M20 131 H140" stroke="#16161a" stroke-width="6"/>
        <path d="M96 122 L100 100 L128 94 L146 74 L198 74 L220 98 L230 122 Z" fill="#ffd23f" stroke="#16161a" stroke-width="2.5"/>
        <circle cx="122" cy="122" r="12" fill="#16161a" stroke="#d8dee9" stroke-width="2.5"/>
        <circle cx="202" cy="122" r="12" fill="#16161a" stroke="#d8dee9" stroke-width="2.5"/>
        <path d="M264 134 L272 98 L280 134 Z" fill="#ff7a1a" stroke="#16161a" stroke-width="2"/>
      </svg>
    `,
  },
  {
    id: 'battery-trip',
    title: 'Battery Trip Lab',
    desc: 'Drive an electric car to the next charger. Go too fast and the battery runs out on the way!',
    mount: mountBatteryTrip,
    art: `
      <svg viewBox="0 0 320 168" xmlns="http://www.w3.org/2000/svg">
        <rect width="320" height="168" fill="#8a4f78"/>
        <rect y="112" width="320" height="56" fill="#454952"/>
        <path d="M56 122 L60 100 L88 94 L106 74 L158 74 L180 98 L190 122 Z" fill="#2ec4b6" stroke="#16161a" stroke-width="2.5"/>
        <circle cx="82" cy="122" r="12" fill="#16161a" stroke="#d8dee9" stroke-width="2.5"/>
        <circle cx="162" cy="122" r="12" fill="#16161a" stroke="#d8dee9" stroke-width="2.5"/>
        <rect x="252" y="62" width="34" height="68" rx="4" fill="#f1ece0" stroke="#16161a" stroke-width="2.5"/>
        <path d="M252 100 Q220 140 190 108" stroke="#16161a" stroke-width="4" fill="none"/>
        <path d="M272 72 L262 92 H270 L265 108 L278 86 H270 Z" fill="#ffd23f" stroke="#16161a" stroke-width="1.5"/>
      </svg>
    `,
  },
];

const hubView = document.getElementById('hub-view');
const gameView = document.getElementById('game-view');
const gamesGrid = document.getElementById('games-grid');
const gameContainer = document.getElementById('game-container');
const backBtn = document.getElementById('back-btn');
const homeBtn = document.getElementById('home-btn');
const activeTitle = document.getElementById('active-game-title');
const soundToggle = document.getElementById('sound-toggle');
const musicToggle = document.getElementById('music-toggle');
const musicVol = document.getElementById('music-vol');
const nextTrackBtn = document.getElementById('next-track-btn');
const playlistPick = document.getElementById('playlist-pick');
const labProblem = document.getElementById('lab-problem');

let currentUnmount = null;
let openId = null; // the lab on screen
const siteTitle = document.title;

function renderHubCards() {
  gamesGrid.innerHTML = '';
  for (const g of GAMES) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'game-card';
    card.dataset.lab = g.id;
    card.innerHTML = `
      <div class="card-art">
        <canvas class="card-cover" aria-hidden="true"></canvas>
      </div>
      <div class="card-body">
        <h2 class="card-title">${g.title}</h2>
        <p class="card-desc">${g.desc}</p>
        <span class="card-cta">Play</span>
      </div>
    `;
    card.addEventListener('click', () => playGameTransition({
      id: g.id,
      from: card.querySelector('.card-art'),
      load: () => openGame(g.id, { withGuide: false }),
      done: () => { if (!openLink() && !gameView.hidden) guide.setGame(g.id); }, // the guide waits until the lab is in full view; a link that came meanwhile goes first
    }));
    gamesGrid.appendChild(card);
    // realistic rendered cover; fall back to the old SVG art if a cover is missing or fails
    const cover = card.querySelector('.card-cover');
    let ok = false;
    try { ok = drawCover(g.id, cover); } catch (err) { console.warn('cover failed', g.id, err); }
    if (!ok) cover.outerHTML = g.art;
  }
}

function openGame(id, { withGuide = true, setup } = {}) {
  const game = GAMES.find((g) => g.id === id);
  if (!game) return;

  if (currentUnmount) {
    currentUnmount();
    currentUnmount = null;
  }

  audio.playClick();
  hubView.hidden = true;
  document.body.classList.remove('at-menu');
  gameView.hidden = false;
  backBtn.hidden = false;
  activeTitle.hidden = false;
  activeTitle.textContent = game.title;
  document.title = `${game.title} | garage.fun`;
  openId = id;

  gameContainer.innerHTML = '';
  labProblem.hidden = true;
  try {
    currentUnmount = game.mount(gameContainer, setup);
    nameSliders(gameContainer);
  } catch (err) {
    console.error('lab did not start', id, err);
    goHome();
    labProblem.hidden = false;
    labProblem.textContent = `Oh no, ${game.title} didn't start. Try it again, or pick another lab.`;
    return;
  }
  tinker.setGame(id);
  help.setGame(id);
  window.scrollTo({ top: 0, behavior: 'instant' });
  activeTitle.focus({ preventScroll: true }); // keyboards and screen readers carry on from the new page
  if (withGuide) guide.setGame(id, { quiet: !!setup }); // last: it may scroll to the step it is on
}

function goHome() {
  if (currentUnmount) {
    currentUnmount();
    currentUnmount = null;
  }
  audio.stopEngine();
  audio.stopWind();
  audio.playClick();
  gameContainer.innerHTML = '';
  gameView.hidden = true;
  hubView.hidden = false;
  document.body.classList.add('at-menu');
  tinker.setGame(null);
  help.setGame(null);
  guide.setGame(null);
  backBtn.hidden = true;
  activeTitle.hidden = true;
  document.title = siteTitle;
  window.scrollTo({ top: 0, behavior: 'instant' });
  if (openId) gamesGrid.querySelector(`[data-lab="${openId}"]`).focus(); // back where you left off
  openId = null;
}

backBtn.addEventListener('click', goHome);
homeBtn.addEventListener('click', goHome);

let soundOn = true;
soundToggle.addEventListener('click', () => {
  soundOn = !soundOn;
  audio.setEnabled(soundOn);
  soundToggle.textContent = soundOn ? 'Sound on' : 'Sound off';
  soundToggle.setAttribute('aria-pressed', String(soundOn));
  if (soundOn) audio.playClick();
});

let musicOn = true;
function paintMusicToggle() {
  musicToggle.textContent = musicOn ? 'Music on' : 'Music off';
  musicToggle.setAttribute('aria-pressed', String(musicOn));
}
musicToggle.addEventListener('click', () => {
  musicOn = !musicOn;
  audio.ensureContext();
  audio.setMusicEnabled(musicOn);
  paintMusicToggle();
  audio.playClick();
});

musicVol.addEventListener('input', () => {
  audio.ensureContext();
  audio.setMusicVolume(Number(musicVol.value) / 100);
});

const updateTrackLabel = (name) => {
  nextTrackBtn.querySelector('span').textContent = name.split(' (')[0];
  nextTrackBtn.title = `Playing: ${name} (Click for next track)`;
};
audio.onTrackChange = updateTrackLabel;
updateTrackLabel(audio.getCurrentTrackName());

nextTrackBtn.addEventListener('click', () => {
  audio.ensureContext();
  const name = audio.nextTrack();
  updateTrackLabel(name);
  audio.playClick();
});

// Playlist picker: remembers the choice for next time
playlistPick.replaceChildren(...PLAYLISTS.map((p) => new Option(p.label, p.id)));
try { audio.setPlaylist(localStorage.getItem('garage.playlist')); } catch (_) {}
playlistPick.value = audio.playlist.id;
updateTrackLabel(audio.getCurrentTrackName());
playlistPick.addEventListener('change', () => {
  audio.setPlaylist(playlistPick.value);
  try { localStorage.setItem('garage.playlist', playlistPick.value); } catch (_) {}
  updateTrackLabel(audio.getCurrentTrackName());
  // picking a playlist means you want to hear it
  if (!musicOn) { musicOn = true; paintMusicToggle(); }
  audio.setMusicEnabled(true);
  audio.ensureContext();
});

// Browsers keep sound off until a touch or a key, and a phone call can stop it again, so every one of them wakes it
const unlockAudio = () => { audio.ensureContext(); };
window.addEventListener('pointerdown', unlockAudio);
window.addEventListener('click', unlockAudio);
window.addEventListener('keydown', unlockAudio);

renderHubCards();

mountTrinkets(document.getElementById('bench-slot'));
mountSunsetWindow(document.getElementById('menu-sunset'));

// Tinker the helper gear, in the corner of the menu and every game
const tinker = mountTinker({ gameContainer });

// Help: for when something is stuck, not for how cars work (that is Tinker)
const help = mountHelp({
  button: document.getElementById('help-btn'),
  restartLab: () => { const g = GAMES.find((x) => x.title === activeTitle.textContent); if (g) openGame(g.id); },
  restartSite: () => document.getElementById('restart-btn').click(),
  askTinker: () => tinker.open(),
  startGuide: () => guide.start(),
});

// Guide: walks through every control in a lab, by itself the first time
const guide = mountGuide({ button: document.getElementById('guide-btn') });

// A link can open a lab with its settings chosen. It is used once, so Restart starts afresh.
function openLink() {
  const link = readSetup(window.location.hash);
  if (!link) return false;
  history.replaceState(null, '', window.location.pathname + window.location.search);
  openGame(link.id, { setup: Object.keys(link.setup).length ? link.setup : undefined });
  return true;
}
window.addEventListener('hashchange', () => {
  const busy = document.body.classList.contains('splash-open') || document.documentElement.classList.contains('lab-opening');
  if (!busy) openLink(); // otherwise it is opened as soon as the front page or the way into a lab is done
});

mountSplash(({ musicOn: wantsMusic }) => {
  const first = document.querySelector('#games-grid button, #games-grid a, #games-grid [tabindex]');
  if (first) first.focus({ preventScroll: true });
  // music switched off on the front page stays off in here
  musicOn = wantsMusic;
  paintMusicToggle();
  audio.setMusicVolume(0);
  audio.setMusicEnabled(musicOn);
  audio.ensureContext();
  // bring the garage music up slowly while the front page beat fades out
  const from = performance.now();
  const target = () => Number(musicVol.value) / 100;
  const rise = () => {
    const k = Math.min(1, (performance.now() - from) / 3000);
    audio.setMusicVolume(target() * k * k);
    if (k < 1) setTimeout(rise, 50);
  };
  rise();
  openLink();
});

// Restart: stop every sound and game, then reload the whole site from the front page
// (a clean start that clears any stuck state). Keeps the "last fun message", which guides were seen and the keyboard switch.
const restartBtn = document.getElementById('restart-btn');
if (restartBtn) {
  restartBtn.addEventListener('click', () => {
    try { if (currentUnmount) { currentUnmount(); currentUnmount = null; } } catch (_) {}
    try { audio.stopEngine(); audio.stopWind(); audio.setMusicEnabled(false); } catch (_) {}
    try {
      // only our own: other sites can share this address
      const keep = ['garage.lastMsg', 'garage.guides', 'garage.keys'];
      for (const k of Object.keys(localStorage)) if (k.startsWith('garage.') && !keep.includes(k)) localStorage.removeItem(k);
    } catch (_) {}
    const veil = document.createElement('div');
    veil.className = 'restart-veil';
    veil.innerHTML = '<div class="restart-spinner" aria-hidden="true"></div><div>Restarting the garage…</div>';
    document.body.appendChild(veil);
    requestAnimationFrame(() => veil.classList.add('is-on'));
    setTimeout(() => {
      try { if (audio.ctx) audio.ctx.close(); } catch (_) {}
      window.location.reload();
    }, 650);
  });
}
