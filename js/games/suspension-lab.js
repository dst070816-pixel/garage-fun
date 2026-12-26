import { audio } from '../audio.js?v=12';
import { suspensionSound } from '../suspension-sound.js?v=6';
import { SuspensionRig, solveCorner, rawRoad } from '../suspension-physics.js?v=3';
import {
  crispContext, tube, forgedArm, bushing, ballJoint, boltHead, helixSpring,
  withShadow, paintedPanel, labBackdrop, sideWheel,
} from '../render-kit.js?v=2';
import { drawDial } from '../gauges.js?v=1';
import { keyIsForControl } from '../gearbox.js?v=10';
import { addTurning, lab3d, dragHint } from '../turning.js?v=2';

const SUSP_TYPES = {
  wishbone: {
    desc: 'Two arms hold the wheel, a short one above a long one.',
  },
  air: {
    desc: 'Rubber bags of air hold the car up instead of steel springs.',
  },
  macpherson: {
    desc: 'One arm and one springy leg. Most family cars have it.',
  },
  multilink: {
    desc: 'Five rods guide the wheel so it only goes up and down.',
  },
  solid_axle: {
    desc: 'One strong bar joins both wheels. If one tips, both tip.',
  },
  torsion_beam: {
    desc: 'Two arms joined by a bar that twists.',
  },
  pushrod: {
    desc: 'A rod pushes a spring hidden inside the car.',
  },
};

