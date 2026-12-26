import { audio } from '../audio.js?v=12';
import { createGearbox, bindPedal, keyIsForControl } from '../gearbox.js?v=10';
import {
  crispContext, labBackdrop, sideCarBody, sideWheel, groundShadow, coolingFan,
  instrumentPanel, glowStroke, tube, boltHead,
} from '../render-kit.js?v=2';
import { drawDial, drawLcd, dashPlate } from '../gauges.js?v=1';
import { addTurning, lab3d, dragHint } from '../turning.js?v=2';

import {
  PARTS, ENGINE, DYNO, engineTorque, steadyBoost, turboLag, chargeTemp, pullStep, tuneHealth,
} from '../dyno-physics.js?v=2';

// timing = degrees earlier than the ECU's own cautious spark map
const TUNE_PRESETS = {
  stock: { name: 'Stock Street', boost: 9, afr: 12.3, timing: 0, redline: 7000 },
  sport: { name: 'Sport Intake + Exhaust', boost: 13, afr: 12.3, timing: 2, redline: 7500 },
  stage2: { name: 'Stage 2 Turbo Tune', boost: 18, afr: 12.0, timing: 3, redline: 8250 },
  race: { name: 'Full Race Build', boost: 26, afr: 11.8, timing: 9, redline: 9250 },
};
const IDLE = 1050;
const MAX_ROLLER_KMH = 320; // real rolling roads have a top speed too
const KMH_PER_WHEEL_RPM = DYNO.tyre * (Math.PI / 30) * 3.6;

const GEAR_RATIOS = { R: -3.2, N: 0, 1: 3.35, 2: 2.15, 3: 1.52, 4: 1.14, 5: 0.90, 6: 0.74 };
const FINAL_DRIVE = 3.9;
const ROLLER_WINDAGE = 6e-6; // fast rollers churn a lot of air; left out of the dyno pull, which corrects for it

