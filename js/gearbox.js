// Shared gearbox for every game with gears, manual or automatic.
// Manual: the H-gate and its lever, the spacebar clutch, and the checks that
// decide whether a gear goes in. Automatic: a P R N D lever, no clutch pedal;
// auto-transmission.js holds its torque converter and picks the gears.
//
// The game owns `state` and its physics. This module writes state.clutch and
// state.gear (the gear really in use, also for the automatic), and reads
// state.rpm, state.wheelRpm, state.running, state.throttle and state.brake.
import { audio } from './audio.js?v=11';
import { keysDrive } from './settings-menu.js?v=2';
import { createAutomatic } from './auto-transmission.js?v=3';

const COL_GAP = 56;
const EDGE = 32;
const TOP = 27;
const MID = 68;
const BOTTOM = 109;
const THROW = MID - TOP;
const IN_GEAR = 0.6; // how far along the slot the teeth meet
const LEVER_SPEED = 1800; // px per second
// Small hands rarely press clutch and gear at exactly the same moment, so each waits a little for the other.
const KEY_GRACE = 0.4; // seconds a gear key waits for the clutch to follow it
const CLUTCH_MEMORY = 0.6; // seconds after letting go of the clutch that a gear still counts
const WAIT_FOR_SPEED = 3; // seconds a gear waits for the car to slow down enough
const TAP_MS = 700; // an on-screen clutch press shorter than this keeps the clutch down

const LEVER = ['P', 'R', 'N', 'D'];
const LEVER_NAME = { P: 'Park', R: 'Reverse', N: 'Neutral', D: 'Drive' };
const RAIL = 94; // height of the automatic's straight slot
const ROLLING = 85; // wheel rpm (about 10 km/h, just above idle creep) above which P and R won't go in

const STYLE_WORDS = {
  calm: 'Calm: changes up early and gently',
  normal: 'Normal: changes later the harder you drive',
  sport: 'Sport: holds every gear to the top, and shifts fast',
};

let chosenStyle = 'normal';
let chosen = 'manual'; // the player's choice, kept from lab to lab until the page is reloaded

const ORDINAL = { 1: '1st', 2: '2nd', 3: '3rd', 4: '4th', 5: '5th', 6: '6th', 7: '7th', R: 'Reverse', N: 'Neutral' };

/** True when a key press belongs to a form control, not to the car. */
export function keyIsForControl(e) {
  if (e.ctrlKey || e.metaKey || e.altKey) return true;
  if (e.key.length === 1 && !keysDrive()) return true; // letters, numbers and Space, switched off in Settings
  const t = e.target;
  if (!t || !t.tagName) return false;
  if (t.tagName === 'INPUT') return t.type !== 'range' || e.key.startsWith('Arrow');
  return t.tagName === 'SELECT' || t.tagName === 'TEXTAREA' || t.isContentEditable;
}

/**
 * Hold-down pedal that follows its own finger, so other fingers can tap gears.
 * Enter, or a screen reader's press, cannot hold: it puts the pedal down, and the next one lets it up.
 */
export function bindPedal(btn, onDown, onUp) {
  let id = null;
  const show = (down) => {
    btn.classList.toggle('is-active', down);
    btn.setAttribute('aria-pressed', down);
  };
  show(false);
  btn.style.touchAction = 'none';
  btn.style.userSelect = 'none';
  btn.style.webkitUserSelect = 'none';
  btn.addEventListener('contextmenu', (e) => e.preventDefault());
  btn.addEventListener('pointerdown', (e) => {
    if (id !== null) return;
    e.preventDefault();
    id = e.pointerId;
    try { btn.setPointerCapture(id); } catch { /* pointer already gone */ }
    show(true);
    audio.ensureContext();
    onDown();
  });
  btn.addEventListener('click', (e) => {
    if (e.detail !== 0 || id !== null) return; // a pointer did this one
    const down = btn.getAttribute('aria-pressed') !== 'true'; // go by what is on show: the clutch also moves by itself
    show(down);
    audio.ensureContext();
    if (down) onDown(); else onUp(true);
  });
  // a held Enter repeats, and would pump the pedal
  btn.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.repeat) e.preventDefault(); });
  const up = (e) => {
    if (e.pointerId !== id) return;
    id = null;
    show(false);
    onUp();
  };
  btn.addEventListener('pointerup', up);
  btn.addEventListener('pointercancel', up);
  btn.addEventListener('lostpointercapture', up);
}