export function mountSuspensionLab(container) {
  container.innerHTML = `
    <div class="game-shell">
      <div>
        <div class="canvas-frame">
          <canvas id="susp-canvas" width="840" height="520" role="img" aria-label="One corner of a car rolling over the road, showing the wheel, arms, spring and damper moving."></canvas>
        </div>
        <div class="btn-row" style="margin-top:14px;">
          <button type="button" class="retro-btn" data-v="slow">Slow motion</button>
          <button type="button" id="btn-drop" class="retro-btn">Drop Test</button>
          <button type="button" id="btn-reset" class="retro-btn">Reset</button>
        </div>
        <div class="telemetry-strip">
          <div class="stat-box">
            <div class="stat-label">Camber Angle</div>
            <div class="stat-value" id="susp-camber">0.0°</div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Wheel Travel</div>
            <div class="stat-value" id="susp-travel">0 mm</div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Chassis Load</div>
            <div class="stat-value" id="susp-gforce">1.00 G</div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Status</div>
            <div class="stat-value" id="susp-status">NOMINAL</div>
          </div>
        </div>
        <details class="more-panel" id="susp-more">
          <summary>More numbers</summary>
          <canvas id="susp-graph" width="800" height="130" role="img" aria-label="Graph of how the wheel and the car body bounce"></canvas>
          <p class="graph-key"><span class="key-wheel">Wheel</span><span class="key-body">Car body</span></p>
          <dl class="fact-row">
            <div><dt>Spring moves</dt><dd id="susp-ratio"></dd></div>
            <div><dt>Push at the wheel</dt><dd id="susp-rate"></dd></div>
            <div><dt>Natural bounce</dt><dd id="susp-bounce"></dd></div>
            <div id="fact-air" hidden><dt>Air pressure</dt><dd id="susp-bar"></dd></div>
          </dl>
        </details>
      </div>

      <aside class="retro-panel is-compact" aria-label="Suspension setup">

        <div class="control-group">
          <label class="control-label" for="susp-type">Suspension Type</label>
          <select id="susp-type" class="retro-select">
            <option value="wishbone">Double Wishbone</option>
            <option value="air">Air Suspension</option>
            <option value="macpherson">MacPherson Strut</option>
            <option value="multilink">5-Link</option>
            <option value="pushrod">F1 Pushrod</option>
            <option value="solid_axle">Solid Axle</option>
            <option value="torsion_beam">Torsion Beam</option>
          </select>
          <p class="control-hint" id="susp-desc"></p>
        </div>

        <div class="control-group">
          <div class="control-label" id="road-name">Road</div>
          <div class="btn-grid-3" id="road-btns" role="group" aria-labelledby="road-name">
            <button type="button" class="retro-btn retro-btn-sm is-active" data-road="bump" aria-pressed="true">Bump</button>
            <button type="button" class="retro-btn retro-btn-sm" data-road="pothole" aria-pressed="false">Pothole</button>
            <button type="button" class="retro-btn retro-btn-sm" data-road="cobble" aria-pressed="false">Cobble</button>
            <button type="button" class="retro-btn retro-btn-sm" data-road="sine" aria-pressed="false">Wave</button>
            <button type="button" class="retro-btn retro-btn-sm" data-road="curb" aria-pressed="false">Kerb</button>
            <button type="button" class="retro-btn retro-btn-sm" data-road="manual" aria-pressed="false">Manual</button>
          </div>
        </div>

        <div class="control-group" id="manual-bump-group" hidden>
          <div class="control-label">
            <span>Manual Hydraulic Jack</span>
            <span class="control-val" id="val-manual">0 mm</span>
          </div>
          <input id="sl-manual" type="range" min="-65" max="85" value="0" />
          ${window.matchMedia('(hover: none)').matches ? '' : '<p class="control-hint">Or hold the up and down arrow keys.</p>'}
        </div>

        <div class="control-group" id="speed-group">
          <div class="control-label">
            <span>Rig Speed</span>
            <span class="control-val" id="val-speed">25 km/h</span>
          </div>
          <input id="sl-speed" type="range" min="0" max="80" value="25" />
        </div>

        <div class="control-group" id="air-group" hidden>
          <div class="control-label">
            <span>Air Bag Size</span>
            <span class="control-val" id="val-air">1.6 L</span>
          </div>
          <input id="sl-air" type="range" min="8" max="35" value="16" />
        </div>

        <div class="control-group" id="spring-group">
          <div class="control-label">
            <span>Spring Stiffness</span>
            <span class="control-val" id="val-spring">75 N/mm</span>
          </div>
          <input id="sl-spring" type="range" min="25" max="180" value="75" />
        </div>

        <div class="control-group">
          <div class="control-label">
            <span>Damper Damping</span>
            <span class="control-val" id="val-damper">45 %</span>
          </div>
          <input id="sl-damper" type="range" min="5" max="100" value="45" />
        </div>

        <div class="control-group" id="arm-group">
          <div class="control-label">
            <span>Upper Arm Ratio</span>
            <span class="control-val" id="val-arm">0.68x</span>
          </div>
          <input id="sl-arm" type="range" min="45" max="105" value="68" />
        </div>

        <div class="control-group">
          <div class="control-label">
            <span>Ride Height</span>
            <span class="control-val" id="val-ride">0 mm</span>
          </div>
          <input id="sl-ride" type="range" min="-35" max="40" value="0" />
        </div>
      </aside>
    </div>
  `;

  const canvas = container.querySelector('#susp-canvas');
  const ctx = crispContext(canvas);
  const model = lab3d(() => import('../suspension3d.js?v=3'));
  const look = {};
  addTurning(canvas, { x: 0, y: 0, w: 840, h: 390 }, look, { ready: () => model.ready, yaw: [-60, 60], pitch: [-7, 55] });
  const graph = container.querySelector('#susp-graph');
  const graphCtx = crispContext(graph);

  const els = {
    type: container.querySelector('#susp-type'),
    roadBtns: container.querySelectorAll('#road-btns button'),
    manualGroup: container.querySelector('#manual-bump-group'),
    slManual: container.querySelector('#sl-manual'),
    slSpeed: container.querySelector('#sl-speed'),
    slSpring: container.querySelector('#sl-spring'),
    slAir: container.querySelector('#sl-air'),
    valAir: container.querySelector('#val-air'),
    airGroup: container.querySelector('#air-group'),
    springGroup: container.querySelector('#spring-group'),
    factAir: container.querySelector('#fact-air'),
    bar: container.querySelector('#susp-bar'),
    slDamper: container.querySelector('#sl-damper'),
    slArm: container.querySelector('#sl-arm'),
    slRide: container.querySelector('#sl-ride'),
    valManual: container.querySelector('#val-manual'),
    valSpeed: container.querySelector('#val-speed'),
    valSpring: container.querySelector('#val-spring'),
    valDamper: container.querySelector('#val-damper'),
    valArm: container.querySelector('#val-arm'),
    valRide: container.querySelector('#val-ride'),
    camber: container.querySelector('#susp-camber'),
    travel: container.querySelector('#susp-travel'),
    gforce: container.querySelector('#susp-gforce'),
    status: container.querySelector('#susp-status'),
    desc: container.querySelector('#susp-desc'),
    btnDrop: container.querySelector('#btn-drop'),
    btnReset: container.querySelector('#btn-reset'),
    speedGroup: container.querySelector('#speed-group'),
    armGroup: container.querySelector('#arm-group'),
    more: container.querySelector('#susp-more'),
    ratio: container.querySelector('#susp-ratio'),
    rate: container.querySelector('#susp-rate'),
    bounce: container.querySelector('#susp-bounce'),
    btnSlow: container.querySelector('[data-v="slow"]'),
  };

  const rig = new SuspensionRig('wishbone');
  const state = {
    type: 'wishbone',
    road: 'bump',
    speed: 25,
    manualBump: 0,
    keys: new Set(), // arrow keys held down, they work the jack
    slow: false,
    calm: 0, // seconds with nothing happening
    history: [],
    peakLoad: 1,
    note: 'NOMINAL', // the last thing worth reading in Status, held for a moment because it is over in a blink
    noteUntil: 0,
  };

  function updateDesc() {
    els.desc.textContent = SUSP_TYPES[state.type].desc;
  }
  updateDesc();

  function clearReadings() {
    state.history = [];
    state.peakLoad = 1;
    state.note = 'NOMINAL';
  }

  const setSlider = (input, label, value, text) => { input.value = value; label.textContent = text; };

  // Every type comes with the springs, arms and room to move that a real car like it has.
  function showSetup() {
    const [min, max] = rig.L.spring;
    const { spring, damper, armRatio, ride } = rig.settings;
    els.slSpring.min = min;
    els.slSpring.max = max;
    setSlider(els.slSpring, els.valSpring, spring, `${spring} N/mm`);
    setSlider(els.slDamper, els.valDamper, damper, `${damper} %`);
    setSlider(els.slArm, els.valArm, armRatio * 100, `${armRatio.toFixed(2)}x`);
    const { bag } = rig.L;
    els.springGroup.hidden = !!bag;
    els.airGroup.hidden = !bag;
    els.factAir.hidden = !bag;
    if (bag) setSlider(els.slAir, els.valAir, rig.settings.litres * 10, `${rig.settings.litres.toFixed(1)} L`);
    els.armGroup.hidden = !rig.L.arm; // only the wishbone types have one upper arm
    const k = rig.L.road;
    els.slManual.min = Math.round(-65 * k);
    els.slManual.max = Math.round(80 * k);
    state.manualBump = 0;
    setSlider(els.slManual, els.valManual, 0, '0 mm');
    const [low, high] = rig.L.ride || [-35 * Math.max(k, 0.4), 40 * Math.max(k, 0.4)];
    els.slRide.min = Math.round(low);
    els.slRide.max = Math.round(high);
    setSlider(els.slRide, els.valRide, ride, `${ride} mm`);
  }
  showSetup();

  els.type.addEventListener('change', () => {
    state.type = els.type.value;
    rig.setType(state.type);
    clearReadings();
    showSetup();
    updateDesc();
    audio.playClick();
  });

  els.roadBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      els.roadBtns.forEach((b) => {
        b.classList.toggle('is-active', b === btn);
        b.setAttribute('aria-pressed', String(b === btn));
      });
      state.road = btn.dataset.road;
      state.keys.clear();
      els.manualGroup.hidden = state.road !== 'manual';
      els.speedGroup.hidden = state.road === 'manual';
      rig.s = 0;
      rig.plate = 0;
      rig.reset();
      clearReadings();
      audio.playClick();
    });
  });

  const bindRange = (input, label, fmt, apply, scale = 1) => {
    input.addEventListener('input', () => {
      const v = Number(input.value) * scale;
      apply(v);
      label.textContent = fmt(v);
    });
  };

  bindRange(els.slManual, els.valManual, (v) => `${Math.round(v)} mm`, (v) => { state.manualBump = v; });
  // Arrow keys work the jack: up or right lifts the wheel, down or left lowers it. It stays where you let go.
  const JACK_KEYS = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 };
  let lastClicked = null;
  container.addEventListener('pointerdown', (e) => { lastClicked = e.target.closest('input[type="range"], select'); });
  const keyIsTaken = (e) => {
    const t = e.target;
    if (t.closest?.('dialog')) return true;
    // a slider or menu last used with the mouse gives its arrow keys to the jack, one reached with Tab keeps them
    const spare = t === els.slManual || t === lastClicked;
    return !(spare && !e.ctrlKey && !e.metaKey && !e.altKey) && keyIsForControl(e);
  };
  function onKeyDown(e) {
    if (e.key === 'Tab') lastClicked = null;
    if (state.road !== 'manual' || !JACK_KEYS[e.key] || keyIsTaken(e)) return;
    e.preventDefault(); // no page scroll
    state.keys.add(e.key);
  }
  const onKeyUp = (e) => state.keys.delete(e.key);
  const releaseKeys = () => state.keys.clear();
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', releaseKeys);

  function workJack(dt) {
    let way = 0;
    for (const key of state.keys) way += JACK_KEYS[key];
    if (!way) return;
    const min = Number(els.slManual.min);
    const max = Number(els.slManual.max);
    const next = state.manualBump + Math.sign(way) * (max - min) * dt / 0.9; // the whole way in 0.9 seconds
    state.manualBump = Math.max(min, Math.min(max, next));
    setSlider(els.slManual, els.valManual, state.manualBump, `${Math.round(state.manualBump)} mm`);
  }

  bindRange(els.slSpeed, els.valSpeed, (v) => `${Math.round(v)} km/h`, (v) => { state.speed = v; });
  bindRange(els.slSpring, els.valSpring, (v) => `${Math.round(v)} N/mm`, (v) => rig.set({ spring: v }));
  bindRange(els.slAir, els.valAir, (v) => `${v.toFixed(1)} L`, (v) => rig.set({ litres: v }), 0.1);
  bindRange(els.slDamper, els.valDamper, (v) => `${Math.round(v)} %`, (v) => rig.set({ damper: v }));
  bindRange(els.slArm, els.valArm, (v) => `${v.toFixed(2)}x`, (v) => rig.set({ armRatio: v }), 0.01);
  bindRange(els.slRide, els.valRide, (v) => `${Math.round(v)} mm`, (v) => rig.set({ ride: v }));

  els.btnDrop.addEventListener('click', () => {
    rig.drop();
    audio.playClick();
  });

  els.btnReset.addEventListener('click', () => {
    rig.reset();
    clearReadings();
    audio.playClick();
  });

  els.btnSlow.addEventListener('click', () => {
    state.slow = !state.slow;
    els.btnSlow.textContent = state.slow ? 'Normal speed' : 'Slow motion';
    els.btnSlow.classList.toggle('retro-btn-primary', state.slow);
    audio.playClick();
  });

  // Realistic coilover: anodized threaded damper body, chrome shaft, adjuster
  // knob, spring perches and a true helical spring wrapped around the damper.
  function drawCoilover(x1, y1, x2, y2, coils = 7, width = 13, springColor = '#2ec4b6') {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    const nx = -uy;
    const ny = ux;
    const at = (d, s = 0) => [x1 + ux * d + nx * s, y1 + uy * d + ny * s];

    const bodyLen = len * 0.56;
    const padStart = 16;
    const padEnd = len - 12;

    const damper = () => {
      // top eye / top hat mount
      tube(ctx, ...at(2), ...at(14), width * 1.15, '#3b4252', { cap: 'butt' });
      // anodized threaded body
      const [bx1, by1] = at(14);
      const [bx2, by2] = at(bodyLen);
      tube(ctx, bx1, by1, bx2, by2, width * 0.95, '#c8962c', { cap: 'butt', gloss: 0.8 });
      // thread rings on the upper body
      ctx.save();
      ctx.strokeStyle = 'rgba(40,24,0,0.45)';
      ctx.lineWidth = 1;
      for (let d = 20; d < bodyLen * 0.55; d += 3) {
        const [ax, ay] = at(d, -width * 0.47);
        const [cx, cy] = at(d + 1.2, width * 0.47);
        ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(cx, cy); ctx.stroke();
      }
      ctx.restore();
      // damping adjuster knob near the bottom of the body
      tube(ctx, ...at(bodyLen - 10), ...at(bodyLen - 3), width * 1.25, '#d63b3b', { cap: 'butt' });
      // chrome piston rod + dust seal
      tube(ctx, ...at(bodyLen), ...at(len - 8), width * 0.42, '#c0c8d2', { chrome: true, cap: 'butt' });
      tube(ctx, ...at(bodyLen), ...at(bodyLen + 4), width * 0.62, '#1b1e24', { cap: 'butt' });
      // bottom clevis
      tube(ctx, ...at(len - 10), ...at(len), width * 0.9, '#5b6574', { cap: 'round' });
    };

    const perch = (d, col) => {
      const [cx, cy] = at(d);
      tube(ctx, cx - ux * 2.5, cy - uy * 2.5, cx + ux * 2.5, cy + uy * 2.5, (width + 6) * 2, col, { cap: 'butt' });
    };

    // spring wraps around the damper: back coils, damper, front coils
    helixSpring(ctx, ...at(padStart), ...at(padEnd), coils, width + 2, Math.max(4, width * 0.48), springColor, () => {
      damper();
      perch(padStart - 2, '#c43c3c');
      perch(padEnd + 2, '#c43c3c');
    });
  }

  // Rubber bag clamped to a metal can at the top. Its lower end rolls down over a smooth piston as it is squashed, so
  // the fold moves half as far as the piston does. The damper runs through the middle.
  function drawAirSpring([x1, y1], [x2, y2]) {
    const len = Math.hypot(x2 - x1, y2 - y1);
    const fold = 98 + (len - 209) * 0.5; // 209 px = length with the car standing at its normal height
    const pistonTop = fold - 26;
    ctx.save();
    ctx.translate(x1, y1);
    ctx.rotate(Math.atan2(y2 - y1, x2 - x1) - Math.PI / 2);
    tube(ctx, 0, len - 34, 0, len - 6, 11, '#c0c8d2', { chrome: true, cap: 'butt' });
    tube(ctx, 0, len - 8, 0, len, 13, '#5b6574');
    tube(ctx, 0, pistonTop, 0, len - 30, 31, '#aeb8c5', { cap: 'butt' });
    withShadow(ctx, () => {
      const g = ctx.createLinearGradient(-26, 0, 26, 0);
      g.addColorStop(0, '#0c0e11');
      g.addColorStop(0.3, '#4a515c');
      g.addColorStop(0.55, '#23272e');
      g.addColorStop(1, '#08090b');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(-19, 24);
      ctx.bezierCurveTo(-27, 34, -26, fold - 22, -26, fold - 12);
      ctx.arc(-20.5, fold - 8, 6, Math.PI, 0, true); // the rolled fold on each side
      ctx.lineTo(14.5, fold - 8);
      ctx.arc(20.5, fold - 8, 6, Math.PI, 0, true);
      ctx.bezierCurveTo(26, fold - 22, 27, 34, 19, 24);
      ctx.closePath();
      ctx.fill();
    }, 8, 2, 4, 0.5);
    tube(ctx, 0, 6, 0, 26, 42, '#8d97a4', { cap: 'butt' });
    tube(ctx, 0, 24, 0, 29, 46, '#c9d1dc', { cap: 'butt' }); // clamp ring
    ctx.restore();
  }

  // Air tank, pump and pressure gauge inside the body, with the pipe to the bag. The pipe lights up while air moves.
  function drawAirSupply(at) {
    const [tx, ty] = at([-300, 250]);
    const [bx, by] = at(rig.L.coilTop);
    const [px, py] = at([60, 250]);
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    const pipe = (colour, width) => {
      ctx.strokeStyle = colour;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(tx + 60, ty);
      ctx.lineTo(px, py);
      ctx.lineTo(px + 60, py);
      ctx.lineTo(bx - 34, by + 12);
      ctx.lineTo(bx, by + 12);
      ctx.stroke();
    };
    pipe('#10141b', 7);
    pipe(rig.flow > 0 ? '#7fd6ff' : rig.flow < 0 ? '#ffb48a' : '#8d97a4', 3.5);
    tube(ctx, tx - 40, ty, tx + 50, ty, 38, '#9aa5b4', { cap: 'round' });
    for (const x of [tx - 26, tx + 36]) tube(ctx, x - 3, ty, x + 3, ty, 41, '#39414d', { cap: 'butt' });
    // gauge, 0 to 12 bar
    const r = 24;
    ctx.restore();
    drawDial(ctx, { x: px, y: py, r, value: rig.bar(), max: 12, step: 4, minor: 4, unit: 'bar', white: true, digits: 0.3, unitY: 0.52 });
  }

  // Forged control arm: tapered, centre channel, lightening holes on long arms.
  function drawControlArm(x1, y1, x2, y2, thickness = 11, color = '#ff7b00') {
    const len = Math.hypot(x2 - x1, y2 - y1);
    const holes = len > 150 && thickness >= 9 ? 2 : len > 110 && thickness >= 9 ? 1 : 0;
    forgedArm(ctx, x1, y1, x2, y2, thickness * 0.66, thickness * 0.44, color, { holes });
  }

  function drawBushing(x, y, r = 7) {
    bushing(ctx, x, y, r);
  }

  function drawBallJoint(x, y) {
    ballJoint(ctx, x, y, 6.5);
  }

  // Wheel seen end-on (front view of one corner): tyre tread face with
  // circumferential grooves and sipes, cutaway alloy barrel, vented rotor & caliper.
  function drawRealisticWheel(cx, cy, camberRad, sidewallSquish = 0, facingLeft = false, scale = 1) {
    const w = 64;
    const h = 152; // the plate is drawn over the flat spot
    const bulge = Math.min(9, Math.max(0, sidewallSquish * 0.14));
    const [radius, width] = rig.L.tyre;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(camberRad);
    ctx.scale((width * scale) / w, (radius * 2 * scale) / h);

    const tyrePath = () => {
      ctx.beginPath();
      ctx.moveTo(-w / 2 + 10, -h / 2);
      ctx.lineTo(w / 2 - 10, -h / 2);
      ctx.quadraticCurveTo(w / 2 + 2, -h / 2, w / 2 + 2, -h / 4);
      ctx.quadraticCurveTo(w / 2 + bulge, h / 3, w / 2 - 4 + bulge * 0.5, h / 2);
      ctx.lineTo(-w / 2 + 4 - bulge * 0.5, h / 2);
      ctx.quadraticCurveTo(-w / 2 - bulge, h / 3, -w / 2 - 2, -h / 4);
      ctx.quadraticCurveTo(-w / 2 - 2, -h / 2, -w / 2 + 10, -h / 2);
      ctx.closePath();
    };

    // rubber body: rounded shoulders darker, crown slightly lit
    tyrePath();
    const rg = ctx.createLinearGradient(-w / 2 - 4, 0, w / 2 + 4, 0);
    rg.addColorStop(0, '#08090b');
    rg.addColorStop(0.14, '#22262d');
    rg.addColorStop(0.35, '#353a43');
    rg.addColorStop(0.6, '#262a31');
    rg.addColorStop(0.88, '#16181c');
    rg.addColorStop(1, '#060708');
    ctx.fillStyle = rg;
    ctx.fill();

    ctx.save();
    tyrePath();
    ctx.clip();
    // vertical shading: top and bottom of the tyre curve away from us
    const vg = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
    vg.addColorStop(0, 'rgba(0,0,0,0.75)');
    vg.addColorStop(0.18, 'rgba(0,0,0,0.1)');
    vg.addColorStop(0.5, 'rgba(255,255,255,0.04)');
    vg.addColorStop(0.82, 'rgba(0,0,0,0.1)');
    vg.addColorStop(1, 'rgba(0,0,0,0.75)');
    ctx.fillStyle = vg;
    ctx.fillRect(-w, -h, w * 2, h * 2);
    // tread sipes, compressed toward top/bottom like a real round tyre
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.lineWidth = 1.4;
    const spin = ((rig.s / (2 * Math.PI * radius)) * 21) % 1;
    for (let k = -10; k <= 10; k++) {
      const a = ((k + spin) / 10.5) * (Math.PI / 2);
      if (Math.abs(a) >= Math.PI / 2) continue;
      const y = Math.sin(a) * (h / 2);
      ctx.beginPath();
      ctx.moveTo(-w / 2 + 6, y);
      ctx.lineTo(-w / 2 + 16, y + 2);
      ctx.moveTo(-w / 2 + 22, y);
      ctx.lineTo(w / 2 - 22, y + 1.5);
      ctx.moveTo(w / 2 - 16, y);
      ctx.lineTo(w / 2 - 6, y + 2);
      ctx.stroke();
    }
    // circumferential grooves
    ctx.fillStyle = 'rgba(0,0,0,0.7)';
    ctx.fillRect(-w / 2 + 17, -h / 2, 4, h);
    ctx.fillRect(w / 2 - 21, -h / 2, 4, h);
    ctx.restore();

    tyrePath();
    ctx.strokeStyle = '#030304';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Alloy rim barrel (cutaway, inner side faces the suspension)
    const rimSide = facingLeft ? 1 : -1;
    const rimX = rimSide > 0 ? -w / 2 + 10 : w / 2 - 24;
    ctx.save();
    const bg = ctx.createLinearGradient(rimX, 0, rimX + 14, 0);
    bg.addColorStop(0, '#6d7887');
    bg.addColorStop(0.3, '#f1f4f8');
    bg.addColorStop(0.6, '#aeb8c5');
    bg.addColorStop(1, '#58616d');
    ctx.fillStyle = bg;
    ctx.strokeStyle = '#0b0d10';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(rimX, -h / 2 + 24, 14, h - 48, 3);
    ctx.fill();
    ctx.stroke();
    // rim flange lip
    const lipX = facingLeft ? -w / 2 + 1 : w / 2 - 7;
    const lg = ctx.createLinearGradient(lipX, 0, lipX + 6, 0);
    lg.addColorStop(0, '#ffffff');
    lg.addColorStop(1, '#8e99a8');
    ctx.fillStyle = lg;
    ctx.fillRect(lipX, -h / 2 + 22, 6, h - 44);
    ctx.restore();

    // Vented brake rotor with cooling vanes
    const rotorX = facingLeft ? w / 2 - 10 : -w / 2 - 8;
    ctx.save();
    const dg = ctx.createLinearGradient(0, -44, 0, 44);
    dg.addColorStop(0, '#5c6572');
    dg.addColorStop(0.25, '#c9d0d9');
    dg.addColorStop(0.5, '#8d96a3');
    dg.addColorStop(0.75, '#b5bdc8');
    dg.addColorStop(1, '#4d5561');
    ctx.fillStyle = dg;
    ctx.strokeStyle = '#0b0d10';
    ctx.lineWidth = 1.5;
    ctx.fillRect(rotorX, -44, 12, 88);
    ctx.strokeRect(rotorX, -44, 12, 88);
    ctx.fillStyle = 'rgba(10,12,16,0.75)';
    ctx.fillRect(rotorX + 4.5, -42, 3, 84);
    ctx.fillStyle = 'rgba(150,160,175,0.9)';
    for (let y = -40; y < 42; y += 7) ctx.fillRect(rotorX + 4.5, y, 3, 2);
    ctx.restore();

    // Brake caliper with bridge bolts
    ctx.save();
    const cg = ctx.createLinearGradient(rotorX - 3, -30, rotorX + 15, -2);
    cg.addColorStop(0, '#ff6b5e');
    cg.addColorStop(0.4, '#d92b25');
    cg.addColorStop(1, '#7a1210');
    ctx.fillStyle = cg;
    ctx.strokeStyle = '#0b0d10';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(rotorX - 3, -30, 18, 28, 4);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    boltHead(ctx, rotorX + 6, -25, 2.2);
    boltHead(ctx, rotorX + 6, -8, 2.2);

    ctx.restore();
  }

  // Hydraulic shaker post: diamond-plate steel pad on a chrome ram.
  function drawShakerPlate(cx, plateTopY) {
    const pw = 118;
    const ph = 18;
    const ramTop = plateTopY + ph;

    // ram housing set into the floor
    ctx.save();
    const hg = ctx.createLinearGradient(cx - 30, 0, cx + 30, 0);
    hg.addColorStop(0, '#1a2a44');
    hg.addColorStop(0.3, '#3f6aa8');
    hg.addColorStop(0.7, '#284a7c');
    hg.addColorStop(1, '#13203a');
    ctx.fillStyle = hg;
    ctx.strokeStyle = '#06080c';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(cx - 30, 484, 60, 40, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,210,63,0.85)';
    for (let i = 0; i < 4; i++) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(cx - 30, 488, 60, 8);
      ctx.clip();
      ctx.beginPath();
      ctx.moveTo(cx - 34 + i * 18, 496);
      ctx.lineTo(cx - 26 + i * 18, 488);
      ctx.lineTo(cx - 18 + i * 18, 488);
      ctx.lineTo(cx - 26 + i * 18, 496);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
    boltHead(ctx, cx - 22, 507, 3);
    boltHead(ctx, cx + 22, 507, 3);

    // chrome ram
    if (ramTop < 484) tube(ctx, cx, ramTop, cx, 486, 22, '#c0c8d2', { chrome: true, cap: 'butt' });

    // diamond-plate pad
    withShadow(ctx, () => {
      ctx.fillStyle = '#8c96a3';
      ctx.beginPath();
      ctx.roundRect(cx - pw / 2, plateTopY, pw, ph, 3);
      ctx.fill();
    }, 10, 0, 6, 0.5);
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(cx - pw / 2, plateTopY, pw, ph, 3);
    ctx.clip();
    const pg = ctx.createLinearGradient(0, plateTopY, 0, plateTopY + ph);
    pg.addColorStop(0, '#dfe5ec');
    pg.addColorStop(0.35, '#a7b1bd');
    pg.addColorStop(1, '#58616d');
    ctx.fillStyle = pg;
    ctx.fillRect(cx - pw / 2, plateTopY, pw, ph);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 1.2;
    for (let x = cx - pw / 2 + 4, i = 0; x < cx + pw / 2; x += 9, i++) {
      const yy = plateTopY + 4 + (i % 2) * 5;
      ctx.beginPath();
      ctx.moveTo(x, yy + 3);
      ctx.lineTo(x + 4, yy);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,210,63,0.9)';
    ctx.fillRect(cx - pw / 2, plateTopY + ph - 4, pw, 4);
    ctx.restore();
    ctx.strokeStyle = '#06080c';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(cx - pw / 2, plateTopY, pw, ph, 3);
    ctx.stroke();

  }

  // Painted body steel with clear-coat reflection.
  function drawBody(buildPath, top, bottom) {
    withShadow(ctx, () => {
      ctx.fillStyle = '#1b3f91';
      ctx.beginPath();
      buildPath(ctx);
      ctx.fill();
    }, 18, 0, 10, 0.5);
    paintedPanel(ctx, buildPath, '#2858c8', top, bottom);
  }

  // Box-section steel subframe with lightening holes and spot welds.
  function drawSubframe(x, y, w, h) {
    withShadow(ctx, () => {
      ctx.fillStyle = '#2a303a';
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 8);
      ctx.fill();
    }, 10, 2, 4, 0.5);
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 8);
    ctx.clip();
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, '#59626f');
    g.addColorStop(0.15, '#3c4450');
    g.addColorStop(0.85, '#262c35');
    g.addColorStop(1, '#14181e');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);
    // flanged lightening holes
    for (let hx = x + 46; hx < x + w - 30; hx += 62) {
      const hy = y + h * 0.58;
      const r = Math.min(20, h * 0.2);
      const rg = ctx.createRadialGradient(hx, hy - 2, r * 0.6, hx, hy, r + 4);
      rg.addColorStop(0, '#07090c');
      rg.addColorStop(0.8, '#07090c');
      rg.addColorStop(0.86, '#7d8795');
      rg.addColorStop(1, 'rgba(60,68,80,0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(hx, hy, r + 4, 0, Math.PI * 2);
      ctx.fill();
    }
    // spot welds along the flanges
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    for (let sx = x + 10; sx < x + w - 6; sx += 14) {
      ctx.beginPath(); ctx.arc(sx, y + 6, 1.6, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(sx, y + h - 6, 1.6, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    ctx.strokeStyle = '#090b0f';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 8);
    ctx.stroke();
  }

  // Cast-aluminium steering knuckle.
  function drawKnuckle(pts) {
    const ys = pts.map((p) => p[1]);
    const xs = pts.map((p) => p[0]);
    const g = ctx.createLinearGradient(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys));
    g.addColorStop(0, '#e5e9ee');
    g.addColorStop(0.45, '#a3adb9');
    g.addColorStop(1, '#4f5865');
    withShadow(ctx, () => {
      ctx.fillStyle = g;
      ctx.beginPath();
      pts.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
      ctx.closePath();
      ctx.fill();
    }, 6, 2, 3, 0.45);
    ctx.strokeStyle = '#0b0d10';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // casting texture
    ctx.save();
    ctx.clip();
    ctx.fillStyle = 'rgba(0,0,0,0.08)';
    for (let i = 0; i < 40; i++) {
      const px = Math.min(...xs) + ((i * 37) % (Math.max(...xs) - Math.min(...xs) + 1));
      const py = Math.min(...ys) + ((i * 53) % (Math.max(...ys) - Math.min(...ys) + 1));
      ctx.fillRect(px, py, 1.5, 1.5);
    }
    ctx.restore();
  }

  let lastTime = performance.now();
  let rafId = 0;

  function step(now) {
    const real = Math.min(0.032, (now - lastTime) / 1000);
    lastTime = now;
    if (real > 0) advance(real, now);
    render();
    rafId = requestAnimationFrame(step);
  }

  function advance(real, now) {
    const { L } = rig;
    const isManual = state.road === 'manual';
    // slow motion is for the bumps: the empty road between them would take 20 seconds
    state.calm = !isManual && rig.quiet(state.road) ? state.calm + real : 0;
    const slow = state.slow && state.calm < 0.25;
    const dt = real * (slow ? 0.12 : 1);
    if (isManual) workJack(dt);
    const manual = isManual ? state.manualBump : null;
    rig.step(dt, { road: state.road, speed: manual === null ? state.speed : 0, manual });

    const rest = rig.weight();
    suspensionSound.update(dt, {
      layout: state.type, rolling: manual === null, rough: state.road === 'cobble', speed: state.speed, damper: rig.settings.damper,
      air: rig.flow,
      wheels: rig.wheels.map((w) => ({
        pan: rig.dual ? w.side * 0.35 : 0.15, load: w.load / rest, jolt: w.jolt / rest,
        travel: w.travel, travelV: w.travelV, bottom: w.bottom, top: w.top,
      })),
    });

    const w = rig.wheels[0];
    state.history.push({ c: rig.body.y, w: w.y });
    if (state.history.length > 220) state.history.shift();

    // hold the biggest shove long enough to read it
    const calm = Math.exp(-real / 0.35);
    state.peakLoad = Math.abs(rig.load - 1) > Math.abs(state.peakLoad - 1) ? rig.load : 1 + (state.peakLoad - 1) * calm;

    const worst = rig.wheels.some((o) => o.bottom) ? 'BOTTOM OUT!'
      : rig.wheels.some((o) => o.air) ? 'TYRE IN THE AIR'
        : rig.wheels.some((o) => o.travel > L.rubber) ? 'HIGH LOAD' : 'NOMINAL';
    const rank = ['NOMINAL', 'HIGH LOAD', 'TYRE IN THE AIR', 'BOTTOM OUT!'];
    if (rank.indexOf(worst) >= rank.indexOf(state.note) || now > state.noteUntil) {
      state.note = worst;
      state.noteUntil = now + 700;
    }

    const camber = rig.camber();
    els.camber.textContent = `${camber >= 0 ? '+' : ''}${camber.toFixed(1)}°`;
    els.travel.textContent = `${Math.round(w.travel)} mm`;
    els.gforce.textContent = `${state.peakLoad.toFixed(2)} G`;
    els.status.textContent = state.note;
    els.status.classList.toggle('is-warning', state.note === 'BOTTOM OUT!');
  }

  const LABEL = '500 14px "Space Grotesk", system-ui, sans-serif';
  const GROUND = 440; // screen height of flat road

  function render() {
    const W = canvas.logicalWidth;
    const H = canvas.logicalHeight;
    ctx.clearRect(0, 0, W, H);
    const lit = model.draw(ctx, { x: 0, y: 0, w: W, h: H }, { x: rig.dual ? 20 : 0, y: 0, w: rig.dual ? 750 : 780, h: H }, {
      type: state.type, rig, bar: rig.bag ? rig.bar() : 0, time: performance.now() / 1000,
    }, look.turn);
    if (!lit) { // the flat picture, for devices without 3D
      labBackdrop(ctx, W, H, 484);
      if (rig.dual) renderAxle();
      else renderCorner();
    } else if (!look.turned) dragHint(ctx, W - 90, 22);
    drawTravelScale(W - 46);
    if (state.road !== 'manual') drawRoadView(rig.dual ? 296 : 18, rig.dual ? 248 : 400);
    if (els.more.open) drawGraph();
  }

  // One front corner cut open, drawn to scale: every joint is where the geometry solver puts it.
  function renderCorner() {
    const { L } = rig;
    const S = 0.4; // pixels per mm
    const w = rig.wheels[0];
    const g = solveCorner(state.type, Math.max(-L.droop - 20, Math.min(L.bump + 12, w.travel)), rig.settings.armRatio);
    const squash = Math.max(0, w.load / L.kt);
    const hubY = GROUND - (L.tyre[0] - rig.weight() / L.kt) * S;
    const at = ([x, y]) => [248 + x * S, hubY - (y + rig.body.y) * S];
    const lean = (g.camber * Math.PI) / 180;
    const [wx, wy] = at(g.centre);
    const arm = (a, b, thick, colour) => drawControlArm(...at(a), ...at(b), thick, colour);
    const bush = (p, r) => drawBushing(...at(p), r);
    const race = state.type === 'pushrod';

    // bodywork
    const outline = race
      ? [[-720, 440], [60, 440], [245, 330], [262, 150], [225, -70], [150, -150], [-720, -150]]
      : [[-720, 385], [330, 420], [500, 520], [790, 545], [900, 505], [950, 420], [955, 335], [926, 335], [918, 415], [880, 462], [600, 462], [455, 380], [430, -60], [380, -165], [-720, -165]];
    const top = at([0, race ? 440 : 505])[1];
    const bottom = at([0, -165])[1];
    drawBody((c) => {
      outline.forEach((p, i) => (i ? c.lineTo(...at(p)) : c.moveTo(...at(p))));
      c.closePath();
    }, top, bottom);
    const [sx, sy] = at(race ? [-300, 190] : [-60, 170]);
    drawSubframe(sx, sy, (race ? 500 : 430) * S, (race ? 300 : 310) * S);
    if (rig.bag) drawAirSupply(at);

    if (state.type === 'macpherson') { // the tower the leg bolts to
      const [tx, ty] = at(L.top);
      withShadow(ctx, () => {
        const tg = ctx.createLinearGradient(0, ty - 10, 0, ty + 10);
        tg.addColorStop(0, '#6c7684');
        tg.addColorStop(1, '#242a33');
        ctx.fillStyle = tg;
        ctx.beginPath();
        ctx.roundRect(tx - 30, ty - 10, 60, 18, 4);
        ctx.fill();
      }, 8, 0, 4, 0.5);
      boltHead(ctx, tx - 21, ty - 1, 3);
      boltHead(ctx, tx + 21, ty - 1, 3);
    } else if (!race) {
      // spring perch on the body
      const [tx, ty] = at(g.coil[0]);
      tube(ctx, tx - 20, ty - 4, tx + 20, ty - 4, 10, '#4b5462', { cap: 'round' });
    }

    // wheel carrier: one solid piece, so it leans with the wheel
    const upper = g.upperOut || g.coil[1];
    const [ux, uy] = at(upper);
    const [lx, ly] = at(g.lowerOut);
    const hub = [wx - 48 * Math.cos(lean), wy - 48 * Math.sin(lean)];
    drawRealisticWheel(wx, wy, lean, squash, false, S);
    drawKnuckle([[ux - 8, uy - 6], [ux + 9, uy - 4], [hub[0] + 16, hub[1]], [lx + 10, ly + 4], [lx - 10, ly + 6], [hub[0] - 10, hub[1]]]);
    boltHead(ctx, hub[0], hub[1], 7, '#b9c2cd');

    if (state.type === 'wishbone' || state.type === 'air') {
      arm(g.lowerIn, g.lowerOut, 12, '#e06a10');
      if (rig.bag) drawAirSpring(at(g.coil[0]), at(g.coil[1]));
      else drawCoilover(...at(g.coil[0]), ...at(g.coil[1]), 7, 12, '#2ec4b6');
      arm(g.upperIn, g.upperOut, 9, '#c9a227');
      bush(g.lowerIn, 7);
      bush(g.upperIn, 6);
    } else if (state.type === 'macpherson') {
      arm(g.lowerIn, g.lowerOut, 12, '#e06a10');
      drawCoilover(...at(g.coil[0]), ...at(g.coil[1]), 8, 13, '#2ec4b6');
      bush(g.lowerIn, 7);
    } else if (state.type === 'multilink') {
      // rods nearer the front of the car are drawn a little to the left and lower, so all five can be seen
      const deep = ([x, y, z]) => [x - z * 0.12, y - z * 0.16];
      const colours = ['#ff7b00', '#ff9f1c', '#ffd23f', '#ffe66d', '#8fd14f'];
      for (const i of [3, 4, 0]) arm(deep(g.links[i][0]), deep(g.links[i][1]), i ? 7 : 10, colours[i]);
      drawCoilover(...at(g.coil[0]), ...at(g.coil[1]), 7, 11, '#2ec4b6');
      for (const i of [2, 1]) arm(deep(g.links[i][0]), deep(g.links[i][1]), 7, colours[i]);
      g.links.forEach(([a, b]) => { bush(deep(a), 5); drawBushing(...at(deep(b)), 4); });
    } else {
      arm(g.lowerIn, g.lowerOut, 9, '#3a404a');
      arm(g.upperIn, g.upperOut, 8, '#3a404a');
      arm(g.rodOut, g.rodIn, 7, '#a8b2be');
      drawCoilover(...at(g.coil[0]), ...at(g.coil[1]), 6, 10, '#2ec4b6');
      // machined aluminium rocker, turning on its own bearing
      withShadow(ctx, () => {
        ctx.fillStyle = '#c3cbd5';
        ctx.beginPath();
        [g.rocker, g.rodIn, g.coil[1]].forEach((p, i) => (i ? ctx.lineTo(...at(p)) : ctx.moveTo(...at(p))));
        ctx.closePath();
        ctx.fill();
        ctx.lineJoin = 'round';
        ctx.lineWidth = 11;
        ctx.strokeStyle = '#c3cbd5';
        ctx.stroke();
      }, 6, 2, 3, 0.45);
      bush(g.rocker, 6);
      bush(g.rodIn, 4);
      bush(g.coil[1], 4);
      bush(g.coil[0], 5);
      bush(g.lowerIn, 5);
      bush(g.upperIn, 5);
    }
    if (state.type !== 'multilink') {
      if (g.upperOut) drawBallJoint(ux, uy);
      drawBallJoint(lx, ly);
    }
    drawShakerPlate(wx, GROUND - w.road * S);
  }

  // A whole rear axle seen from behind, to scale.
  function renderAxle() {
    const { L, body } = rig;
    const S = 0.32;
    const [l, r] = rig.wheels;
    const solid = state.type === 'solid_axle';
    const hubY = GROUND - (L.tyre[0] - rig.weight() / L.kt) * S;
    const shift = rig.sideShift();
    const onBody = (x, y) => [420 + (x - y * body.roll) * S, hubY - (y + body.y + x * body.roll) * S];
    const onAxle = (x, y = 0) => [420 + (x + shift) * S, hubY - (y + rig.axleAt(x, 'y')) * S];
    const half = L.track / 2;
    const tilt = rig.tilt();
    const lean0 = (L.camber0 * Math.PI) / 180;

    ctx.save();
    ctx.translate(...onBody(0, 0));
    ctx.rotate(-body.roll);
    const y = (mm) => -mm * S;
    drawBody((c) => {
      c.moveTo(-860 * S, y(640));
      c.quadraticCurveTo(0, y(690), 860 * S, y(640));
      c.quadraticCurveTo(965 * S, y(560), 985 * S, y(350));
      for (const side of [1, -1]) { // each wheel has its own well, open at the bottom
        const well = [[985, 350], [955, 350], [945, 450], [905, 515], [625, 515], [590, 460], [575, 365]];
        for (const [wx, wy] of side > 0 ? well : well.reverse()) c.lineTo(side * wx * S, y(wy));
      }
      c.quadraticCurveTo(-965 * S, y(560), -860 * S, y(640));
      c.closePath();
    }, y(690), y(350));
    for (const x of [-890, 760]) {
      ctx.fillStyle = '#b3121b';
      ctx.fillRect(x * S, y(590), 130 * S, 11);
      ctx.fillStyle = 'rgba(255,120,120,0.7)';
      ctx.fillRect(x * S + 2, y(587), 130 * S - 4, 3);
    }
    drawSubframe(-575 * S, y(365), 1150 * S, 80 * S);
    ctx.restore();

    drawRealisticWheel(...onAxle(-half), tilt - lean0, l.load / L.kt, true, S);
    drawRealisticWheel(...onAxle(half), tilt + lean0, r.load / L.kt, false, S);

    if (solid) {
      tube(ctx, ...onAxle(-half + 110), ...onAxle(half - 110), 18, '#4a4f58');
      for (const x of [-L.seat, L.seat]) drawCoilover(...onBody(x, 330), ...onAxle(x, 25), 6, 11, '#2ec4b6');
      drawDiff(...onAxle(0));
      const rod = [onBody(-L.panhard / 2, 75), onAxle(L.panhard / 2, 75)];
      drawControlArm(...rod[0], ...rod[1], 6, '#8f9aa8');
      tube(ctx, ...onBody(-L.panhard / 2, 300), ...rod[0], 9, '#39414d');
      tube(ctx, ...onAxle(L.panhard / 2, 5), ...rod[1], 9, '#39414d');
      rod.forEach((p) => drawBushing(...p, 5));
    } else {
      // each arm swings from the body ahead of the wheel; the bar joining them sits part-way along, so it moves less
      const bar = (o) => o.travel * L.tilt - 35;
      const ends = [onBody(-470, bar(l)), onBody(470, bar(r))];
      drawControlArm(...onAxle(-half + 115), ...ends[0], 15, '#e06a10');
      drawControlArm(...onAxle(half - 115), ...ends[1], 15, '#e06a10');
      drawTwistBeam(ends[0], ends[1], Math.max(-1, Math.min(1, (l.y - r.y) / 90)));
      for (const x of [-L.seat, L.seat]) drawCoilover(...onBody(x, 330), ...onAxle(x, 5), 6, 11, '#2ec4b6');
    }

    drawShakerPlate(420 - half * S, GROUND - l.road * S);
    drawShakerPlate(420 + half * S, GROUND - r.road * S);
  }

  // Cast-iron differential housing in the middle of the axle.
  function drawDiff(x, y) {
    withShadow(ctx, () => {
      const dg = ctx.createRadialGradient(x - 9, y - 10, 3, x, y, 30);
      dg.addColorStop(0, '#8a919c');
      dg.addColorStop(0.5, '#4b515b');
      dg.addColorStop(1, '#1d2026');
      ctx.fillStyle = dg;
      ctx.beginPath();
      ctx.arc(x, y, 30, 0, Math.PI * 2);
      ctx.fill();
    }, 10, 2, 5, 0.5);
    ctx.strokeStyle = 'rgba(255,255,255,0.15)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x, y, 15, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 5) boltHead(ctx, x + Math.cos(a) * 24, y + Math.sin(a) * 24, 2.4);
  }

  // Open steel channel. The painted lines wind round it as it twists, and it glows warmer the harder it works.
  function drawTwistBeam([x1, y1], [x2, y2], twist) {
    const work = Math.abs(twist);
    tube(ctx, x1, y1, x2, y2, 24, work > 0.75 ? '#a8702e' : work > 0.4 ? '#8a7440' : '#5b6574', { cap: 'butt' });
    ctx.save();
    ctx.strokeStyle = 'rgba(255,230,140,0.75)';
    ctx.lineWidth = 2;
    for (let i = 1; i < 12; i++) {
      const k = i / 12;
      const x = x1 + (x2 - x1) * k;
      const y = y1 + (y2 - y1) * k;
      const slant = (k - 0.5) * twist * 44;
      ctx.beginPath();
      ctx.moveTo(x - slant, y - 10);
      ctx.lineTo(x + slant, y + 10);
      ctx.stroke();
    }
    ctx.restore();
  }

  // How much of the wheel's room to move is used, with the rubber stops marked.
  function drawTravelScale(x) {
    const { L } = rig;
    const [top, bottom] = [150, 410];
    const y = (t) => bottom - ((t + L.droop) / (L.bump + L.droop)) * (bottom - top);
    ctx.fillStyle = 'rgba(230,80,60,0.55)';
    ctx.fillRect(x - 4, top, 8, y(L.rubber) - top);
    ctx.strokeStyle = 'rgba(216, 222, 233, 0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.lineTo(x, bottom);
    for (const t of [top, y(0), bottom]) {
      ctx.moveTo(x - 7, t);
      ctx.lineTo(x + 7, t);
    }
    ctx.stroke();
    ctx.fillStyle = '#c7cfda';
    ctx.font = LABEL;
    ctx.textAlign = 'center';
    ctx.fillText('Squashed', x, top - 14);
    ctx.fillText('Stretched', x, bottom + 24);
    ctx.textAlign = 'left';
    rig.wheels.forEach((w, i) => {
      const py = y(Math.max(-L.droop, Math.min(L.bump, w.travel)));
      const d = i ? -1 : 1;
      ctx.fillStyle = i ? '#4aa3ff' : '#ffd23f';
      ctx.beginPath();
      ctx.moveTo(x + d * 3, py);
      ctx.lineTo(x + d * 15, py - 6);
      ctx.lineTo(x + d * 15, py + 6);
      ctx.fill();
    });
  }

  // The same wheel from the side, so you can see the bump coming.
  function drawRoadView(x, w) {
    const y = 396;
    const h = 108;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 14);
    ctx.fillStyle = '#10141b';
    ctx.fill();
    ctx.clip();
    ctx.fillStyle = '#c7cfda';
    ctx.font = LABEL;
    ctx.textAlign = 'right';
    ctx.fillText(rig.dual ? 'Left wheel, side view' : 'Side view', x + w - 14, y + 22);
    ctx.textAlign = 'left';
    const k = 0.1; // pixels per mm, both ways
    const { L } = rig;
    const cx = x + w * 0.36;
    const flat = y + h - 16;
    const height = (px) => flat - rawRoad(state.road, rig.s + (px - cx) / k) * L.road * k;
    ctx.beginPath();
    ctx.moveTo(x, y + h);
    for (let px = x; px <= x + w; px += 1) ctx.lineTo(px, height(px));
    ctx.lineTo(x + w, y + h);
    ctx.closePath();
    ctx.fillStyle = '#6b7482';
    ctx.fill();
    ctx.beginPath();
    for (let px = x; px <= x + w; px += 1) ctx.lineTo(px, height(px));
    ctx.strokeStyle = '#ffd23f';
    ctx.lineWidth = 2;
    ctx.stroke();
    const wheel = rig.wheels[0];
    sideWheel(ctx, cx, flat - (L.tyre[0] - rig.weight() / L.kt + wheel.y) * k, L.tyre[0] * k, rig.s / L.tyre[0]);
    ctx.restore();
  }

  // Wheel and body height over the last few seconds.
  function drawGraph() {
    const W = graph.logicalWidth;
    const H = graph.logicalHeight;
    graphCtx.clearRect(0, 0, W, H);
    const k = 0.4 / Math.max(rig.L.road, 0.4); // the F1 car moves much less, so its lines are drawn bigger
    const mid = H * 0.62;
    graphCtx.strokeStyle = 'rgba(255,240,224,.16)';
    graphCtx.lineWidth = 1;
    graphCtx.beginPath();
    graphCtx.moveTo(0, mid);
    graphCtx.lineTo(W, mid);
    graphCtx.stroke();
    for (const [key, colour] of [['w', '#ffd23f'], ['c', '#6db6ff']]) {
      graphCtx.strokeStyle = colour;
      graphCtx.lineWidth = 2.5;
      graphCtx.lineJoin = 'round';
      graphCtx.beginPath();
      state.history.forEach((p, i) => graphCtx.lineTo((i / 219) * W, Math.max(3, Math.min(H - 3, mid - p[key] * k))));
      graphCtx.stroke();
    }
    els.ratio.textContent = `${rig.motionRatio.toFixed(2)} mm per mm`;
    els.rate.textContent = `${Math.round(rig.wheelRate)} N/mm`;
    if (rig.bag) els.bar.textContent = `${rig.bar().toFixed(1)} bar`;
    els.bounce.textContent = `${rig.frequency.toFixed(1)} per second`;
  }

  rafId = requestAnimationFrame(step);

  return () => {
    cancelAnimationFrame(rafId);
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', releaseKeys);
    suspensionSound.stop();
  };
}
