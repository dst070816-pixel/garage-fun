import { audio } from '../audio.js?v=10';
import { createGearbox, bindPedal, keyIsForControl } from '../gearbox.js?v=8';
import {
  crispContext, labBackdrop,
} from '../render-kit.js?v=2';
import { carFor, roadDrag } from '../road-load.js?v=1';
import { buildEngine, sparkAdvance, speedRipple, displaySpeed } from '../engine-physics.js?v=1';
import { drawEngine, addTurning, drawFiringStrip, firingMarks, addViewButtons, rotaryMarks } from '../engine-view.js?v=5';
import { drawDial, drawLcd, dashPlate } from '../gauges.js?v=1';

const BAY = { x: 10, y: 10, w: 592, h: 560 }; // where the engine stands on the canvas

const ICONIC_ENGINES = {
  v4_motogp: {
    name: 'MotoGP 1.0L V4',
    layout: 'v',
    cyls: 4,
    banks: 2,
    baseTorque: 128,
    peakRpm: 13500,
    redline: 16500,
    defaultBoost: 0,
    note: '90° V4 screamer that revs to 16,500 RPM.',
  },
  i4_k20: {
    name: 'Honda K20A VTEC (I4)',
    layout: 'inline',
    cyls: 4,
    banks: 1,
    baseTorque: 215,
    peakRpm: 7200,
    redline: 8600,
    defaultBoost: 0,
    note: 'High-revving DOHC Inline-4 with VTEC cam crossover at 5,800 RPM.',
  },
  i6_rb26: {
    name: 'Nissan RB26DETT (I6)',
    layout: 'inline',
    cyls: 6,
    banks: 1,
    baseTorque: 390,
    peakRpm: 6800,
    redline: 8500,
    defaultBoost: 16,
    note: 'Iconic 2.6L Twin-Turbo Inline-6 built for boost.',
  },
  f6_gt3: {
    name: 'Porsche 4.0L Flat-6',
    layout: 'boxer',
    cyls: 6,
    banks: 2,
    baseTorque: 470,
    peakRpm: 7500,
    redline: 9000,
    defaultBoost: 0,
    note: 'Naturally aspirated horizontally opposed Boxer-6.',
  },
  v8_coyote: {
    name: 'Ford Coyote 5.0L V8',
    layout: 'v',
    cyls: 8,
    banks: 2,
    baseTorque: 560,
    peakRpm: 5800,
    redline: 7500,
    defaultBoost: 0,
    note: 'Classic 90° Crossplane DOHC V8 muscle.',
  },
  v8_flat: {
    name: 'Ferrari 458 4.5L V8',
    layout: 'v',
    cyls: 8,
    banks: 2,
    baseTorque: 540,
    peakRpm: 7600,
    redline: 9000,
    defaultBoost: 0,
    note: 'Flat-plane crank V8 with razor-sharp throttle response.',
  },
  v10_lfa: {
    name: 'Lexus LFA 4.8L V10',
    layout: 'v',
    cyls: 10,
    banks: 2,
    baseTorque: 480,
    peakRpm: 7800,
    redline: 9500,
    defaultBoost: 0,
    note: '72° V10 famous for its F1-like howl to 9,500 RPM.',
  },
  v12_enzo: {
    name: 'Ferrari F140 6.5L V12',
    layout: 'v',
    cyls: 12,
    banks: 2,
    baseTorque: 710,
    peakRpm: 7600,
    redline: 9250,
    defaultBoost: 0,
    note: '65° naturally aspirated V12 symphony. Bang gaps go 65°, 55°, 65°, 55°.',
  },
  w16_bugatti: {
    name: 'Bugatti 8.0L W16',
    layout: 'w',
    cyls: 16,
    banks: 4,
    baseTorque: 1250,
    peakRpm: 5600,
    redline: 7000,
    defaultBoost: 22,
    note: 'Quad-Turbo 16-cylinder W-configuration hypercar monster.',
  },
  rotary_13b: {
    name: 'Mazda 13B Twin-Rotor',
    layout: 'rotary',
    cyls: 4,
    banks: 1,
    baseTorque: 265,
    peakRpm: 7400,
    redline: 9000,
    defaultBoost: 12,
    note: 'Spinning triangular Wankel rotor—no pistons, pure rpm.',
  },
};