export function mountDynoTuner(container) {
  container.innerHTML = `
    <div class="game-shell">
      <div>
        <div class="canvas-frame">
          <canvas id="dyno-canvas" width="840" height="500" role="img" aria-label="A car on a rolling road, with a graph of its power and torque."></canvas>
        </div>

        <div class="retro-panel drive-panel">
          <div>
            <h2 class="panel-title">Gear shifter</h2>
            <div id="dy-gearbox"></div>
          </div>

          <div class="drive-pedals">
            <h2 class="panel-title">Pedals</h2>
            <div class="btn-row">
              <button type="button" id="dy-clutch" class="retro-btn pedal pedal-clutch">Clutch<small>SPACE</small></button>
              <button type="button" id="dy-brake" class="retro-btn pedal pedal-brake">Brake<small>S or ↓</small></button>
              <button type="button" id="dy-gas" class="retro-btn pedal pedal-gas">Rev<small>W or ↑</small></button>
            </div>
            <div class="btn-row">
              <button type="button" id="dy-pull" class="retro-btn retro-btn-primary">Run Dyno Pull</button>
              <button type="button" id="dy-base" class="retro-btn">Save Baseline</button>
            </div>
          </div>
        </div>

        <div class="telemetry-strip">
          <div class="stat-box">
            <div class="stat-label">Peak HP (wheels)</div>
            <div class="stat-value" id="dy-peakhp">0 HP</div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Peak Torque (wheels)</div>
            <div class="stat-value" id="dy-peaktq">0 Nm</div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Live Boost</div>
            <div class="stat-value" id="dy-boost">0.0 PSI</div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Tune Health</div>
            <div class="stat-value" id="dy-health">SAFE</div>
          </div>
        </div>
      </div>

      <aside class="retro-panel">
        <h2 class="panel-title">ECU &amp; Dyno Tuning</h2>

        <div class="control-group">
          <label class="control-label" for="dy-preset">Tune Preset</label>
          <select id="dy-preset" class="retro-select">
            <option value="stock">Stock Street</option>
            <option value="sport" selected>Sport Intake + Exhaust</option>
            <option value="stage2">Stage 2 Turbo Tune</option>
            <option value="race">Full Race Build</option>
          </select>
        </div>

        <div class="control-group">
          <div class="control-label">
            <span>Turbo Boost</span>
            <span class="control-val" id="val-dboost">13 PSI</span>
          </div>
          <input id="sl-dboost" type="range" min="0" max="28" value="13" />
        </div>

        <div class="control-group">
          <div class="control-label">
            <span>Air-Fuel Ratio (AFR)</span>
            <span class="control-val" id="val-dafr">12.3:1</span>
          </div>
          <input id="sl-dafr" type="range" min="105" max="155" value="123" />
        </div>

        <div class="control-group">
          <div class="control-label">
            <span>Ignition Timing (earlier)</span>
            <span class="control-val" id="val-dtim">+2°</span>
          </div>
          <input id="sl-dtim" type="range" min="-4" max="16" value="2" />
        </div>

        <div class="control-group">
          <div class="control-label">
            <span>Redline RPM</span>
            <span class="control-val" id="val-dred">7500 RPM</span>
          </div>
          <input id="sl-dred" type="range" min="6500" max="9500" step="250" value="7500" />
        </div>

        <div class="info-note" id="dy-note" role="status">
          Click <strong>Run Dyno Pull</strong> to sweep from 1,500 RPM to Redline. Save a baseline, tweak Boost/AFR/Timing, and compare your new power curve!
        </div>
      </aside>
    </div>
  `;

  const canvas = container.querySelector('#dyno-canvas');
  const ctx = crispContext(canvas);
  const model = lab3d(() => import('../dyno3d.js?v=3'));
  const look = {};
  addTurning(canvas, { x: 0, y: 0, w: 492, h: 312 }, look, { ready: () => model.ready, yaw: [-75, 75], pitch: [-8, 50] });

  const els = {
    preset: container.querySelector('#dy-preset'),
    slBoost: container.querySelector('#sl-dboost'),
    slAfr: container.querySelector('#sl-dafr'),
    slTim: container.querySelector('#sl-dtim'),
    slRed: container.querySelector('#sl-dred'),
    valBoost: container.querySelector('#val-dboost'),
    valAfr: container.querySelector('#val-dafr'),
    valTim: container.querySelector('#val-dtim'),
    valRed: container.querySelector('#val-dred'),
    btnPull: container.querySelector('#dy-pull'),
    btnGas: container.querySelector('#dy-gas'),
    btnBrake: container.querySelector('#dy-brake'),
    btnClutch: container.querySelector('#dy-clutch'),
    btnBase: container.querySelector('#dy-base'),
    peakHp: container.querySelector('#dy-peakhp'),
    peakTq: container.querySelector('#dy-peaktq'),
    boost: container.querySelector('#dy-boost'),
    health: container.querySelector('#dy-health'),
    note: container.querySelector('#dy-note'),
  };

  const state = {
    parts: PARTS.sport, // what is bolted on; the sliders below are the tune
    maxBoost: 13,
    afr: 12.3,
    timing: 2,
    redline: 7500,
    rpm: 1050,
    throttle: 0,
    clutch: 0,
    brake: 0,
    running: true,
    wheelRpm: 1050 / (GEAR_RATIOS[4] * FINAL_DRIVE),
    gear: '4',
    boostPsi: 0,
    liftBoost: 0,
    pulling: false,
    pullTime: 0,
    limiterCut: false,
    spark: 10,
    wheelAngle: 0,
    rollerAngle: 0,
    fanPhase: 0,
    flameTimer: 0,
    curve: [],
    baseline: [],
    peakHp: 0,
    peakTq: 0,
    keys: { gas: false, brake: false },
    ptr: { gas: false, brake: false },
  };

  const gearbox = createGearbox({
    mount: container.querySelector('#dy-gearbox'),
    controls: container,
    clutchBtn: els.btnClutch,
    state,
    topGear: 6,
    ratios: GEAR_RATIOS,
    finalDrive: () => FINAL_DRIVE,
    redline: () => state.redline,
    peakTorque: () => 200 + 9 * state.maxBoost, // close enough to size the converter
    note: (html) => { els.note.innerHTML = html; },
  });

  function applyPreset(key) {
    const p = TUNE_PRESETS[key];
    state.parts = PARTS[key];
    state.maxBoost = p.boost;
    state.afr = p.afr;
    state.timing = p.timing;
    state.redline = p.redline;

    els.slBoost.value = p.boost;
    els.valBoost.textContent = `${p.boost} PSI`;
    els.slAfr.value = Math.round(p.afr * 10);
    els.valAfr.textContent = `${p.afr.toFixed(1)}:1`;
    els.slTim.value = p.timing;
    els.valTim.textContent = `${p.timing >= 0 ? '+' : ''}${p.timing}°`;
    els.slRed.value = p.redline;
    els.valRed.textContent = `${p.redline} RPM`;
  }

  els.preset.addEventListener('change', () => {
    applyPreset(els.preset.value);
    els.note.innerHTML = `Fitted: <strong>${state.parts.label}</strong>. The sliders are the tune, so run a pull and see!`;
    audio.playClick();
  });

  els.slBoost.addEventListener('input', () => {
    state.maxBoost = Number(els.slBoost.value);
    els.valBoost.textContent = `${state.maxBoost} PSI`;
  });
  els.slAfr.addEventListener('input', () => {
    state.afr = Number(els.slAfr.value) / 10;
    els.valAfr.textContent = `${state.afr.toFixed(1)}:1`;
  });
  els.slTim.addEventListener('input', () => {
    state.timing = Number(els.slTim.value);
    els.valTim.textContent = `${state.timing >= 0 ? '+' : ''}${state.timing}°`;
  });
  els.slRed.addEventListener('input', () => {
    state.redline = Number(els.slRed.value);
    els.valRed.textContent = `${state.redline} RPM`;
  });

  els.btnPull.addEventListener('click', () => {
    if (state.gear === 'N' || state.gear === 'R' || gearbox.converter()) { // an automatic is held in 4th for the test
      gearbox.setGear('4');
    }
    state.pulling = true;
    state.rpm = 1500;
    state.pullTime = 0;
    state.boostPsi = 0;
    state.limiterCut = false;
    state.curve = [];
    state.peakHp = 0;
    state.peakTq = 0;
    audio.playShiftClunk();
    els.note.textContent = `Dyno Pull in progress (Gear ${state.gear})...`;
  });

  els.btnBase.addEventListener('click', () => {
    if (state.curve.length > 2) {
      state.baseline = state.curve.map((p) => ({ ...p }));
      els.note.textContent = 'Baseline saved! Change your tuning sliders and run another pull to compare.';
      audio.playClick();
    }
  });

  const holdPedal = (btn, key) => bindPedal(btn, () => { state.ptr[key] = true; }, () => { state.ptr[key] = false; });
  holdPedal(els.btnBrake, 'brake');
  holdPedal(els.btnGas, 'gas');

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

  const endPull = (why) => {
    state.pulling = false;
    state.liftBoost = state.boostPsi;
    const knocked = state.curve.some((p) => p.knock);
    els.note.textContent = `${why} Peak: ${Math.round(state.peakHp)} HP / ${Math.round(state.peakTq)} Nm at the wheels.`
      + (knocked ? ' Orange dots = knock, where the ECU had to make the spark later.' : '');
  };

  let health = null;
  let healthKey = '';
  function checkHealth() {
    const key = [state.parts.label, state.maxBoost, state.afr, state.timing, state.redline].join();
    if (key !== healthKey) { healthKey = key; health = tuneHealth(state.parts, state); }
    return health;
  }

  let lastTime = performance.now();
  let rafId = 0;

  function step(now) {
    const dt = Math.min(0.032, (now - lastTime) / 1000);
    lastTime = now;

    const clutchEngage = gearbox.step(dt, state.pulling);

    const targetGas = state.pulling ? 1 : (state.keys.gas || state.ptr.gas ? 1 : 0);
    const targetBrake = !state.pulling && (state.keys.brake || state.ptr.brake) ? 1 : 0;
    state.brake += (targetBrake - state.brake) * Math.min(1, dt * 14);
    state.throttle += (targetGas - state.throttle) * Math.min(1, dt * 10);

    // the throttle eases shut over a few frames, so remember the boost it had when the lift began
    if (state.throttle > 0.45) state.liftBoost = state.boostPsi;
    else if (state.throttle < 0.15) {
      if (state.liftBoost > 4) {
        audio.playTurboBOV(state.liftBoost / 12);
        if (state.afr < 12.0) { state.flameTimer = 0.22; audio.playBackfire(0.8); }
      }
      state.liftBoost = 0;
    }
    if (state.flameTimer > 0) state.flameTimer = Math.max(0, state.flameTimer - dt);

    const ratio = GEAR_RATIOS[state.gear];
    // The turbo needs plenty of exhaust to spin, so an engine revving with nothing to push makes little boost.
    const load = state.pulling ? 1 : 0.15 + 0.85 * (ratio ? clutchEngage : 0);
    const wantBoost = steadyBoost(state.parts, state.maxBoost, state.rpm, state.throttle) * load;
    const lag = wantBoost < state.boostPsi ? 0.15 : turboLag(state.parts, state.rpm);
    state.boostPsi += (wantBoost - state.boostPsi) * Math.min(1, dt / lag);

    if (state.rpm >= state.redline) state.limiterCut = true;
    else if (state.rpm < state.redline - 130) state.limiterCut = false;
    const cut = !state.pulling && (state.limiterCut || state.throttle < 0.06);
    const engine = engineTorque(state.parts, state, state.rpm, state.boostPsi, state.throttle * gearbox.torqueCut(), cut);
    state.spark = engine.spark;

    if (state.pulling) {
      // The drums are heavy. How fast the engine can speed them up is the measurement.
      const total = ratio * FINAL_DRIVE;
      const read = pullStep(engine.torque, state.rpm, total, dt);
      state.rpm = read.rpm;
      state.wheelRpm = state.rpm / total;
      state.pullTime += dt;
      if (state.pullTime > 0.35) { // let the throttle open first
        state.curve.push({ rpm: state.rpm, hp: read.hp, tq: read.tq, knock: engine.over > 0 });
        state.peakHp = Math.max(state.peakHp, read.hp);
        state.peakTq = Math.max(state.peakTq, read.tq);
      }
      if (state.rpm >= state.redline) endPull('Pull complete!');
      else if (state.wheelRpm * KMH_PER_WHEEL_RPM > MAX_ROLLER_KMH) endPull('The rollers hit their top speed, try a lower gear.');
      else if (state.pullTime > 60) endPull('The engine ran out of puff.');
    } else {
      let torque = engine.torque;
      // Off the throttle, the ECU feeds just enough fuel to stop the engine stalling.
      if (state.throttle < 0.06 && state.rpm < IDLE + 150) torque = Math.max(-25, Math.min(70, (IDLE - state.rpm) * 0.25));
      const toRpm = 30 / Math.PI;
      state.rpm = Math.max(700, state.rpm + (torque / ENGINE.inertia) * dt * toRpm);

      state.wheelRpm *= Math.max(0, 1 - dt * (0.03 + state.brake * 1.6));
      state.wheelRpm -= Math.sign(state.wheelRpm) * ROLLER_WINDAGE * state.wheelRpm ** 2 * dt;
      // brake pads also rub steadily, or an automatic in D would creep for ever against the pedal
      state.wheelRpm -= Math.sign(state.wheelRpm) * Math.min(Math.abs(state.wheelRpm), state.brake * 200 * dt);
      if (ratio !== 0 && clutchEngage > 0) {
        // The clutch rubs until engine and rollers turn together. The rollers are far heavier, so it is
        // mostly the engine that has to change speed.
        const total = ratio * FINAL_DRIVE;
        const heavy = (DYNO.drums + DYNO.wheels) * (DYNO.tyre / total) ** 2; // the drums, as the engine feels them
        const slip = (state.rpm - state.wheelRpm * total) / toRpm;
        const even = (slip * ENGINE.inertia * heavy) / (ENGINE.inertia + heavy);
        const link = gearbox.link(700); // plates in the manual, oil in the automatic
        const most = link.most * clutchEngage * dt;
        const spare = ((state.rpm - 700) / toRpm) * ENGINE.inertia + 60 * dt; // idle control won't let it stall
        const twist = Math.max(-most, Math.min(most, spare, even));
        state.rpm = Math.max(700, state.rpm - (twist / ENGINE.inertia) * toRpm);
        state.wheelRpm += ((twist * link.boost) / heavy) * toRpm / total;
      }
    }
    const speedKmh = Math.abs(state.wheelRpm) * KMH_PER_WHEEL_RPM;
    // Tyre and rollers touch, so their edges move at the same speed and they turn opposite ways.
    const edge = Math.sign(state.wheelRpm) * speedKmh * 1.6 * dt; // px, slowed down so you can see it
    state.wheelAngle += edge / 23;
    state.rollerAngle += edge / 14;
    state.fanPhase += (4 + state.throttle * 18) * dt;

    audio.updateEngine(state.rpm, state.throttle, 4, true, state.boostPsi, null, { voice: 'dyno', cut: state.limiterCut && state.throttle > 0.5 });

    const h = checkHealth();
    els.peakHp.textContent = `${Math.round(state.peakHp)} HP`;
    els.peakTq.textContent = `${Math.round(state.peakTq)} Nm`;
    els.boost.textContent = `${state.boostPsi.toFixed(1)} PSI`;
    els.health.textContent = h.over > 0 ? 'KNOCK RISK!' : h.hot ? 'LEAN & HOT!' : h.bounce ? 'VALVE BOUNCE!'
      : h.rich ? 'RICH (FLAMES)' : 'SAFE';
    els.health.classList.toggle('is-warning', h.over > 0 || h.hot || h.bounce);

    render(speedKmh, now);
    rafId = requestAnimationFrame(step);
  }

  // The flat picture, for devices without 3D.
  function drawFlatCell(W, H) {
    const floorY = 266;
    labBackdrop(ctx, W, H, floorY, { wall: '#181e28', floor: '#20262f' });

    // Dyno cell: raised steel deck with roller pit
    const deckG = ctx.createLinearGradient(0, floorY, 0, floorY + 30);
    deckG.addColorStop(0, '#59626e');
    deckG.addColorStop(0.12, '#323943');
    deckG.addColorStop(1, '#161a20');
    ctx.fillStyle = deckG;
    ctx.fillRect(20, floorY, 486, 30);
    ctx.fillStyle = 'rgba(255,210,63,0.85)';
    for (let x = 20; x < 506; x += 28) ctx.fillRect(x, floorY, 14, 3);

    const rwX = 368;
    const fwX = 186;
    // roller pit
    ctx.fillStyle = '#050608';
    ctx.beginPath();
    ctx.roundRect(rwX - 44, floorY + 1, 88, 26, 4);
    ctx.fill();
    for (const rx of [rwX - 18, rwX + 18]) {
      // chrome drum with knurl lines that turn
      const dg = ctx.createRadialGradient(rx - 5, floorY + 3, 2, rx, floorY + 8, 15);
      dg.addColorStop(0, '#ffffff');
      dg.addColorStop(0.45, '#a9b3bf');
      dg.addColorStop(1, '#3c434d');
      ctx.fillStyle = dg;
      ctx.beginPath();
      ctx.arc(rx, floorY + 8, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#06080b';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.save();
      ctx.translate(rx, floorY + 8);
      ctx.rotate(state.rollerAngle);
      ctx.strokeStyle = 'rgba(30,34,40,0.6)';
      ctx.lineWidth = 1;
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 10, Math.sin(a) * 10);
        ctx.lineTo(Math.cos(a) * 14, Math.sin(a) * 14);
        ctx.stroke();
      }
      ctx.restore();
      boltHead(ctx, rx, floorY + 8, 3.5);
    }
    // wheel chocks + tie-down strap on the front wheel
    ctx.fillStyle = '#d6a21c';
    ctx.beginPath();
    ctx.moveTo(fwX - 34, floorY); ctx.lineTo(fwX - 20, floorY); ctx.lineTo(fwX - 22, floorY - 10);
    ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(fwX + 34, floorY); ctx.lineTo(fwX + 20, floorY); ctx.lineTo(fwX + 22, floorY - 10);
    ctx.closePath(); ctx.fill();

    // Cooling blower in front of the car
    coolingFan(ctx, 62, floorY - 52, 30, state.fanPhase * 0.6);

    // Exhaust: heat shimmer always, flame on lift-off / rich mixture
    const exX = 426;
    const exY = floorY - 18;
    tube(ctx, exX - 14, exY, exX, exY, 7, '#b9c2cd', { chrome: true, cap: 'butt' });
    if (state.flameTimer > 0) {
      const fl = 30 + Math.random() * 22;
      const fg = ctx.createLinearGradient(exX, 0, exX + fl, 0);
      fg.addColorStop(0, 'rgba(160,200,255,0.95)');
      fg.addColorStop(0.2, 'rgba(255,240,180,0.95)');
      fg.addColorStop(0.55, 'rgba(255,140,20,0.85)');
      fg.addColorStop(1, 'rgba(255,60,0,0)');
      ctx.save();
      ctx.shadowColor = '#ff8a00';
      ctx.shadowBlur = 18;
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.moveTo(exX, exY - 4);
      ctx.quadraticCurveTo(exX + fl * 0.5, exY - 10 - Math.random() * 4, exX + fl, exY);
      ctx.quadraticCurveTo(exX + fl * 0.5, exY + 9 + Math.random() * 4, exX, exY + 4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else if (state.throttle > 0.1) {
      // too much petrol comes out as black smoke
      ctx.fillStyle = state.afr < 11.2 ? `rgba(18,18,20,${0.4 * state.throttle})` : `rgba(200,200,210,${0.06 * state.throttle})`;
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.arc(exX + 12 + i * 10 + Math.random() * 3, exY - i * 3, 5 + i * 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Car on the dyno (squats slightly under load)
    const squat = state.throttle * 2.2;
    groundShadow(ctx, 277, floorY + 1, 175, 7, 0.6);
    ctx.save();
    ctx.translate(277, floorY - 30);
    ctx.rotate((-squat * Math.PI) / 180);
    sideCarBody(ctx, { profile: 'coupe', color: '#2a62d8', L: 150, wb: 91, ar: 27, roofH: 64, splitter: 0.3, wingDeg: 6 });
    ctx.restore();

    // Wheels: rear spins with the rollers, front is strapped still
    sideWheel(ctx, fwX, floorY - 23, 23, 0);
    sideWheel(ctx, rwX, floorY - 23, 23, -state.wheelAngle);
    // ratchet strap from front wheel to the deck
    ctx.strokeStyle = '#e8b923';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(fwX - 14, floorY - 30);
    ctx.lineTo(fwX - 48, floorY + 2);
    ctx.stroke();
  }

  function render(speedKmh, now) {
    const W = canvas.logicalWidth;
    const H = canvas.logicalHeight;
    ctx.fillStyle = '#11151b';
    ctx.fillRect(0, 0, W, H);
    const cell = model.draw(ctx, { x: 0, y: 0, w: W, h: 312 }, { x: 4, y: 24, w: 488, h: 276 }, {
      color: '#2a62d8', throttle: state.throttle, wheelAngle: state.wheelAngle, rollerAngle: state.rollerAngle,
      fanPhase: state.fanPhase * 0.6, flame: state.flameTimer, rich: state.afr < 11.2, time: now / 1000,
    }, look.turn);
    if (!cell) drawFlatCell(W, H);
    else if (!look.turned) dragHint(ctx, 80, 22);

    // Instruments (top right)
    const tachMax = Math.ceil((state.redline + 1000) / 1000) * 1000;
    dashPlate(ctx, 498, 20, 320, 280);
    drawDial(ctx, { x: 582, y: 108, r: 70, value: state.rpm, max: tachMax, step: 1000, div: 1000, unit: 'RPM x1000', redFrom: state.redline,
      lcd: gearbox.label(), lamp: state.rpm >= state.redline * 0.94 });
    drawDial(ctx, { x: 738, y: 100, r: 60, value: speedKmh, max: 360, step: 40, minor: 4, unit: 'km/h', redFrom: MAX_ROLLER_KMH, lcd: Math.round(speedKmh), digits: 0.15 });
    drawDial(ctx, { x: 738, y: 236, r: 46, value: state.boostPsi, max: 30, step: 5, unit: 'BOOST PSI', redFrom: 25, lcd: state.boostPsi.toFixed(1), digits: 0.19 });
    drawLcd(ctx, 520, 214, 150, 26, 'AIR GOING INTO THE ENGINE', `${Math.round(chargeTemp(state.parts, state.boostPsi))} °C`);
    drawLcd(ctx, 520, 258, 150, 26, 'SPARK', `${Math.round(state.spark)}° EARLY`);

    // Live Dyno Graph (Bottom)
    const gx = 28, gy = 316, gw = 784, gh = 164;
    instrumentPanel(ctx, gx, gy, gw, gh, 'DYNO SHEET (AT THE WHEELS)  RED = HP  YELLOW = Nm  DASHED = BASELINE');

    // The scale grows to fit, so small and big engines both fill the sheet.
    const all = [...state.curve, ...state.baseline];
    const tallest = all.reduce((m, p) => Math.max(m, p.hp, p.tq), 250);
    const yMax = Math.ceil((tallest * 1.05) / 100) * 100;
    const xMax = all.reduce((m, p) => Math.max(m, p.rpm), state.redline);
    const left = gx + 40;
    const plotW = gw - 56;
    const plotH = gh - 50;
    const bottom = gy + gh - 22;
    const toX = (rpm) => left + ((rpm - 1500) / (xMax - 1500)) * plotW;
    const toY = (v) => bottom - (Math.max(0, v) / yMax) * plotH;
    ctx.font = '9px "JetBrains Mono", monospace';
    ctx.fillStyle = '#8fa39a';
    ctx.strokeStyle = 'rgba(143,163,154,0.22)';
    ctx.lineWidth = 1;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    const yStep = yMax > 400 ? 200 : 100;
    for (let v = 0; v <= yMax; v += yStep) {
      ctx.fillText(String(v), left - 6, toY(v));
      ctx.beginPath(); ctx.moveTo(left, toY(v)); ctx.lineTo(left + plotW, toY(v)); ctx.stroke();
    }
    ctx.textAlign = 'center';
    for (let r = 2000; r <= xMax; r += 1000) {
      ctx.fillText(String(r), toX(r), bottom + 11);
      ctx.beginPath(); ctx.moveTo(toX(r), bottom); ctx.lineTo(toX(r), bottom - plotH); ctx.stroke();
    }
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';

    const drawCurve = (data, dashed = false) => {
      if (data.length < 2) return;
      ctx.save();
      if (dashed) ctx.setLineDash([6, 5]);
      for (const [key, rgb, width] of [['hp', '255,77,77', 3], ['tq', '255,210,63', 2.5]]) {
        ctx.strokeStyle = `rgba(${rgb},${dashed ? 0.45 : 1})`;
        ctx.lineWidth = dashed ? width - 1 : width;
        ctx.shadowColor = dashed ? 'transparent' : `rgb(${rgb})`;
        ctx.shadowBlur = dashed ? 0 : 8;
        ctx.beginPath();
        data.forEach((d, i) => { if (i === 0) ctx.moveTo(toX(d.rpm), toY(d[key])); else ctx.lineTo(toX(d.rpm), toY(d[key])); });
        ctx.stroke();
      }
      ctx.restore();
      if (!dashed) {
        ctx.fillStyle = '#ff9a1f';
        data.forEach((d, i) => {
          if (!d.knock || i % 6) return;
          ctx.beginPath(); ctx.arc(toX(d.rpm), toY(d.tq) - 7, 2.4, 0, Math.PI * 2); ctx.fill();
        });
      }
    };

    drawCurve(state.baseline, true);
    drawCurve(state.curve, false);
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
