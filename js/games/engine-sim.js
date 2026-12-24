import { audio } from '../audio.js?v=10';
import { createGearbox, bindPedal, keyIsForControl } from '../gearbox.js?v=8';
import {
  crispContext, labBackdrop, blockCasting, boltHead, instrumentPanel, withShadow, tube,
} from '../render-kit.js?v=2';
import { carFor, roadDrag } from '../road-load.js?v=1';
import { buildEngine, sparkAdvance, speedRipple, displaySpeed } from '../engine-physics.js?v=1';
import { drawEngine, addTurning, drawFiringStrip, firingMarks, addViewButtons } from '../engine-view.js?v=5';
import { drawDial, dashPlate } from '../gauges.js?v=1';

const BAY = { x: 10, y: 10, w: 592, h: 520 }; // where the engine stands on the canvas

// Real cylinder layouts; see buildEngine() in engine-physics.js for what rows / order mean.
// Sizes in mm. Rod lengths are typical values. Every piston, valve and spark is worked out from the crank angle.
const V_OFF = 0.24; // the two rods sharing a crankpin sit side by side
const ENGINE_CONFIGS = {
  i4: { name: 'Inline-4 DOHC', cyls: 4, baseTorque: 210, peakRpm: 6200, view: 'SIDE VIEW',
    mech: buildEngine({ paint: '#a3211c', bore: 86, stroke: 86, rod: 146, vAngle: 0, rows: [[0, 0, [1, 2, 3, 4]]], order: [1, 3, 4, 2] }) },
  v6: { name: 'V6 Twin-Cam', cyls: 6, baseTorque: 310, peakRpm: 6000, view: '60° V FROM ABOVE',
    mech: buildEngine({ paint: '#5b636d', bore: 95.5, stroke: 81.4, vAngle: 60, rows: [[30, 0, [1, 3, 5]], [-30, V_OFF, [2, 4, 6]]], order: [1, 2, 3, 4, 5, 6] }) },
  v8: { name: 'V8 Crossplane', cyls: 8, baseTorque: 440, peakRpm: 5600, view: '90° V FROM ABOVE',
    mech: buildEngine({ paint: '#1f4a94', bore: 92.2, stroke: 92.7, rod: 150.7, vAngle: 90, rows: [[45, 0, [1, 3, 5, 7]], [-45, V_OFF, [2, 4, 6, 8]]], order: [1, 8, 4, 3, 6, 5, 7, 2] }) },
  b4: { name: 'Flat-4 Boxer', cyls: 4, baseTorque: 245, peakRpm: 6400, view: 'FROM ABOVE',
    mech: buildEngine({ paint: '#1d2024', bore: 99.5, stroke: 79, rod: 130.5, vAngle: 180, rows: [[90, 0, [1, 3]], [-90, 0.5, [2, 4]]], order: [1, 3, 2, 4] }) },
};

const GEAR_RATIOS = {
  R: -3.35,
  N: 0,
  1: 3.45,
  2: 2.15,
  3: 1.48,
  4: 1.12,
  5: 0.89,
  6: 0.72,
};