function gateLayout(topGear) {
  const spots = {};
  const gap = window.innerWidth < 340 ? 50 : COL_GAP; // seven gears still fit the smallest phone
  for (let g = 1; g <= topGear; g++) {
    spots[g] = { x: EDGE + Math.floor((g - 1) / 2) * gap, y: g % 2 ? TOP : BOTTOM };
  }
  const forwardCols = Math.ceil(topGear / 2);
  spots.R = { x: EDGE + forwardCols * gap, y: TOP };
  spots.N = { x: EDGE + COL_GAP * 1.5, y: MID };
  return { spots, width: EDGE * 2 + forwardCols * gap };
}

function autoLayout(topGear) {
  const { width } = gateLayout(topGear);
  const spots = {};
  LEVER.forEach((p, i) => { spots[p] = { x: EDGE + (i * (width - EDGE * 2)) / (LEVER.length - 1), y: RAIL }; });
  return { spots, width };
}

function autoInside({ spots, width }, topGear) {
  const rail = `M ${EDGE} ${RAIL} L ${width - EDGE} ${RAIL}`;
  return `
      <div class="gb-lights">${Array.from({ length: topGear }, (_, i) => `<i data-light="${i + 1}">${i + 1}</i>`).join('')}</div>
      <svg viewBox="0 0 ${width} 136" aria-hidden="true">
        <path d="${rail}" stroke="#f4f6f8" stroke-width="37" stroke-linecap="round" fill="none" opacity="0.55" transform="translate(0 1.5)" />
        <path d="${rail}" stroke="#23172a" stroke-width="35" stroke-linecap="round" fill="none" />
      </svg>
      ${LEVER.map((p) => `<button type="button" class="gb-gear" data-gear="${p}" aria-label="${LEVER_NAME[p]}" style="left:${spots[p].x}px; top:${RAIL}px;">${p}</button>`).join('')}`;
}

function manualInside({ spots, width }) {
  const slots = Object.entries(spots).filter(([g]) => g !== 'N')
    .map(([, s]) => `M ${s.x} ${MID} L ${s.x} ${s.y}`).join(' ');
  const rail = `M ${EDGE} ${MID} L ${width - EDGE} ${MID}`;
  const labels = Object.entries(spots).map(([g, s]) =>
    `<button type="button" class="gb-gear" data-gear="${g}" aria-label="${ORDINAL[g]}" style="left:${s.x}px; top:${s.y}px;">${g}</button>`).join('');
  return `
      <svg viewBox="0 0 ${width} 136" aria-hidden="true">
        <path d="${slots} ${rail}" stroke="#f4f6f8" stroke-width="21" stroke-linecap="round" fill="none" opacity="0.55" transform="translate(0 1.5)" />
        <path d="${slots} ${rail}" stroke="#23172a" stroke-width="19" stroke-linecap="round" fill="none" />
      </svg>
      ${labels}`;
}