// The mechanics of each engine; see buildEngine() in engine-physics.js for what the fields mean.
// Bore and stroke are the real sizes in mm (MotoGP is the 81 mm rule limit). Rods without a "rod" value and all cam
// timing are typical figures, not factory data.
// Firing orders: Coyote, 458, F140 (65/55 degree uneven gaps, shared crankpins) and W16 checked against published sources.
// LFA: Toyota's order is not published; this is the usual 72 degree V10 order. MotoGP: 180 degree crank, one known pattern.
const V_OFF = 0.24; // the two rods sharing a crankpin sit side by side
const MECH = {
  v4_motogp: { paint: '#57503f', bore: 81, stroke: 48.5, rod: 105, vAngle: 90, cam: 'race', gearDrive: true, rows: [[45, 0, [1, 2]], [-45, V_OFF, [3, 4]]],
    fireDeg: { 1: 0, 4: 270, 3: 450, 2: 540 }, label: '90° V4 • UNEVEN BANGS' },
  i4_k20: { paint: '#a3211c', bore: 86, stroke: 86, rod: 139, vAngle: 0, cam: 'vtecLow', rows: [[0, 0, [1, 2, 3, 4]]], order: [1, 3, 4, 2], label: 'INLINE-4 • 1-3-4-2' },
  i6_rb26: { paint: '#6b7178', bore: 86, stroke: 73.7, rod: 121.5, vAngle: 0, cam: 'sport', rows: [[0, 0, [1, 2, 3, 4, 5, 6]]], order: [1, 5, 3, 6, 2, 4], label: 'INLINE-6 • 1-5-3-6-2-4' },
  f6_gt3: { paint: '#1d2024', bore: 102, stroke: 81.5, vAngle: 180, cam: 'sport', rows: [[90, 0, [1, 2, 3]], [-90, 0.5, [4, 5, 6]]], order: [1, 6, 2, 4, 3, 5], label: 'FLAT-6 BOXER • 1-6-2-4-3-5' },
  v8_coyote: { paint: '#1f4a94', bore: 92.2, stroke: 92.7, rod: 150.7, vAngle: 90, rows: [[45, 0, [1, 2, 3, 4]], [-45, V_OFF, [5, 6, 7, 8]]], order: [1, 5, 4, 8, 6, 3, 7, 2], label: '90° CROSSPLANE V8 • 1-5-4-8-6-3-7-2' },
  v8_flat: { paint: '#b01f17', bore: 94, stroke: 81, vAngle: 90, cam: 'sport', rows: [[45, 0, [1, 2, 3, 4]], [-45, V_OFF, [5, 6, 7, 8]]], order: [1, 8, 3, 6, 4, 5, 2, 7], label: '90° FLAT-PLANE V8 • SIDES TAKE TURNS' },
  v10_lfa: { paint: '#a9aeb4', bore: 88, stroke: 79, vAngle: 72, cam: 'sport', rows: [[36, 0, [1, 2, 3, 4, 5]], [-36, V_OFF, [6, 7, 8, 9, 10]]], order: [1, 6, 5, 10, 2, 7, 3, 8, 4, 9], label: '72° V10 • BANG EVERY 72°' },
  v12_enzo: { paint: '#b01f17', bore: 94, stroke: 78, vAngle: 65, cam: 'sport', rows: [[32.5, 0, [1, 2, 3, 4, 5, 6]], [-32.5, V_OFF, [7, 8, 9, 10, 11, 12]]],
    fireDeg: { 1: 0, 7: 65, 5: 120, 11: 185, 3: 240, 9: 305, 6: 360, 12: 425, 2: 480, 8: 545, 4: 600, 10: 665 }, label: '65° V12 • BANG EVERY 65° THEN 55°' },
  w16_bugatti: { paint: '#2a3442', bore: 86, stroke: 86, vAngle: 90, pitch: 1.5, rows: [[52.5, 0, [1, 3, 5, 7]], [37.5, 0.5, [2, 4, 6, 8]], [-37.5, 0.13, [9, 11, 13, 15]], [-52.5, 0.63, [10, 12, 14, 16]]],
    order: [1, 14, 9, 4, 7, 12, 15, 6, 13, 8, 3, 16, 11, 2, 5, 10], label: 'W16 • FOUR ROWS, ONE CRANK' },
};
for (const [key, spec] of Object.entries(MECH)) {
  MECH[key] = buildEngine(spec);
  if (ICONIC_ENGINES[key].cyls !== MECH[key].cylinders.length) throw new Error(`cyl mismatch ${key}`);
}
const VTEC_RPM = 5800;