export function mountEngineSim(container) {
  container.innerHTML = `
    <div class="game-shell">
      <div>
        <div class="canvas-frame">
          <canvas id="eng-canvas" width="840" height="636"></canvas>
        </div>

        <div class="retro-panel drive-panel">
          <div>
            <h2 class="panel-title">Gear shifter</h2>
            <div id="eng-gearbox"></div>
          </div>

          <div class="drive-pedals">
            <h2 class="panel-title">Pedals and ignition</h2>
            <div class="btn-row">
              <button type="button" id="btn-clutch" class="retro-btn pedal pedal-clutch">Clutch<small>SPACE</small></button>
              <button type="button" id="btn-brake" class="retro-btn pedal pedal-brake">Brake<small>S or ↓</small></button>
              <button type="button" id="btn-gas" class="retro-btn pedal pedal-gas">Throttle<small>W or ↑</small></button>
            </div>
            <div class="btn-row">
              <button type="button" id="btn-ignition" class="retro-btn retro-btn-primary">Engine: ON</button>
              <button type="button" id="btn-dyno" class="retro-btn">Run Dyno Pull</button>
            </div>
          </div>
        </div>

        <div class="telemetry-strip">
          <div class="stat-box">
            <div class="stat-label">RPM / Redline</div>
            <div class="stat-value" id="eng-rpm">900</div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Wheel Speed</div>
            <div class="stat-value" id="eng-speed">0 km/h</div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Power / Torque</div>
            <div class="stat-value" id="eng-power">0 HP</div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Gear &amp; Clutch</div>
            <div class="stat-value" id="eng-gear">N | ENGAGED</div>
          </div>
        </div>
      </div>

      <aside class="retro-panel">
        <h2 class="panel-title">ECU &amp; Mechanical Tuning</h2>

        <div class="control-group">
          <label class="control-label" for="eng-layout">Engine Architecture</label>
          <select id="eng-layout" class="retro-select">
            <option value="i4">Inline-4 DOHC (2.0L)</option>
            <option value="b4">Flat-4 Boxer (2.5L)</option>
            <option value="v6">V6 Twin-Cam (3.5L)</option>
            <option value="v8">V8 Crossplane (5.0L)</option>
          </select>
        </div>

        <div class="control-group">
          <div class="control-label">
            <span>Turbo Max Boost</span>
            <span class="control-val" id="val-boost">12 PSI</span>
          </div>
          <input id="sl-boost" type="range" min="0" max="26" value="12" />
        </div>

        <div class="control-group">
          <div class="control-label">
            <span>Redline Limit</span>
            <span class="control-val" id="val-redline">7500 RPM</span>
          </div>
          <input id="sl-redline" type="range" min="6000" max="10500" step="250" value="7500" />
        </div>

        <div class="control-group">
          <div class="control-label">
            <span>Final Drive Ratio</span>
            <span class="control-val" id="val-final">3.90:1</span>
          </div>
          <input id="sl-final" type="range" min="280" max="510" value="390" />
        </div>

        <div class="control-group">
          <div class="control-label">
            <span>Flywheel Mass</span>
            <span class="control-val" id="val-fly">8 kg</span>
          </div>
          <input id="sl-fly" type="range" min="4" max="16" value="8" />
        </div>

        <div class="control-group">
          <div class="control-label">
            <span>Air-Fuel Ratio (AFR)</span>
            <span class="control-val" id="val-afr">12.8:1</span>
          </div>
          <input id="sl-afr" type="range" min="105" max="155" value="128" />
        </div>

        <div class="info-note" id="eng-status-note">
          Hold the clutch (<strong>SPACE</strong>), pick a gear, then let go. Get the white rev needle into the green band for a silky shift!
        </div>
      </aside>
    </div>
  `;

  const canvas = container.querySelector('#eng-canvas');
  const ctx = crispContext(canvas);

  const els = {
    layout: container.querySelector('#eng-layout'),
    slBoost: container.querySelector('#sl-boost'),
    slRedline: container.querySelector('#sl-redline'),
    slFinal: container.querySelector('#sl-final'),
    slFly: container.querySelector('#sl-fly'),
    slAfr: container.querySelector('#sl-afr'),
    valBoost: container.querySelector('#val-boost'),
    valRedline: container.querySelector('#val-redline'),
    valFinal: container.querySelector('#val-final'),
    valFly: container.querySelector('#val-fly'),
    valAfr: container.querySelector('#val-afr'),
    btnClutch: container.querySelector('#btn-clutch'),
    btnBrake: container.querySelector('#btn-brake'),
    btnGas: container.querySelector('#btn-gas'),
    btnIgnition: container.querySelector('#btn-ignition'),
    btnDyno: container.querySelector('#btn-dyno'),
    rpm: container.querySelector('#eng-rpm'),
    speed: container.querySelector('#eng-speed'),
    power: container.querySelector('#eng-power'),
    gear: container.querySelector('#eng-gear'),
    note: container.querySelector('#eng-status-note'),
  };

  const state = {
    layout: 'i4',
    maxBoost: 12,
    redline: 7500,
    finalDrive: 3.9,
    flywheel: 8,
    afr: 12.8,
    running: true,
    rpm: 900,
    crankAngle: 0,
    turboAngle: 0,
    turbineAngle: 0, // the automatic's converter: the side joined to the gears
    oilFlow: 0,
    throttle: 0,
    clutch: 0,
    brake: 0,
    gear: 'N',
    wheelRpm: 0,
    boostPsi: 0,
    liftBoost: 0,
    limiterCut: false,
    dynoRunning: false,
    dynoData: [],
    frontView: false,
    slow: false,
    keys: { gas: false, brake: false },
    pointer: { gas: false, brake: false },
  };

  addViewButtons(container.querySelector('.canvas-frame'), state, () => audio.playClick());
  addTurning(canvas, BAY, state);

  function setStatusNote(msg, isWarn = false) {
    els.note.innerHTML = msg;
    els.note.classList.toggle('has-warning', !!isWarn);
  }

  const gearbox = createGearbox({
    mount: container.querySelector('#eng-gearbox'),
    controls: container,
    clutchBtn: els.btnClutch,
    state,
    topGear: 6,
    ratios: GEAR_RATIOS,
    finalDrive: () => state.finalDrive,
    redline: () => state.redline,
    peakTorque: () => ENGINE_CONFIGS[state.layout].baseTorque * (1 + (state.maxBoost / 14.7) * 0.85),
    torqueAt: (rpm) => computeEngineTorque(rpm, 1, boostAt(rpm, state.maxBoost)) - frictionAt(rpm),
    note: setStatusNote,
  });

  const holdPedal = (btn, key) => bindPedal(btn, () => { state.pointer[key] = true; }, () => { state.pointer[key] = false; });
  holdPedal(els.btnBrake, 'brake');
  holdPedal(els.btnGas, 'gas');

  els.btnIgnition.addEventListener('click', () => {
    state.running = !state.running;
    if (state.running) {
      state.rpm = Math.max(state.rpm, 950);
      els.btnIgnition.textContent = 'Engine: ON';
      els.btnIgnition.classList.add('retro-btn-primary');
      setStatusNote('Engine started! Idle stabilized around 900 RPM.');
    } else {
      els.btnIgnition.textContent = 'Engine: OFF (Click to Start)';
      els.btnIgnition.classList.remove('retro-btn-primary');
      setStatusNote('Ignition OFF.');
    }
    audio.playClick();
  });

  els.btnDyno.addEventListener('click', () => {
    if (!state.running) {
      state.running = true;
      els.btnIgnition.textContent = 'Engine: ON';
      els.btnIgnition.classList.add('retro-btn-primary');
    }
    gearbox.setGear('4');
    state.rpm = 1800;
    state.wheelRpm = 1800 / (GEAR_RATIOS['4'] * state.finalDrive);
    state.dynoRunning = true;
    state.dynoData = [];
    setStatusNote('<strong>DYNO PULL IN PROGRESS (4th Gear)...</strong>');
    audio.playShiftClunk();
  });

  els.layout.addEventListener('change', () => {
    state.layout = els.layout.value;
    audio.playClick();
  });

  const bindRange = (input, label, fmt, key, scale = 1) => {
    input.addEventListener('input', () => {
      const v = Number(input.value) * scale;
      state[key] = v;
      label.textContent = fmt(v);
    });
  };
  bindRange(els.slBoost, els.valBoost, (v) => `${Math.round(v)} PSI`, 'maxBoost');
  bindRange(els.slRedline, els.valRedline, (v) => `${Math.round(v)} RPM`, 'redline');
  bindRange(els.slFinal, els.valFinal, (v) => `${v.toFixed(2)}:1`, 'finalDrive', 0.01);
  bindRange(els.slFly, els.valFly, (v) => `${Math.round(v)} kg`, 'flywheel');
  bindRange(els.slAfr, els.valAfr, (v) => `${v.toFixed(1)}:1`, 'afr', 0.1);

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

  const frictionAt = (rpm) => 18 + (rpm / 1000) * 6.5;
  function computeEngineTorque(rpm, throttle, boostPsi, layout = state.layout) {
    const cfg = ENGINE_CONFIGS[layout];
    const norm = (rpm - cfg.peakRpm) / (cfg.peakRpm * 0.75);
    const ve = Math.max(0.35, 1 - 0.55 * norm * norm);
    const boostMult = 1 + (boostPsi / 14.7) * 0.85;
    const afrPenalty = 1 - Math.abs(state.afr - 12.6) * 0.04;
    return cfg.baseTorque * ve * boostMult * afrPenalty * throttle;
  }

  // One car per engine, sized for the lab's starting settings, so more boost really does make it faster.
  const boostAt = (rpm, max) => max * Math.max(0, Math.min(1, (rpm - 2200) / 3000));
  const DYNO_ROLLERS = { inertia: 18, air: 0, brakes: 900 }; // indoors, so no wind
  const cars = Object.fromEntries(Object.entries(ENGINE_CONFIGS).map(([layout, cfg]) => [layout, carFor({
    peakTorque: cfg.baseTorque * (1 + (state.maxBoost / 14.7) * 0.85),
    torqueAt: (rpm) => computeEngineTorque(rpm, 1, boostAt(rpm, state.maxBoost), layout) - frictionAt(rpm),
    redline: state.redline,
    topRatio: GEAR_RATIOS[6] * state.finalDrive,
  })]));

  let lastTime = performance.now();
  let rafId = 0;

  function step(now) {
    const dt = Math.min(0.032, (now - lastTime) / 1000);
    lastTime = now;

    const targetGas = state.dynoRunning ? 1 : (state.keys.gas || state.pointer.gas ? 1 : 0);
    const targetBrake = state.keys.brake || state.pointer.brake ? 1 : 0;

    state.throttle += (targetGas - state.throttle) * Math.min(1, dt * 12);
    const clutchEngage = gearbox.step(dt, state.dynoRunning);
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
    state.boostPsi += (targetBoost - state.boostPsi) * Math.min(1, dt * 3.8);

    if (state.rpm >= state.redline) state.limiterCut = true;
    else if (state.rpm < state.redline - 220) state.limiterCut = false;

    const effectiveThrottle = state.running && !state.limiterCut ? state.throttle * gearbox.torqueCut() : 0;
    const engTorque = computeEngineTorque(state.rpm, effectiveThrottle, state.boostPsi);
    const idleTorque = state.running && state.rpm < 950 ? (950 - state.rpm) * 0.18 : 0;
    const frictionTorque = frictionAt(state.rpm);

    const ratio = GEAR_RATIOS[state.gear] * state.finalDrive;

    if (state.gear === 'N' || clutchEngage < 0.05) {
      const netT = engTorque + idleTorque - frictionTorque;
      const inertia = state.flywheel * 0.015;
      state.rpm += (netT / inertia) * dt * 9.5;
      state.wheelRpm *= Math.max(0, 1 - dt * (0.25 + state.brake * 2.5));
    } else {
      const slipRpm = state.rpm - (state.gear === 'R' ? Math.abs(state.wheelRpm * ratio) : state.wheelRpm * ratio);
      const link = gearbox.link(450); // plates in the manual, oil in the automatic
      const engInertia = state.flywheel * 0.018;
      const freeT = engTorque + idleTorque - frictionTorque;
      // the automatic carries the engine's own push plus whatever pulls the two speeds together
      const wanted = link.ease ? freeT + (slipRpm * engInertia) / (9.5 * Math.max(link.ease, dt)) : slipRpm * 0.45;
      const clutchTorque = Math.max(-link.most, Math.min(link.most, wanted * clutchEngage));

      const netEngT = freeT - clutchTorque;
      state.rpm += (netEngT / engInertia) * dt * 9.5;

      const wheelDriveT = clutchTorque * link.boost * Math.abs(ratio);
      const car = state.dynoRunning ? DYNO_ROLLERS : cars[state.layout];
      const drag = roadDrag(car, state.wheelRpm, state.brake);
      const wheelDir = state.gear === 'R' ? -1 : 1;
      state.wheelRpm += ((wheelDriveT * wheelDir - drag) / car.inertia) * dt * 5;
      if (state.gear !== 'R' && state.wheelRpm < 0) state.wheelRpm = 0;
      if (state.gear === 'R' && state.wheelRpm > 0) state.wheelRpm = 0;

      if (state.running && state.rpm < 450 && clutchEngage > 0.65) {
        state.running = false;
        state.rpm = 0;
        els.btnIgnition.textContent = 'Engine: STALLED (Click to Restart)';
        els.btnIgnition.classList.remove('retro-btn-primary');
        setStatusNote('<strong>ENGINE STALLED!</strong> Pick <strong>1st</strong> and hold the throttle as you let the clutch (<strong>SPACE</strong>) go!', true);
      }
    }

    if (!state.running) {
      state.rpm = Math.max(0, state.rpm - dt * 1200);
    } else {
      state.rpm = Math.max(0, Math.min(state.redline + 250, state.rpm));
    }

    if (state.dynoRunning) {
      const hp = (engTorque * state.rpm) / 7127;
      state.dynoData.push({ rpm: state.rpm, hp, tq: engTorque });
      if (state.rpm >= state.redline - 150) {
        state.dynoRunning = false;
        const peakHp = Math.max(...state.dynoData.map((d) => d.hp));
        const peakTq = Math.max(...state.dynoData.map((d) => d.tq));
        setStatusNote(`<strong>DYNO COMPLETE!</strong> Peak: <strong>${Math.round(peakHp)} HP</strong> / <strong>${Math.round(peakTq)} Nm</strong>.`);
      }
    }

    const mech = ENGINE_CONFIGS[state.layout].mech;
    const ripple = speedRipple(mech, state.crankAngle, state.rpm, state.running ? Math.max(0.15, state.throttle) : 0,
      sparkAdvance(state.rpm, state.boostPsi), state.flywheel);
    state.crankAngle += (state.rpm > 1 ? displaySpeed(state.rpm, state.slow) * ripple : 0) * dt;
    const oil = gearbox.converter();
    if (oil && state.rpm > 1) {
      const slip = Math.abs(state.rpm - oil.shaft) / Math.max(state.rpm, oil.shaft);
      state.turbineAngle += displaySpeed(state.rpm, state.slow) * Math.min(1.5, oil.shaft / state.rpm) * dt;
      state.oilFlow += slip * (1 - oil.lock) * 110 * dt;
    }
    state.turboAngle += (4 + state.boostPsi * 1.9) * dt;

    const cfg = ENGINE_CONFIGS[state.layout];
    audio.updateEngine(state.rpm, state.throttle, cfg.cyls, state.running && state.rpm > 120, state.boostPsi, mech.sound,
      { voice: state.layout, cut: state.limiterCut });

    const hpNow = Math.max(0, (engTorque * state.rpm) / 7127);
    const speedKmh = Math.abs(state.wheelRpm) * 0.118;
    els.rpm.textContent = `${Math.round(state.rpm)} / ${state.redline}`;
    els.speed.textContent = `${Math.round(speedKmh)} km/h`;
    els.power.textContent = `${Math.round(hpNow)} HP / ${Math.round(engTorque)} Nm`;
    els.gear.textContent = `${gearbox.label()} | ${gearbox.status()}`;

    render(cfg, speedKmh);
    rafId = requestAnimationFrame(step);
  }

  function drawClutch(clutchX, clutchY, steelV) {
    // flywheel + ring gear teeth
    steelV(clutchX, clutchY - 42, 12, 84, '#9aa4b0');
    ctx.fillStyle = '#c9a227';
    for (let y = clutchY - 40 + ((state.crankAngle * 6) % 8); y <= clutchY + 36; y += 8) ctx.fillRect(clutchX - 3, y, 3, 4);
    // friction disc (slides right when clutch pressed)
    const gap = state.clutch * 24;
    const fg = ctx.createLinearGradient(0, clutchY - 36, 0, clutchY + 36);
    const fc = state.clutch > 0.5 ? '#c0392b' : '#8a6d3b';
    fg.addColorStop(0, '#2a2016');
    fg.addColorStop(0.5, fc);
    fg.addColorStop(1, '#2a2016');
    ctx.fillStyle = fg;
    ctx.fillRect(clutchX + 14 + gap, clutchY - 36, 9, 72);
    // pressure plate
    steelV(clutchX + 23 + gap, clutchY - 32, 6, 64, '#c4ccd6');
    // splined input shaft
    tube(ctx, clutchX + 29 + gap, clutchY, clutchX + 83, clutchY, 12, '#aeb7c3', { cap: 'butt' });
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 1;
    for (let x = clutchX + 34 + gap; x < clutchX + 80; x += 4) {
      ctx.beginPath(); ctx.moveTo(x, clutchY - 5); ctx.lineTo(x, clutchY + 5); ctx.stroke();
    }

    ctx.fillStyle = '#e6ebf1';
    ctx.font = 'bold 12px "JetBrains Mono", monospace';
    ctx.fillText('CLUTCH', clutchX - 2, clutchY - 60);
  }

  // The automatic's torque converter, cut in half: the engine turns the pump (right, orange),
  // the pump throws oil at the turbine (left, blue), and the turbine turns the gears.
  function drawConverter(x, y, oil, steelV) {
    steelV(x, y - 44, 5, 88, '#9aa4b0'); // flex plate
    ctx.fillStyle = '#c9a227';
    for (let ty = y - 42 + ((state.crankAngle * 6) % 8); ty <= y + 40; ty += 8) ctx.fillRect(x - 3, ty, 3, 4);

    const mid = x + 44;
    const half = (top, side, angle, light, dark) => { // one bowl of blades
      const cy = y + top * 27;
      ctx.save();
      ctx.beginPath();
      ctx.arc(mid + side * 2, cy, 17, side > 0 ? -Math.PI / 2 : Math.PI / 2, side > 0 ? Math.PI / 2 : Math.PI * 1.5);
      ctx.closePath();
      ctx.fillStyle = dark;
      ctx.fill();
      ctx.clip();
      ctx.strokeStyle = light;
      ctx.lineWidth = 2;
      for (let by = cy - 24 + ((angle * 6) % 7); by < cy + 24; by += 7) {
        ctx.beginPath(); ctx.moveTo(mid + side * 2, by); ctx.lineTo(mid + side * 20, by + 3); ctx.stroke();
      }
      ctx.restore();
    };
    // shell, welded round the pump and bolted to the engine
    ctx.fillStyle = '#5b6470';
    ctx.strokeStyle = '#aeb7c3';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x + 12, y - 47, 56, 94, 18);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#3a0f14'; // transmission oil is red
    ctx.beginPath();
    ctx.roundRect(x + 16, y - 43, 48, 86, 14);
    ctx.fill();
    for (const top of [-1, 1]) {
      half(top, 1, state.crankAngle, '#ffb070', '#8a4a1f');
      half(top, -1, state.turbineAngle, '#9cc4ff', '#28507f');
      // oil going round, faster when the two sides turn at different speeds
      const slip = state.rpm > 1 ? Math.min(1, Math.abs(state.rpm - oil.shaft) / state.rpm) * (1 - oil.lock) : 0;
      ctx.strokeStyle = `rgba(255, 90, 90, ${0.25 + 0.75 * slip})`;
      ctx.lineWidth = 3;
      ctx.setLineDash([6, 5]);
      ctx.lineDashOffset = -top * state.oilFlow;
      ctx.beginPath(); ctx.arc(mid, y + top * 27, 8, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
    }
    steelV(mid - 3, y - 12, 6, 24, '#d9b45a'); // stator, turns the oil round between the two
    // lock-up clutch: closes against the shell, then nothing slips
    ctx.fillStyle = oil.lock > 0.5 ? '#37c871' : '#8a6d3b';
    ctx.fillRect(x + 22 - oil.lock * 5, y - 38, 4, 76);
    tube(ctx, x + 26, y, x + 83, y, 10, '#aeb7c3', { cap: 'butt' });

    ctx.fillStyle = '#e6ebf1';
    ctx.font = 'bold 12px "JetBrains Mono", monospace';
    ctx.fillText('TORQUE CONVERTER', x - 14, y - 60);
  }

  function render(cfg, speedKmh) {
    const W = canvas.logicalWidth;
    const H = canvas.logicalHeight;
    labBackdrop(ctx, W, H, 500, { wall: '#181e28', floor: '#1e242d' });

    // Engine block with the working engine inside, drawn to scale
    const mech = cfg.mech;
    const st = {
      crankAngle: state.crankAngle, running: state.running, sparkOn: state.running && !state.limiterCut,
      throttle: state.throttle, rpm: state.rpm, boost: state.boostPsi, rich: state.afr < 12,
    };
    drawEngine(ctx, mech, BAY, { x: BAY.x + 10, y: BAY.y + 34, w: BAY.w - 20, h: BAY.h - 74 }, st, state);
    ctx.fillStyle = '#ffe9a8';
    ctx.font = 'bold 12px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`${cfg.name.toUpperCase()} • ${state.frontView ? 'FRONT VIEW: CAMS TURN AT HALF SPEED' : cfg.view}`, BAY.x + 16, BAY.y + 22);
    drawFiringStrip(ctx, BAY.x + 14, BAY.y + BAY.h - 34, BAY.w - 28, firingMarks(mech), Math.PI * 4, state.crankAngle, st.sparkOn);
    ctx.textAlign = 'left';

    // Turbo and clutch stand in the row under the engine
    // Turbocharger (snail housing) with glowing exhaust manifold
    ctx.save();
    ctx.translate(2, 177);
    ctx.scale(0.72, 0.72);
    const tx = 50;
    const ty = 562;
    const heat = Math.min(1, (state.rpm / state.redline) * state.throttle);
    ctx.save();
    ctx.shadowColor = `rgba(255,${90 + heat * 60},20,${heat})`;
    ctx.shadowBlur = 16 * heat;
    tube(ctx, tx - 14, 492, tx - 14, ty - 14, 11, `#${Math.round(110 + heat * 145).toString(16).padStart(2, '0')}${Math.round(70 + heat * 30).toString(16).padStart(2, '0')}3c`);
    ctx.restore();
    withShadow(ctx, () => {
      const hg = ctx.createRadialGradient(tx - 8, ty - 8, 2, tx, ty, 30);
      hg.addColorStop(0, '#c7ccd3');
      hg.addColorStop(0.6, '#6c737d');
      hg.addColorStop(1, '#2a2f36');
      ctx.fillStyle = hg;
      ctx.beginPath();
      // volute: spiral-ish housing
      ctx.moveTo(tx + 26, ty);
      for (let a = 0; a <= Math.PI * 2; a += 0.2) {
        const rr = 22 + (a / (Math.PI * 2)) * 8;
        ctx.lineTo(tx + Math.cos(a) * rr, ty + Math.sin(a) * rr);
      }
      ctx.lineTo(tx + 30, ty - 14);
      ctx.lineTo(tx + 44, ty - 14);
      ctx.lineTo(tx + 44, ty - 2);
      ctx.closePath();
      ctx.fill();
    }, 10, 2, 5, 0.5);
    ctx.fillStyle = '#07090c';
    ctx.beginPath();
    ctx.arc(tx, ty, 18, 0, Math.PI * 2);
    ctx.fill();
    // compressor wheel
    ctx.save();
    ctx.translate(tx, ty);
    ctx.rotate(state.turboAngle);
    for (let bl = 0; bl < 10; bl++) {
      ctx.rotate((Math.PI * 2) / 10);
      const bgd = ctx.createLinearGradient(0, 0, 16, 0);
      bgd.addColorStop(0, '#e9edf2');
      bgd.addColorStop(1, '#7d8794');
      ctx.fillStyle = bgd;
      ctx.beginPath();
      ctx.moveTo(4, -1);
      ctx.quadraticCurveTo(10, -6, 16, -3);
      ctx.lineTo(16, 0);
      ctx.quadraticCurveTo(10, -1, 4, 2);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    boltHead(ctx, tx, ty, 4, '#e8c15a');
    ctx.fillStyle = '#aab4c3';
    ctx.font = 'bold 12px "JetBrains Mono", monospace';
    ctx.fillText('TURBO', tx - 18, ty + 52);

    // Bellhousing with flywheel, clutch disc, pressure plate and input shaft
    const clutchX = 122;
    const clutchY = 573;
    blockCasting(ctx, clutchX - 8, clutchY - 56, 98, 112, '#8a929c', 10);
    ctx.fillStyle = '#06080b';
    ctx.beginPath();
    ctx.roundRect(clutchX - 2, clutchY - 48, 86, 96, 6);
    ctx.fill();

    const steelV = (x, y, w, h, base) => {
      const g = ctx.createLinearGradient(0, y, 0, y + h);
      g.addColorStop(0, '#4a525d');
      g.addColorStop(0.25, base);
      g.addColorStop(0.5, '#ffffff');
      g.addColorStop(0.75, base);
      g.addColorStop(1, '#3a414b');
      ctx.fillStyle = g;
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = 'rgba(8,10,14,0.85)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x, y, w, h);
    };
    const oil = gearbox.converter();
    if (oil) drawConverter(clutchX, clutchY, oil, steelV);
    else drawClutch(clutchX, clutchY, steelV);
    ctx.restore();


    // Gauges (Right)
    const tachMax = Math.ceil((state.redline + 500) / 1000) * 1000;
    const boostMax = Math.max(15, Math.ceil((state.maxBoost + 1) / 5) * 5);
    dashPlate(ctx, 612, 10, 218, 520);
    drawDial(ctx, { x: 721, y: 112, r: 86, value: state.rpm, max: tachMax, step: 1000, div: 1000, unit: 'RPM x1000', redFrom: state.redline,
      lcd: Math.round(state.rpm), lamp: state.rpm >= state.redline * 0.96 });
    drawDial(ctx, { x: 721, y: 285, r: 70, value: speedKmh, max: 280, step: 40, minor: 4, unit: 'km/h', lcd: Math.round(speedKmh), digits: 0.14 });
    drawDial(ctx, { x: 721, y: 437, r: 66, value: state.boostPsi, max: boostMax, step: 5, unit: 'BOOST PSI', redFrom: state.maxBoost > 0 ? state.maxBoost * 0.95 : Infinity,
      lcd: state.boostPsi.toFixed(1), digits: 0.2 });

    // Dyno Graph (Bottom)
    const dx = 172, dy = 540, dw = 658, dh = 88;
    instrumentPanel(ctx, dx, dy, dw, dh, 'LIVE DYNO CURVE  HORSEPOWER (RED) & TORQUE (YELLOW)');

    if (state.dynoData.length > 2) {
      ctx.strokeStyle = '#ff4d4d';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      state.dynoData.forEach((d, i) => {
        const px = dx + 14 + ((d.rpm - 1500) / (state.redline - 1500)) * (dw - 28);
        const py = dy + dh - 14 - Math.min(1, d.hp / 800) * (dh - 36);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();

      ctx.strokeStyle = '#ffd23f';
      ctx.lineWidth = 2;
      ctx.beginPath();
      state.dynoData.forEach((d, i) => {
        const px = dx + 14 + ((d.rpm - 1500) / (state.redline - 1500)) * (dw - 28);
        const py = dy + dh - 14 - Math.min(1, d.tq / 800) * (dh - 36);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();
    }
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