function shellMarkup(width) {
  return `
    <div class="gb-modes" role="group" aria-label="Kind of gearbox">
      <button type="button" class="retro-btn retro-btn-sm" data-box="manual">Manual</button>
      <button type="button" class="retro-btn retro-btn-sm" data-box="auto">Automatic</button>
    </div>
    <p class="panel-note gb-hint"></p>
    <div class="gb-gate" style="width:${width}px;">
      <div class="gb-inside"></div>
      <div class="gb-knob"><span></span></div>
    </div>
    <div class="gb-styles" role="group" aria-label="How the automatic changes gear" style="width:${width}px;">
      ${['calm', 'normal', 'sport'].map((s) => `<button type="button" class="retro-btn retro-btn-sm" data-style="${s}">${s[0].toUpperCase()}${s.slice(1)}</button>`).join('')}
    </div>
    <div class="gb-revs" style="width:${width}px;">
      <div class="gb-track"><i class="gb-want"></i><i class="gb-have"></i></div>
      <div class="gb-text" aria-live="polite"></div>
    </div>
    <style>
      .gb-modes { display: flex; gap: 8px; margin: 10px 0; }
      .gb-styles { display: flex; gap: 6px; margin-top: 10px; }
      .gb-styles .retro-btn { flex: 1; padding: 6px 4px; }
      .gb-lights { position: absolute; top: 20px; left: 14px; right: 14px; display: flex; justify-content: space-between; pointer-events: none; }
      .gb-lights i {
        width: 28px; height: 28px; border-radius: 8px; display: grid; place-items: center;
        background: #23172a; color: #a58f9c; font: 700 15px var(--font-sans);
      }
      .gb-lights i.is-on { background: #37c871; color: #0f2a19; box-shadow: 0 0 10px rgba(55,200,113,.7); }
      .gb-gate {
        position: relative; box-sizing: content-box; height: 136px; border-radius: 16px;
        background: repeating-linear-gradient(90deg, rgba(255,255,255,.07) 0 1px, rgba(0,0,0,.04) 1px 3px),
          linear-gradient(160deg, #f0dccd, #b2979a 55%, #dcc3b8);
        box-shadow: inset 0 1px 0 rgba(255,255,255,.7), 0 4px 12px rgba(24,10,30,.35);
        user-select: none; -webkit-user-select: none; touch-action: none; cursor: grab;
      }
      .gb-gate.is-dragging { cursor: grabbing; }
      .gb-gate svg { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
      .gb-gear {
        position: absolute; width: 36px; height: 36px; margin: -18px 0 0 -18px; padding: 0;
        border: 0; border-radius: 50%; background: transparent; color: #f3e2dc;
        font: 700 15px var(--font-sans); cursor: inherit; touch-action: none;
      }
      .gb-gear:focus-visible { outline: 3px solid #ffc793; }
      .gb-knob {
        position: absolute; left: 0; top: 0; width: 38px; height: 38px; margin: -19px 0 0 -19px;
        border-radius: 50%; pointer-events: none; display: grid; place-items: center;
        background: radial-gradient(circle at 34% 28%, #6d7480 0, #2a2d34 38%, #0d0e11 78%);
        border: 2px solid #b9bfc7; box-shadow: 0 5px 9px rgba(0,0,0,.5);
        color: #fff; font: 700 16px var(--font-sans);
      }
      .gb-knob.is-grind { border-color: #ff4d4d; }
      .gb-knob.is-grind span { animation: gb-shake .08s linear infinite; }
      @keyframes gb-shake { 0%,100% { transform: translateX(-2px); } 50% { transform: translateX(2px); } }
      .gb-revs { margin-top: 8px; }
      .gb-track {
        position: relative; height: 12px; border-radius: 6px; overflow: hidden;
        background: linear-gradient(90deg, #23172a 0 88%, #d9503f 88%);
      }
      .gb-want, .gb-have { position: absolute; top: 0; bottom: 0; left: 0; }
      .gb-want { width: 10%; margin-left: -5%; background: #37c871; display: none; }
      .gb-have { width: 3px; margin-left: -1px; background: #fff; }
      .gb-text { margin-top: 5px; min-height: 2.5em; font: 500 15px/1.3 var(--font-sans); }
    </style>`;
}

/**
 * opts: { mount, controls, clutchBtn, state, topGear, ratios, finalDrive(), redline(), peakTorque(), torqueAt(rpm), note(html, warn) }
 * peakTorque(), torqueAt(rpm) = engine twist in Nm that sizes the automatic, see auto-transmission.js.
 * Returns:
 *   step(dt, locked)  how firmly the clutch is gripping: 0 = apart, 1 = locked together. locked = a dyno pull holds the gear
 *   link(max)         { most, boost, ease }: the most twist the clutch or converter can take from the engine right now
 *                     (max = the manual clutch's limit), and how much the converter multiplies it on the way out.
 *                     ease (automatic only) = seconds the engine may take to match the gears
 *   setGear(gear), label() ("3", "D3", "P"), status() (words for the telemetry), converter() (null when manual), destroy()
 */