const GEAR_RATIOS = {
  R: -3.2,
  N: 0,
  1: 3.4,
  2: 2.25,
  3: 1.62,
  4: 1.24,
  5: 0.98,
  6: 0.80,
  7: 0.66,
};

export function mountIconicEngines(container) {
  container.innerHTML = `
    <div class="game-shell">
      <div>
        <div class="canvas-frame">
          <canvas id="ico-canvas" width="840" height="580"></canvas>
        </div>

        <div class="retro-panel drive-panel">
          <div>
            <h2 class="panel-title">Gear shifter</h2>
            <div id="ico-gearbox"></div>
          </div>

          <div class="drive-pedals">
            <h2 class="panel-title">Pedals and starter</h2>
            <div class="btn-row">
              <button type="button" id="ico-clutch" class="retro-btn pedal pedal-clutch">Clutch<small>SPACE</small></button>
              <button type="button" id="ico-brake" class="retro-btn pedal pedal-brake">Brake<small>S or ↓</small></button>
              <button type="button" id="ico-gas" class="retro-btn pedal pedal-gas">Throttle<small>W or ↑</small></button>
            </div>
            <div class="btn-row">
              <button type="button" id="ico-ign" class="retro-btn retro-btn-primary">Ignition: ON</button>
            </div>
          </div>
        </div>

        <div class="telemetry-strip">
          <div class="stat-box">
            <div class="stat-label">RPM / Redline</div>
            <div class="stat-value" id="ico-rpm">950</div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Speed</div>
            <div class="stat-value" id="ico-speed">0 km/h</div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Output</div>
            <div class="stat-value" id="ico-power">0 HP</div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Gear &amp; Clutch</div>
            <div class="stat-value" id="ico-gear">N | ENGAGED</div>
          </div>
        </div>
      </div>

      <aside class="retro-panel">
        <h2 class="panel-title">Iconic Engine Selector</h2>

        <div class="control-group">
          <label class="control-label" for="ico-select">Choose Engine</label>
          <select id="ico-select" class="retro-select">
            <option value="v4_motogp">MotoGP 1.0L V4 (16.5k RPM)</option>
            <option value="i4_k20">Honda K20A VTEC (I4)</option>
            <option value="i6_rb26">Nissan RB26DETT (Inline-6)</option>
            <option value="f6_gt3">Porsche 4.0L Flat-6 (Boxer)</option>
            <option value="v8_coyote" selected>Ford Coyote 5.0L V8</option>
            <option value="v8_flat">Ferrari 458 Flat-Plane V8</option>
            <option value="v10_lfa">Lexus LFA 4.8L V10</option>
            <option value="v12_enzo">Ferrari F140 6.5L V12</option>
            <option value="w16_bugatti">Bugatti 8.0L W16 Quad-Turbo</option>
            <option value="rotary_13b">Mazda 13B Twin-Rotor (Wankel)</option>
          </select>
        </div>

        <div class="control-group">
          <div class="control-label">
            <span>Turbo / Boost</span>
            <span class="control-val" id="val-iboost">0 PSI</span>
          </div>
          <input id="sl-iboost" type="range" min="0" max="28" value="0" />
        </div>

        <div class="control-group">
          <div class="control-label">
            <span>Final Drive Ratio</span>
            <span class="control-val" id="val-ifinal">3.73:1</span>
          </div>
          <input id="sl-ifinal" type="range" min="250" max="500" value="373" />
        </div>

        <div class="control-group">
          <div class="control-label">
            <span>Rev Limiter Offset</span>
            <span class="control-val" id="val-ired">+0 RPM</span>
          </div>
          <input id="sl-ired" type="range" min="-1000" max="1500" step="250" value="0" />
        </div>

        <div class="info-note" id="ico-note">
          Classic 90° Crossplane DOHC V8 muscle.
        </div>
      </aside>
    </div>
  `;

  const canvas = container.querySelector('#ico-canvas');
  const ctx = crispContext(canvas);

  const els = {
    select: container.querySelector('#ico-select'),
    slBoost: container.querySelector('#sl-iboost'),
    slFinal: container.querySelector('#sl-ifinal'),
    slRed: container.querySelector('#sl-ired'),
    valBoost: container.querySelector('#val-iboost'),
    valFinal: container.querySelector('#val-ifinal'),
    valRed: container.querySelector('#val-ired'),
    btnClutch: container.querySelector('#ico-clutch'),
    btnBrake: container.querySelector('#ico-brake'),
    btnGas: container.querySelector('#ico-gas'),
    btnIgn: container.querySelector('#ico-ign'),
    rpm: container.querySelector('#ico-rpm'),
    speed: container.querySelector('#ico-speed'),
    power: container.querySelector('#ico-power'),
    gear: container.querySelector('#ico-gear'),
    note: container.querySelector('#ico-note'),
  };

  const state = {
    engineKey: 'v8_coyote',
    maxBoost: 0,
    finalDrive: 3.73,
    redOffset: 0,
    running: true,
    rpm: 950,
    crankAngle: 0,
    throttle: 0,
    clutch: 0,
    brake: 0,
    gear: 'N',
    wheelRpm: 0,
    boostPsi: 0,
    liftBoost: 0,
    limiterCut: false,
    frontView: false,
    slow: false,
    keys: { gas: false, brake: false },
    ptr: { gas: false, brake: false },
  };

  function applyPreset() {
    const cfg = ICONIC_ENGINES[state.engineKey];
    state.maxBoost = cfg.defaultBoost;
    els.slBoost.value = cfg.defaultBoost;
    els.valBoost.textContent = `${cfg.defaultBoost} PSI`;
    els.note.textContent = cfg.note;
    viewButtons.setViewVisible(cfg.layout !== 'rotary'); // a rotary has no cams or valves
  }
  const viewButtons = addViewButtons(container.querySelector('.canvas-frame'), state, () => audio.playClick());
  addTurning(canvas, BAY, state);
  applyPreset();

  els.select.addEventListener('change', () => {
    state.engineKey = els.select.value;
    applyPreset();
    audio.playClick();
  });

  els.slBoost.addEventListener('input', () => {
    state.maxBoost = Number(els.slBoost.value);
    els.valBoost.textContent = `${state.maxBoost} PSI`;
  });
  els.slFinal.addEventListener('input', () => {
    state.finalDrive = Number(els.slFinal.value) / 100;
    els.valFinal.textContent = `${state.finalDrive.toFixed(2)}:1`;
  });
  els.slRed.addEventListener('input', () => {
    state.redOffset = Number(els.slRed.value);
    els.valRed.textContent = `${state.redOffset >= 0 ? '+' : ''}${state.redOffset} RPM`;
  });

  const gearbox = createGearbox({
    mount: container.querySelector('#ico-gearbox'),
    controls: container,
    clutchBtn: els.btnClutch,
    state,
    topGear: 7,
    ratios: GEAR_RATIOS,
    finalDrive: () => state.finalDrive,
    redline: () => Math.max(4500, ICONIC_ENGINES[state.engineKey].redline + state.redOffset),
    peakTorque: () => ICONIC_ENGINES[state.engineKey].baseTorque * (1 + (state.maxBoost / 14.7) * 0.85),
    torqueAt: (rpm) => torqueAt(rpm, boostAt(rpm, state.maxBoost)) - frictionAt(rpm),
    note: (html) => { els.note.innerHTML = html; },
  });

  const holdPedal = (btn, key) => bindPedal(btn, () => { state.ptr[key] = true; }, () => { state.ptr[key] = false; });
  holdPedal(els.btnBrake, 'brake');
  holdPedal(els.btnGas, 'gas');

  els.btnIgn.addEventListener('click', () => {
    state.running = !state.running;
    if (state.running) state.rpm = Math.max(state.rpm, 950);
    els.btnIgn.textContent = state.running ? 'Ignition: ON' : 'Ignition: OFF (Click to Start)';
    audio.playClick();
  });

  function onKeyDown(e) {
    if (keyIsForControl(e)) return;
    const k = e.key.toLowerCase();
    if (k === 'w' || e.key === 'ArrowUp') { state.keys.gas = true; e.preventDefault(); }
    if (k === 's' || e.key === 'ArrowDown') { state.keys.brake = true; e.preventDefault(); }
  }
  function onKeyUp(e) {
    const k = e.key.toLowerCase();
    if (k === 'w' || e.key === 'ArrowUp') state.keys.gas = false;
    if (k === 's' || e.key === 'ArrowDown') state.keys.brake = false;
  }
  function releaseKeys() { state.keys.gas = false; state.keys.brake = false; }
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', releaseKeys);

  // a small engine has small bearings and pistons, so it rubs less
  const frictionAt = (rpm, key = state.engineKey) => (20 + (rpm / 1000) * 7) * Math.min(1, ICONIC_ENGINES[key].baseTorque / 250);
  /** Full-throttle twist in Nm. */
  function torqueAt(rpm, boostPsi, key = state.engineKey) {
    const cfg = ICONIC_ENGINES[key];
    const norm = (rpm - cfg.peakRpm) / (cfg.peakRpm * 0.75);
    const ve = Math.max(0.35, 1 - 0.52 * norm * norm);
    const vtecBoost = key === 'i4_k20' && rpm > VTEC_RPM ? 1.24 : 1.0;
    return cfg.baseTorque * ve * vtecBoost * (1 + (boostPsi / 14.7) * 0.85);
  }

  // One car per engine, sized for its factory settings, so more boost really does make it faster.
  const boostAt = (rpm, max) => max * Math.max(0, Math.min(1, (rpm - 2200) / 3000));
  const cars = Object.fromEntries(Object.entries(ICONIC_ENGINES).map(([key, cfg]) => [key, carFor({
    peakTorque: cfg.baseTorque * (1 + (cfg.defaultBoost / 14.7) * 0.85),
    torqueAt: (rpm) => torqueAt(rpm, boostAt(rpm, cfg.defaultBoost), key) - frictionAt(rpm, key),
    redline: cfg.redline,
    topRatio: GEAR_RATIOS[7] * 3.73,
  })]));

  let lastTime = performance.now();
  let rafId = 0;

  function step(now) {
    const dt = Math.min(0.032, (now - lastTime) / 1000);
    lastTime = now;

    const cfg = ICONIC_ENGINES[state.engineKey];
    const redline = Math.max(4500, cfg.redline + state.redOffset);

    const targetGas = state.keys.gas || state.ptr.gas ? 1 : 0;
    const targetBrake = state.keys.brake || state.ptr.brake ? 1 : 0;

    state.throttle += (targetGas - state.throttle) * Math.min(1, dt * 12);
    const clutchEngage = gearbox.step(dt);
    state.brake += (targetBrake - state.brake) * Math.min(1, dt * 14);

    const targetBoost = state.running && state.rpm > 2400
      ? state.maxBoost * state.throttle * Math.min(1, (state.rpm - 2200) / 3000)
      : 0;
    // the throttle eases shut over a few frames, so remember the boost it had when the lift began
    if (state.throttle > 0.4) state.liftBoost = state.boostPsi;
    else if (state.throttle < 0.15) {
      if (state.liftBoost > 4) audio.playTurboBOV(state.liftBoost / 12);
      state.liftBoost = 0;
    }
    state.boostPsi += (targetBoost - state.boostPsi) * Math.min(1, dt * 4);

    if (state.rpm >= redline) state.limiterCut = true;
    else if (state.rpm < redline - 240) state.limiterCut = false;

    const effT = state.running && !state.limiterCut ? state.throttle * gearbox.torqueCut() : 0;
    const engTorque = torqueAt(state.rpm, state.boostPsi) * effT;

    const idleTorque = state.running && state.rpm < 950 ? (950 - state.rpm) * 0.22 : 0;
    const friction = frictionAt(state.rpm);

    const ratio = GEAR_RATIOS[state.gear] * state.finalDrive;

    if (state.gear === 'N' || clutchEngage < 0.05) {
      state.rpm += ((engTorque + idleTorque - friction) / 0.14) * dt * 8.5;
      state.wheelRpm *= Math.max(0, 1 - dt * (0.25 + state.brake * 2.5));
    } else {
      const slipRpm = state.rpm - (state.gear === 'R' ? Math.abs(state.wheelRpm * ratio) : state.wheelRpm * ratio);
      const link = gearbox.link(900); // plates in the manual, oil in the automatic
      const freeT = engTorque + idleTorque - friction;
      // the automatic carries the engine's own push plus whatever pulls the two speeds together
      const wanted = link.ease ? freeT + (slipRpm * 0.18) / (8.5 * Math.max(link.ease, dt)) : slipRpm * 0.55;
      const clutchTorque = Math.max(-link.most, Math.min(link.most, wanted * clutchEngage));

      state.rpm += ((freeT - clutchTorque) / 0.18) * dt * 8.5;

      const wheelDriveT = clutchTorque * link.boost * Math.abs(ratio);
      const car = cars[state.engineKey];
      const drag = roadDrag(car, state.wheelRpm, state.brake);
      const wheelDir = state.gear === 'R' ? -1 : 1;
      state.wheelRpm += ((wheelDriveT * wheelDir - drag) / car.inertia) * dt * 5;
      if (state.gear !== 'R' && state.wheelRpm < 0) state.wheelRpm = 0;
      if (state.gear === 'R' && state.wheelRpm > 0) state.wheelRpm = 0;

      if (state.running && state.rpm < 450 && clutchEngage > 0.65) {
        state.running = false;
        state.rpm = 0;
        els.btnIgn.textContent = 'Ignition: STALLED (Click to Restart)';
      }
    }

    if (!state.running) state.rpm = Math.max(0, state.rpm - dt * 1400);
    else state.rpm = Math.max(0, Math.min(redline + 250, state.rpm));

    const mech = MECH[state.engineKey]; // undefined for the rotary, which has no reciprocating parts to make it lumpy
    const ripple = mech ? speedRipple(mech, state.crankAngle, state.rpm, state.running ? Math.max(0.15, state.throttle) : 0,
      sparkAdvance(state.rpm, state.boostPsi)) : 1;
    state.crankAngle += (state.rpm > 1 ? displaySpeed(state.rpm, state.slow) * ripple : 0) * dt;
    audio.updateEngine(state.rpm, state.throttle, cfg.cyls, state.running && state.rpm > 120, state.boostPsi, mech ? mech.sound : null,
      { voice: state.engineKey, cut: state.limiterCut });

    const hp = Math.max(0, (engTorque * state.rpm) / 7127);
    const speedKmh = Math.abs(state.wheelRpm) * 0.118;

    els.rpm.textContent = `${Math.round(state.rpm)} / ${redline}`;
    els.speed.textContent = `${Math.round(speedKmh)} km/h`;
    els.power.textContent = `${Math.round(hp)} HP / ${Math.round(engTorque)} Nm`;
    els.gear.textContent = `${gearbox.label()} | ${gearbox.status()}`;

    render(cfg, redline, speedKmh, hp);
    rafId = requestAnimationFrame(step);
  }

  function render(cfg, redline, speedKmh, hp) {
    const W = canvas.logicalWidth;
    const H = canvas.logicalHeight;
    labBackdrop(ctx, W, H, 460, { wall: '#181e28', floor: '#1e242d' });

    // Engine Block Array Container (Left)
    const st = {
      crankAngle: state.crankAngle, running: state.running, sparkOn: state.running && !state.limiterCut,
      throttle: state.throttle, rpm: state.rpm, boost: state.boostPsi, rich: false,
    };
    const mech = MECH[state.engineKey]; // undefined for the rotary
    // VTEC really does swap to a taller cam lobe
    if (state.engineKey === 'i4_k20' && state.rpm > VTEC_RPM) st.cam = 'vtecHigh';
    drawEngine(ctx, mech || 'rotary', BAY, { x: BAY.x + 8, y: BAY.y + 48, w: BAY.w - 16, h: BAY.h - 90 }, st, state);
    drawFiringStrip(ctx, BAY.x + 14, BAY.y + BAY.h - 34, BAY.w - 28, mech ? firingMarks(mech) : rotaryMarks, mech ? Math.PI * 4 : Math.PI * 2, state.crankAngle, st.sparkOn);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 14px "JetBrains Mono", monospace';
    ctx.fillText(`${cfg.name.toUpperCase()} • ${cfg.layout === 'rotary' ? '2 ROTORS, NO PISTONS' : `${cfg.cyls} CYL (${cfg.layout.toUpperCase()})`}`, BAY.x + 16, BAY.y + 24);
    const label = !mech ? 'BOTH ROTORS SIDE BY SIDE • BLUE IN, ORANGE OUT'
      : `${state.frontView ? 'FRONT VIEW' : mech.vAngle ? 'FROM ABOVE' : 'SIDE VIEW'} • ${st.cam ? 'VTEC! BIG CAMS ON' : mech.label}`;
    ctx.textAlign = 'left';
    ctx.font = 'bold 10px "JetBrains Mono", monospace';
    ctx.fillStyle = '#9fb4ff';
    ctx.fillText(label, BAY.x + 16, BAY.y + 42);

    // Instruments (right side)
    const tachMax = Math.ceil((redline + 1000) / 1000) * 1000;
    const big = tachMax > 12000;
    dashPlate(ctx, 612, 10, 218, 560);
    drawDial(ctx, { x: 721, y: 108, r: 84, value: state.rpm, max: big ? Math.ceil(tachMax / 2000) * 2000 : tachMax, step: big ? 2000 : 1000, minor: big ? 4 : 5, div: 1000,
      unit: 'RPM x1000', redFrom: redline, lcd: gearbox.label(), lamp: state.rpm >= redline * 0.94 });
    drawDial(ctx, { x: 721, y: 270, r: 64, value: speedKmh, max: 400, step: 40, minor: 4, unit: 'km/h', lcd: Math.round(speedKmh), digits: 0.145 });
    drawDial(ctx, { x: 721, y: 402, r: 54, value: state.boostPsi, max: 30, step: 5, unit: 'BOOST PSI', redFrom: 25, lcd: state.boostPsi.toFixed(1), digits: 0.19 });
    drawLcd(ctx, 630, 482, 86, 26, 'POWER', `${Math.round(hp)} HP`);
    drawLcd(ctx, 726, 482, 86, 26, 'GEAR', gearbox.label());
    drawLcd(ctx, 630, 528, 86, 26, 'REDLINE', String(redline), '#ff6a4a');
    drawLcd(ctx, 726, 528, 86, 26, gearbox.converter() ? 'AUTOMATIC' : 'CLUTCH', gearbox.converter() ? gearbox.status() : state.clutch > 0.5 ? 'OPEN' : 'LOCKED');
  }

  rafId = requestAnimationFrame(step);

  return () => {
    cancelAnimationFrame(rafId);
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', releaseKeys);
    gearbox.destroy();
    audio.stopEngine();
  };
}