export function createGearbox(opts) {
  const { mount, controls, clutchBtn, state, topGear, ratios, finalDrive, redline, peakTorque, torqueAt, note } = opts;
  const manual = gateLayout(topGear);
  const { spots } = manual;
  const autoSpots = autoLayout(topGear).spots;
  mount.innerHTML = shellMarkup(manual.width);
  const inside = mount.querySelector('.gb-inside');
  const hint = mount.querySelector('.gb-hint');
  const gate = mount.querySelector('.gb-gate');
  const knob = mount.querySelector('.gb-knob');
  const knobText = knob.querySelector('span');
  const want = mount.querySelector('.gb-want');
  const have = mount.querySelector('.gb-have');
  const text = mount.querySelector('.gb-text');

  const lever = { x: spots[state.gear].x, y: spots[state.gear].y };
  let path = [];
  let pending = null; // { gear, wait, told, clutched }: a gear asked for, not in yet
  let wish = null; // { p, wait }: the same for the automatic's lever
  let assist = false; // keeps the clutch down until a gear that was asked for in time is in
  let sinceClutch = 9;
  let clutchUsed = true;
  let drag = null; // { id, startX, startY, moved, gear }
  let spaceDown = false;
  let pedalDown = false;
  let pedalAt = 0;
  let latched = false; // a quick tap leaves the clutch down until a gear goes in
  let shiftedSinceGrip = false;
  let grip = 1;
  let grindFor = 0;
  let locked = false;
  let auto = false;
  let sel = 'N'; // where the automatic's lever is
  const box = createAutomatic({ topGear, ratios, finalDrive, redline, peakTorque, torqueAt });

  const say = (msg) => { if (text.textContent !== msg) text.textContent = msg; };
  const clutchHeld = () => spaceDown || pedalDown || latched;
  const clutchWanted = () => clutchHeld() || assist;
  /** The clutch is down, or was a moment ago and has not been used for a gear yet. */
  const clutchCounts = () => clutchHeld() || (!clutchUsed && sinceClutch < CLUTCH_MEMORY);
  const clutchIsIn = () => state.clutch > 0.6;
  /** Engine speed this gear would need at the current road speed. */
  const revsIn = (gear) => Math.abs(state.wheelRpm * ratios[gear] * finalDrive());

  function refusal(gear) {
    if (gear === 'N') return null;
    const rolling = Math.abs(state.wheelRpm) > ROLLING;
    if (rolling && (gear === 'R') !== (state.wheelRpm < 0)) {
      return gear === 'R' ? 'Stop the car before you pick Reverse!' : 'Stop rolling backwards first!';
    }
    if (revsIn(gear) > redline() * 1.05) {
      return `Too fast for ${ORDINAL[gear]}! It would spin the engine to ${(Math.round(revsIn(gear) / 100) * 100).toLocaleString('en-GB')} RPM.`;
    }
    return null;
  }

  function grind() {
    if (grindFor > 0) return;
    grindFor = 0.4;
    audio.playGearGrind();
    say('CRUNCH! Clutch first.');
    note('<strong>GEAR GRIND!</strong> Hold the clutch (<strong>SPACE</strong>) before you change gear!', true);
  }

  function refuse(msg) {
    audio.playClick();
    say(msg);
    note(`<strong>${msg}</strong>`, true);
  }

  function pathTo(x, y) {
    if (Math.abs(x - lever.x) < 1) return [{ x, y }];
    return [{ x: lever.x, y: MID }, { x, y: MID }, { x, y }];
  }

  // ---- the automatic ----
  function select(p) {
    if (!LEVER.includes(p)) return;
    if (locked) { say('Wait for the dyno run to finish'); return; }
    audio.ensureContext();
    const asked = wish;
    wish = null;
    if (p === sel) return;
    const rolling = Math.abs(state.wheelRpm) > ROLLING;
    if (rolling && (p === 'P' || (p === 'R' && state.wheelRpm > 0) || (p === 'D' && state.wheelRpm < 0))) {
      if (!asked || asked.p !== p) refuse(`Stop the car before you pick ${LEVER_NAME[p]}!`);
      wish = { p, wait: asked && asked.p === p ? asked.wait : 0 }; // it goes in once the car is slow enough
      return;
    }
    sel = p;
    box.reset();
    state.gear = p === 'D' ? String(box.pick(state.wheelRpm)) : p === 'R' ? 'R' : 'N';
    audio.playShiftClunk();
    const words = {
      P: 'Park: the wheels are locked',
      R: 'Reverse. Press the throttle to go back',
      N: 'Neutral: the engine spins on its own',
      D: 'Drive. Press the throttle and go!',
    };
    say(words[p]);
    note(`Lever in <strong>${LEVER_NAME[p]}</strong>.${p === 'D' ? ' Now it changes gear by itself.' : ''}`, false);
  }

  function stepAuto(dt) {
    state.clutch = 0;
    if (wish) {
      if (state.brake < 0.2) wish.wait += dt; // still slowing down: keep waiting
      if (wish.wait > WAIT_FOR_SPEED) wish = null;
      else select(wish.p);
    }
    const spot = autoSpots[sel];
    if (!(drag && drag.moved)) {
      const left = spot.x - lever.x;
      lever.x += Math.sign(left) * Math.min(Math.abs(left), LEVER_SPEED * dt);
    }
    lever.y = RAIL;
    if (sel === 'P') state.wheelRpm = 0; // a steel pawl drops into a toothed ring
    if (locked) { box.reset(1); grip = 1; return; }
    if (sel === 'P' || sel === 'N') { grip = 0; return; }
    const was = state.gear;
    const now = String(box.step(dt, state));
    grip = box.grip;
    if (now === was) return;
    state.gear = now;
    audio.playThud(0.2);
    const up = Number(now) > Number(was);
    say(up ? `Changed up to ${ORDINAL[now]} by itself` : `Changed down to ${ORDINAL[now]} by itself`);
  }

  function setMode(isAuto) {
    auto = isAuto;
    pending = null;
    wish = null;
    assist = false;
    clutchUsed = true;
    path = [];
    drag = null;
    latched = false;
    pedalDown = false;
    shiftedSinceGrip = false;
    gate.classList.remove('is-dragging');
    if (auto) {
      const still = Math.abs(state.wheelRpm) < ROLLING;
      sel = state.gear === 'R' ? 'R' : state.gear !== 'N' ? 'D' : still ? 'P' : 'N';
      box.reset(state.gear === 'N' ? 0 : 1);
    }
    inside.innerHTML = auto ? autoInside(autoLayout(topGear), topGear) : manualInside(manual);
    Object.assign(lever, auto ? autoSpots[sel] : spots[state.gear]);
    styles.style.display = auto ? '' : 'none';
    clutchBtn.style.display = auto ? 'none' : ''; // a real automatic has only two pedals
    hint.textContent = auto ? 'Drag it, or press P, R, N, D, ← →' : `Drag it, or press 1-${topGear}, N, R, ← →`;
    say(auto ? (sel === 'D' ? 'Drive: it changes gear by itself' : 'Pick D, then press the throttle') : 'Press the clutch, then pick a gear');
    mount.querySelectorAll('[data-box]').forEach((b) => {
      const on = (b.dataset.box === 'auto') === auto;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', on);
    });
    drawn = '';
  }

  const styles = mount.querySelector('.gb-styles');
  function setStyle(name) {
    chosenStyle = name;
    box.setStyle(name);
    styles.querySelectorAll('[data-style]').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.style === name);
      b.setAttribute('aria-pressed', b.dataset.style === name);
    });
  }
  styles.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-style]');
    if (!btn) return;
    if (!tabbed) btn.blur();
    audio.playClick();
    setStyle(btn.dataset.style);
    say(STYLE_WORDS[btn.dataset.style]);
  });

  mount.querySelector('.gb-modes').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-box]');
    if (!btn) return;
    if (!tabbed) btn.blur(); // or SPACE would press it again
    if (locked || (btn.dataset.box === 'auto') === auto) return;
    audio.playClick();
    chosen = btn.dataset.box;
    setMode(!auto);
    note(auto
      ? '<strong>Automatic!</strong> No clutch pedal. Pick <strong>D</strong>, press the throttle and it changes gear for you.'
      : '<strong>Manual!</strong> Hold the clutch (<strong>SPACE</strong>), pick a gear, then let go.', false);
  });

  function request(gear) {
    if (auto) { select(gear); return; }
    if (!(gear in spots)) return;
    if (locked) { say('Wait for the dyno run to finish'); return; }
    audio.ensureContext();
    if (gear === state.gear && !pending && !path.length) return;
    pending = { gear, wait: 0, told: false, clutched: clutchCounts() };
  }

  function setGear(gear) {
    pending = null;
    path = [];
    drag = null;
    gate.classList.remove('is-dragging');
    state.gear = gear;
    shiftedSinceGrip = false;
    if (!auto) { Object.assign(lever, spots[gear]); return; }
    sel = gear === 'N' || gear === 'R' ? gear : 'D';
    box.reset(1);
  }

  function stepPending(dt) {
    if (!pending) return;
    const { gear } = pending;
    pending.wait += dt;
    if (clutchCounts()) pending.clutched = true;
    const no = refusal(gear);
    if (no) { // say why, then slot it in as soon as the car is slow enough
      if (!pending.told) refuse(no);
      pending.told = true;
      if (state.brake > 0.2) pending.wait -= dt; // still slowing down: keep waiting
      if (pending.wait > WAIT_FOR_SPEED) pending = null;
      return;
    }
    if (gear === 'N' || !state.running || pending.clutched) {
      assist = gear !== 'N' && state.running;
      if (assist && !clutchIsIn()) return; // the plates are still coming apart
      pending = null;
      path = pathTo(spots[gear].x, spots[gear].y);
    } else if (pending.told) pending = null;
    else if (pending.wait > KEY_GRACE) { pending = null; grind(); }
  }

  function gearAt(x, y) {
    return Object.keys(spots).find((g) => g !== 'N' && Math.abs(spots[g].x - x) < 1
      && Math.sign(spots[g].y - MID) === Math.sign(y - MID)) || 'N';
  }

  /** Move the lever to y in its slot. Returns false if the gear won't go in, null if the clutch is still on its way. */
  function slide(y) {
    const nextGear = Math.abs(y - MID) >= THROW * IN_GEAR ? gearAt(lever.x, y) : 'N';
    if (nextGear === state.gear) { lever.y = y; return true; }
    if (nextGear === 'N') {
      state.gear = 'N';
      lever.y = y;
      return true;
    }
    const no = refusal(nextGear);
    if (no || !(clutchIsIn() || !state.running)) {
      lever.y = MID + Math.sign(y - MID) * THROW * (IN_GEAR - 0.05);
      if (!no && clutchCounts()) { assist = true; return null; }
      if (!no) grind();
      else if (!drag || drag.refused !== nextGear) refuse(no);
      if (drag) drag.refused = nextGear;
      return false;
    }
    state.gear = nextGear;
    lever.y = y;
    latched = false;
    assist = false;
    clutchUsed = true;
    shiftedSinceGrip = true;
    audio.playShiftClunk();
    say(`${ORDINAL[nextGear]} is in. Let the clutch out`);
    note(`Shifted into <strong>${ORDINAL[nextGear]}</strong>.`, false);
    return true;
  }

  function stepLever(dt) {
    let left = LEVER_SPEED * dt;
    while (path.length && left > 0) {
      const p = path[0];
      const dx = p.x - lever.x;
      const dy = p.y - lever.y;
      const dist = Math.hypot(dx, dy);
      const k = dist <= left ? 1 : left / dist;
      left -= Math.min(dist, left);
      lever.x += dx * k;
      const y = lever.y + dy * k;
      const moved = y === lever.y || slide(y);
      if (moved === null) return;
      if (!moved) {
        path = drag ? [] : pathTo(spots.N.x, MID);
        return;
      }
      if (k === 1) {
        path.shift();
        if (!path.length && !drag && state.gear === 'N' && lever.y === MID) {
          audio.playClick();
          if (grindFor <= 0) say('Neutral: the engine spins on its own');
        }
      }
    }
  }

  function stepClutch(dt) {
    const target = !locked && clutchWanted() ? 1 : 0;
    // Pulling away needs a slow release so the plates can slip up to speed.
    const pullingAway = state.gear !== 'N' && revsIn(state.gear) < 900;
    const time = target ? 0.07 : locked ? 0.07 : pullingAway ? 0.8 : 0.22;
    const move = dt / time;
    state.clutch = target ? Math.min(1, state.clutch + move) : Math.max(0, state.clutch - move);
    const t = Math.max(0, Math.min(1, (0.8 - state.clutch) / 0.65));
    const before = grip;
    grip = t * t * (3 - 2 * t);
    if (before < 0.05 && grip >= 0.05 && state.gear !== 'N' && state.running && !locked) onGrip();
  }

  /** The plates have just touched: judge how well the two speeds matched. */
  function onGrip() {
    const gearRevs = revsIn(state.gear);
    const slip = state.rpm - gearRevs;
    const fresh = shiftedSinceGrip;
    const graded = fresh && gearRevs > 900;
    shiftedSinceGrip = false;
    if (Math.abs(slip) > 1500 && gearRevs > 900) audio.playClutchSlam();
    else audio.playThud(0.25);
    if (!graded) { if (fresh) say('The clutch is gripping. Off you go!'); return; }
    if (Math.abs(slip) < 450) say('★ Silky smooth! The revs matched');
    else if (Math.abs(slip) < 1500) say('Good shift!');
    else if (slip > 0) say('Bumpy! Ease off the throttle as you shift');
    else say('Bumpy! Add a little throttle before you let go');
  }

  let drawn = '';
  function draw() {
    const top = redline() / 0.88;
    // in the automatic the green mark is the gears' side of the oil, and the white line is the engine's side
    const showWant = state.gear !== 'N' && (auto ? box.lock < 1 : grip < 0.95) && revsIn(state.gear) > 900;
    const pct = (v) => `${Math.max(0, Math.min(100, (v / top) * 100)).toFixed(1)}%`;
    const next = [lever.x.toFixed(1), lever.y.toFixed(1), state.gear, pct(state.rpm),
      showWant ? pct(revsIn(state.gear)) : '', grindFor > 0].join();
    if (next === drawn) return;
    drawn = next;
    knob.style.transform = `translate(${lever.x}px, ${lever.y}px)`;
    knobText.textContent = auto ? sel : state.gear;
    inside.querySelectorAll('.gb-gear').forEach((b) => b.setAttribute('aria-pressed', b.dataset.gear === String(knobText.textContent)));
    if (auto) inside.querySelectorAll('[data-light]').forEach((l) => l.classList.toggle('is-on', l.dataset.light === state.gear));
    knob.classList.toggle('is-grind', grindFor > 0);
    have.style.left = pct(state.rpm);
    want.style.display = showWant ? 'block' : 'none';
    if (showWant) want.style.left = pct(revsIn(state.gear));
  }

  function step(dt, isLocked = false) {
    locked = isLocked;
    if (locked) { pending = null; wish = null; latched = false; }
    if (locked || !(pending || path.length || drag)) assist = false;
    sinceClutch = clutchHeld() ? 0 : sinceClutch + dt;
    grindFor = Math.max(0, grindFor - dt);
    if (auto) { stepAuto(dt); draw(); return grip; }
    stepClutch(dt);
    if (!locked) {
      stepPending(dt);
      if (drag && drag.moved) aimDrag();
      stepLever(dt);
    }
    const down = clutchWanted() && !locked;
    clutchBtn.classList.toggle('is-active', down);
    if (clutchBtn.getAttribute('aria-pressed') !== String(down)) clutchBtn.setAttribute('aria-pressed', down);
    draw();
    return grip;
  }

  // ---- lever: tap a number, or drag the knob through the gate ----
  function gatePoint(e) {
    const r = gate.getBoundingClientRect();
    return { x: e.clientX - r.left - gate.clientLeft, y: e.clientY - r.top - gate.clientTop };
  }
  function nearest(p, names) {
    const at = auto ? autoSpots : spots;
    return names.reduce((a, b) => (Math.hypot(at[a].x - p.x, at[a].y - p.y)
      <= Math.hypot(at[b].x - p.x, at[b].y - p.y) ? a : b));
  }
  /** The gear whose slot is under the finger. */
  function dropGear(p) {
    if (Math.abs(p.y - MID) < 14) return 'N';
    const slots = Object.keys(spots).filter((g) => g !== 'N' && (spots[g].y < MID) === (p.y < MID));
    return slots.reduce((a, b) => (Math.abs(spots[a].x - p.x) <= Math.abs(spots[b].x - p.x) ? a : b));
  }
  function aimDrag() {
    if (auto) { lever.x = Math.max(EDGE, Math.min(manual.width - EDGE, drag.p.x)); return; }
    const minX = EDGE;
    const maxX = spots.R.x;
    const x = Math.max(minX, Math.min(maxX, drag.p.x));
    if (Math.abs(drag.p.y - MID) < 14) { path = pathTo(x, MID); return; }
    const slot = spots[dropGear(drag.p)];
    path = pathTo(slot.x, Math.max(TOP, Math.min(BOTTOM, drag.p.y)));
  }
  gate.addEventListener('contextmenu', (e) => e.preventDefault());
  gate.addEventListener('pointerdown', (e) => {
    if (drag || locked) return;
    e.preventDefault();
    audio.ensureContext();
    drag = { id: e.pointerId, start: gatePoint(e), p: gatePoint(e), moved: false, refused: null };
    try { gate.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
  });
  gate.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    drag.p = gatePoint(e);
    if (!drag.moved && Math.hypot(drag.p.x - drag.start.x, drag.p.y - drag.start.y) > 8) {
      // Only a grab on the knob drags it; a sloppy tap elsewhere is still a tap.
      if (Math.hypot(drag.start.x - lever.x, drag.start.y - lever.y) > 30) return;
      drag.moved = true;
      pending = null;
      gate.classList.add('is-dragging');
    }
    if (drag.moved && auto) aimDrag();
  });
  const endDrag = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const { moved, start, p, refused } = drag;
    drag = null;
    gate.classList.remove('is-dragging');
    if (!moved) {
      if (e.type === 'pointerup') request(nearest(start, auto ? LEVER : Object.keys(spots)));
      return;
    }
    if (auto) { if (!locked) select(nearest({ x: p.x, y: RAIL }, LEVER)); return; }
    // A quick flick ends before the lever has caught up, so go by where the finger let go.
    const goal = locked ? state.gear : dropGear(p);
    if (goal !== state.gear && goal !== refused) { path = []; request(goal); return; }
    const rest = spots[state.gear];
    path = pathTo(rest.x, rest.y); // settle fully in gear, or spring back to neutral
  };
  gate.addEventListener('pointerup', endDrag);
  gate.addEventListener('pointercancel', endDrag);
  gate.addEventListener('lostpointercapture', endDrag);
  // Enter on a focused number (a pointer tap was already handled above).
  gate.addEventListener('click', (e) => {
    const btn = e.target.closest('.gb-gear');
    if (btn && e.detail === 0) request(btn.dataset.gear);
  });

  // ---- clutch pedal on screen: hold it, or tap once to keep it down ----
  bindPedal(clutchBtn, () => {
    pedalAt = performance.now();
    pedalDown = !latched;
    if (pedalDown) clutchUsed = false;
    latched = false;
  }, (lifted) => {
    if (lifted) latched = false;
    else if (pedalDown && !clutchUsed && performance.now() - pedalAt < TAP_MS) {
      latched = true;
      say('Clutch is down. Now pick a gear');
    }
    pedalDown = false;
  });

  // ---- keyboard ----
  const ORDER = ['R', 'N', ...Array.from({ length: topGear }, (_, i) => String(i + 1))];
  function onKeyDown(e) {
    if (keyIsForControl(e)) return;
    if (e.key === ' ') {
      // someone working the page with Tab: Space presses their button, as everywhere else
      if (tabbed && e.target.closest('button, a, summary') && !e.target.closest(auto ? '.pedal, .gb-gear' : '.pedal, .gb-gear, .guide')) return; // the guide asks for the clutch
      e.preventDefault(); // no page scroll, and no "click" on a focused button
      if (e.repeat) return;
      if (auto) { say('No clutch in here. Pick D, then press the throttle'); return; }
      spaceDown = true;
      latched = false;
      clutchUsed = false;
      audio.ensureContext();
      return;
    }
    const side = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (side) e.preventDefault();
    if (e.repeat) return;
    // by place on the keyboard, so it works on layouts where the digits need Shift
    const digit = /^(?:Digit|Numpad)(\d)$/.exec(e.code || '');
    const k = digit ? digit[1] : e.key.toUpperCase();
    if (auto) {
      if (digit && Number(k) >= 1 && Number(k) <= topGear) {
        say(sel === 'D' ? 'It picks the numbers by itself' : 'Press D, and it picks the numbers for you');
        return;
      }
      const p = side ? LEVER[LEVER.indexOf(wish ? wish.p : sel) + side] : k;
      if (p) select(p);
      return;
    }
    if (side) {
      const from = pending ? pending.gear : path.length ? gearAt(path.at(-1).x, path.at(-1).y) : state.gear;
      const next = ORDER[ORDER.indexOf(String(from)) + side];
      if (next) request(next);
      return;
    }
    if (k in spots) request(k);
  }
  function onKeyUp(e) {
    if (e.key !== ' ' || !spaceDown) return;
    e.preventDefault();
    spaceDown = false;
  }
  function onBlur() { spaceDown = false; }
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);

  // Hand the keyboard back to the car after a slider or menu is used with a pointer.
  // The whole page counts: the music list and volume at the top took the keys too.
  const release = (e) => {
    if (e.target.matches && e.target.matches('select, input[type=range]')) {
      const el = e.target;
      setTimeout(() => el.blur(), 0);
    }
  };
  let byPointer = false;
  let tabbed = false; // the last move round the page was with the Tab key
  const onPointer = () => { byPointer = true; tabbed = false; };
  const onAnyKey = (e) => {
    if (e.key === 'Tab') tabbed = true;
    byPointer = false;
    if (e.key === 'Escape' && e.target.tagName === 'SELECT') release(e);
  };
  const onChange = (e) => { if (e.target.tagName === 'SELECT' && (byPointer || controls.contains(e.target))) release(e); };
  const onPointerUp = (e) => { if (e.target.tagName === 'INPUT') release(e); };
  document.addEventListener('pointerdown', onPointer, true);
  document.addEventListener('keydown', onAnyKey, true);
  document.addEventListener('change', onChange);
  document.addEventListener('pointerup', onPointerUp);

  setStyle(chosenStyle);
  setMode(chosen === 'auto');
  draw();
  return {
    step,
    setGear,
    link(max) {
      if (!auto || locked) return { most: max, boost: 1 };
      return box.link(state.rpm, revsIn(state.gear));
    },
    /** The automatic eases the engine off while it changes up. Multiply the throttle by this. */
    torqueCut: () => (auto && !locked && sel === 'D' ? box.torqueCut : 1),
    label: () => (!auto ? state.gear : sel === 'D' ? `D${state.gear}` : sel),
    status() {
      if (!auto) return state.clutch > 0.5 ? 'CLUTCH IN' : 'ENGAGED';
      if (sel === 'P') return 'PARKED';
      return sel === 'N' ? 'FREE' : locked || box.lock > 0.5 ? 'LOCKED' : 'OIL DRIVE';
    },
    /** For drawing: shaft = turbine speed in rpm, lock = lock-up clutch 0-1. */
    converter: () => (auto
      ? { shaft: state.gear === 'N' ? (sel === 'P' ? 0 : state.rpm) : revsIn(state.gear), lock: locked ? 1 : box.lock }
      : null),
    destroy() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('pointerdown', onPointer, true);
      document.removeEventListener('keydown', onAnyKey, true);
      document.removeEventListener('change', onChange);
      document.removeEventListener('pointerup', onPointerUp);
    },
  };
}
