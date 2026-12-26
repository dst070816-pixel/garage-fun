import { audio } from '../audio.js?v=12';
import {
  crispContext, labBackdrop, sideCarBody, sideWheel, helixSpring, groundShadow, boltHead, glowStroke,
} from '../render-kit.js?v=2';

import { drawLcd } from '../gauges.js?v=1';
import { addTurning, lab3d, dragHint } from '../turning.js?v=2';
import {
  CARS, G, aeroForces, rideTarget, settle, balance,
} from '../aero-physics.js?v=1';

const PX_PER_M = 78; // the drawn cars have about a 2.7 m wheelbase over 210 px
const SLOW_MO = 25; // air, belt and wheels all run this much slower than real life, so you can follow them
const SPRING_ZOOM = 3; // spring movement is drawn this much bigger than real

// Height of each car's top edge above the floor in px, nose to tail (x from the middle of the car).
const TOP_EDGE = {
  hatch: [[-162, 30], [-140, 59], [-75, 72], [-50, 122], [-20, 126], [85, 124], [110, 104], [160, 64]],
  gt3: [[-162, 30], [-138, 59], [-70, 72], [-30, 100], [4, 108], [84, 84], [160, 66]],
  lmp: [[-162, 30], [-138, 58], [-60, 72], [-14, 90], [22, 94], [70, 76], [160, 66]],
  formula: [[-176, 28], [-150, 42], [-60, 54], [-10, 74], [22, 88], [60, 68], [160, 46]],
};

export function mountWindTunnel(container) {
  container.innerHTML = `
    <div class="game-shell">
      <div>
        <div class="canvas-frame">
          <canvas id="aero-canvas" width="840" height="480" role="img" aria-label="A car in a wind tunnel, standing on scales that show how hard the air pushes down."></canvas>
        </div>
        <div class="telemetry-strip">
          <div class="stat-box">
            <div class="stat-label">Front Load</div>
            <div class="stat-value" id="ae-front">0 kg</div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Rear Load</div>
            <div class="stat-value" id="ae-rear">0 kg</div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Aero Balance</div>
            <div class="stat-value" id="ae-bal">50% F / 50% R</div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Drag / Cd</div>
            <div class="stat-value" id="ae-drag">0 N</div>
          </div>
        </div>
      </div>

      <aside class="retro-panel">
        <h2 class="panel-title">Aero Load-Scale Rig</h2>

        <div class="control-group">
          <label class="control-label" for="ae-profile">Vehicle Class</label>
          <select id="ae-profile" class="retro-select">
            <option value="hatch">Street Hot Hatch</option>
            <option value="gt3" selected>GT3 Track Coupe</option>
            <option value="lmp">Le Mans Prototype (LMP)</option>
            <option value="formula">Formula Open-Wheel</option>
          </select>
        </div>

        <div class="control-group">
          <div class="control-label">
            <span>Wind Tunnel Speed</span>
            <span class="control-val" id="val-wind">180 km/h</span>
          </div>
          <input id="sl-wind" type="range" min="0" max="320" value="180" />
        </div>

        <div class="control-group">
          <div class="control-label">
            <span>Front Splitter / Wing</span>
            <span class="control-val" id="val-fwing">50 %</span>
          </div>
          <input id="sl-fwing" type="range" min="0" max="100" value="50" />
        </div>

        <div class="control-group">
          <div class="control-label">
            <span>Rear Wing Angle</span>
            <span class="control-val" id="val-rwing">14°</span>
          </div>
          <input id="sl-rwing" type="range" min="0" max="32" value="14" />
        </div>

        <div class="control-group">
          <div class="control-label">
            <span>Spring Stiffness</span>
            <span class="control-val" id="val-aspring">160 N/mm</span>
          </div>
          <input id="sl-aspring" type="range" min="60" max="300" step="5" value="160" />
        </div>

        <div class="info-note">
          Watch the <strong>Front &amp; Rear Load Scales</strong> under the tyres! Balance the Front Splitter vs. Rear Wing to keep Aero Balance near <strong>45–50% Front</strong> on the race cars. Blue air is fast, orange air is slow.
        </div>
      </aside>
    </div>
  `;

  const canvas = container.querySelector('#aero-canvas');
  const ctx = crispContext(canvas);
  const model = lab3d(() => import('../tunnel3d.js?v=3'));
  const look = {};
  const frame = { x: 0, y: 0, w: 840, h: 400 };
  addTurning(canvas, frame, look, { ready: () => model.ready, yaw: [-70, 100], pitch: [-7, 50] });

  const els = {
    profile: container.querySelector('#ae-profile'),
    slWind: container.querySelector('#sl-wind'),
    slFWing: container.querySelector('#sl-fwing'),
    slRWing: container.querySelector('#sl-rwing'),
    slSpring: container.querySelector('#sl-aspring'),
    valWind: container.querySelector('#val-wind'),
    valFWing: container.querySelector('#val-fwing'),
    valRWing: container.querySelector('#val-rwing'),
    valSpring: container.querySelector('#val-aspring'),
    front: container.querySelector('#ae-front'),
    rear: container.querySelector('#ae-rear'),
    bal: container.querySelector('#ae-bal'),
    drag: container.querySelector('#ae-drag'),
  };

  const state = {
    profile: 'gt3',
    windKmh: 180,
    frontAero: 50,
    rearWingDeg: 14,
    springK: 160,
    wind: 180, // the fan takes a moment to catch up with the slider
    flow: 0, // how far the air has travelled, in px
    ride: [],
  };
  // Start with the car already settled on its springs.
  const windSet = () => ({ kmh: state.wind, lip: state.frontAero / 100, wingDeg: state.rearWingDeg });
  const resettle = () => { state.ride = settle(CARS[state.profile], windSet(), state.springK).ride; };
  resettle();

  els.profile.addEventListener('change', () => {
    state.profile = els.profile.value;
    // Every kind of car has its own range of springs.
    const [min, max, usual] = CARS[state.profile].spring;
    els.slSpring.min = min;
    els.slSpring.max = max;
    els.slSpring.value = usual;
    state.springK = usual;
    els.valSpring.textContent = `${usual} N/mm`;
    resettle();
    audio.playClick();
  });
  const bindR = (el, lbl, fmt, key) => {
    el.addEventListener('input', () => {
      state[key] = Number(el.value);
      lbl.textContent = fmt(state[key]);
    });
  };
  bindR(els.slWind, els.valWind, (v) => `${v} km/h`, 'windKmh');
  bindR(els.slFWing, els.valFWing, (v) => `${v} %`, 'frontAero');
  bindR(els.slRWing, els.valRWing, (v) => `${v}°`, 'rearWingDeg');
  bindR(els.slSpring, els.valSpring, (v) => `${v} N/mm`, 'springK');

  let lastTime = performance.now();
  let rafId = 0;

  function step(now) {
    const dt = Math.min(0.032, (now - lastTime) / 1000);
    lastTime = now;

    const car = CARS[state.profile];
    state.wind += (state.windKmh - state.wind) * Math.min(1, dt * 2.5);
    if (Math.abs(state.windKmh - state.wind) < 0.3) state.wind = state.windKmh;

    // Air pushes the car down on its springs, and the new ride height changes how hard the air pushes.
    const air = aeroForces(car, windSet(), state.ride);
    const want = rideTarget(car, air, state.springK);
    state.ride = state.ride.map((r, i) => r + (want[i] - r) * Math.min(1, dt * 8));
    air.touching = state.ride.some((r) => r < car.stop + 1);

    state.flow += (state.wind / 3.6) * (PX_PER_M / SLOW_MO) * dt;
    audio.updateWind(state.wind, air.cd);

    const share = balance(air);
    const lifting = air.front < -5 ? 'Nose lifting' : air.rear < -5 ? 'Tail lifting' : null;
    els.front.textContent = `${Math.round(air.front / G)} kg`;
    els.rear.textContent = `${Math.round(air.rear / G)} kg`;
    els.bal.textContent = state.wind < 10 || (share === null && !lifting) ? 'No wind push'
      : lifting || `${Math.round(share)}% F / ${100 - Math.round(share)}% R`;
    els.bal.classList.toggle('is-warning', state.wind >= 10 && !!lifting);
    els.drag.textContent = `${Math.round(air.drag)} N (${air.cd.toFixed(2)})`;

    render3d(car, air, now) || render(car, air);
    rafId = requestAnimationFrame(step);
  }

  const outlined = (text, x, y) => { // dark outline so the words stay readable over the picture
    ctx.strokeStyle = 'rgba(10,13,18,0.9)';
    ctx.lineWidth = 4;
    ctx.lineJoin = 'round';
    ctx.strokeText(text, x, y);
    ctx.fillText(text, x, y);
  };
  const warnings = (air) => {
    if (state.wind <= 15) return;
    const tips = [];
    if (air.wing.stalled > 0.15) tips.push('WING TOO STEEP: the air has let go (stall)');
    if (air.choked) tips.push('CAR TOO LOW: the air is stuck underneath');
    ctx.textAlign = 'center';
    ctx.font = 'bold 14px "Space Grotesk", sans-serif';
    ctx.fillStyle = '#ffd23f';
    tips.forEach((t, i) => outlined(t, 420, 30 + i * 20));
  };

  // The lit 3D picture. Returns false while it is loading, or if this device cannot do 3D.
  function render3d(car, air, now) {
    const [W, H] = [canvas.logicalWidth, canvas.logicalHeight];
    const at = model.draw(ctx, { x: 0, y: 0, w: W, h: H }, { x: 30, y: 14, w: 780, h: 372 }, {
      kind: state.profile, spec: car, air, set: windSet(),
      ride: state.ride, flow: (state.flow / PX_PER_M) * 1000, wind: state.wind, time: now / 1000,
    }, look.turn);
    if (!at) return false;
    ctx.save();
    const [fKg, rKg] = [air.front / G, air.rear / G];
    if (state.wind > 15) {
      ctx.font = '700 14px "Space Grotesk", sans-serif';
      ctx.textAlign = 'left';
      for (const [p, kg] of [[at.front, fKg], [at.rear, rKg]]) {
        ctx.fillStyle = kg >= 0 ? '#7dffae' : '#ff8b8b';
        outlined(`${Math.abs(Math.round(kg))} kg ${kg >= 0 ? 'down' : 'UP'}`, p.x + 14, p.y - 14);
      }
      ctx.fillStyle = '#ffb469';
      ctx.textAlign = 'center';
      const dx = Math.max(70, Math.min(W - 70, at.drag.x + 34));
      outlined(`Drag ${Math.round(air.drag)} N`, dx, at.drag.y + 30);
      ctx.font = '600 12px "Space Grotesk", sans-serif';
      outlined(`needs ${Math.round(air.power / 745.7)} HP`, dx, at.drag.y + 46);
    }
    // read-outs of the two scales, each under its own wheels
    const shade = ctx.createLinearGradient(0, H - 100, 0, H);
    shade.addColorStop(0, 'rgba(8,11,16,0)');
    shade.addColorStop(1, 'rgba(8,11,16,0.85)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, H - 100, W, 100);
    const boxes = [[at.frontPad, fKg, car.mass * car.front, 'FRONT TYRES'], [at.rearPad, rKg, car.mass * (1 - car.front), 'REAR TYRES']]
      .map(([p, ...rest]) => [Math.max(90, Math.min(W - 90, p.x)), ...rest]);
    if (Math.abs(boxes[0][0] - boxes[1][0]) < 180) { const m = Math.max(180, Math.min(W - 180, (boxes[0][0] + boxes[1][0]) / 2)); const s = boxes[0][0] <= boxes[1][0] ? 1 : -1; boxes[0][0] = m - 90 * s; boxes[1][0] = m + 90 * s; }
    for (const [x, kg, weight, name] of boxes) {
      drawLcd(ctx, x - 75, H - 84, 150, 28, `${name} FEEL`, `${Math.max(0, Math.round(weight + kg))} kg`);
      ctx.font = '600 11px "Space Grotesk", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#dfe5ec';
      outlined(`car ${Math.round(weight)} ${kg < 0 ? '-' : '+'} air ${Math.abs(Math.round(kg))}`, x, H - 42);
    }
    ctx.textAlign = 'center';
    ctx.font = '600 11.5px "Space Grotesk", sans-serif';
    ctx.fillStyle = air.touching ? '#ff8b7b' : '#dfe5ec';
    outlined(`Gap under the car: front ${Math.round(state.ride[0])} mm, rear ${Math.round(state.ride[1])} mm${air.touching ? '. SQUASHED FLAT!' : ''}`, W / 2, H - 24);
    ctx.fillStyle = '#aeb8c4';
    outlined(`Air, belt and wheels in ${SLOW_MO}x slow motion.`, W / 2, H - 9);
    warnings(air);
    ctx.restore();
    if (!look.turned) dragHint(ctx, W - 80, 22);
    return true;
  }

  // The flat picture, for devices without 3D from here on.
  // Smoke lines. The air has to climb over the car, so the lines squeeze together above it. The same air
  // through a smaller gap must go faster (that is what "u" works out), and fast air pushes less.
  function drawSmoke(W, floorY, car, air, lift) {
    const mid = 420;
    const edge = TOP_EDGE[state.profile];
    const tail = edge[edge.length - 1][0];
    const wingX = car.wing.x * 210 - 105;
    const DX = 7;
    const N = Math.ceil(W / DX) + 1;
    const raw = (x) => {
      if (x < edge[0][0]) return 0;
      // behind the car the air slowly closes the hole it left
      if (x > tail) return (edge[edge.length - 1][1] - lift) * Math.exp(-(x - tail) / (60 + 110 * car.wake));
      let i = 1;
      while (edge[i][0] < x) i++;
      const [x0, y0] = edge[i - 1];
      const [x1, y1] = edge[i];
      return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0) - lift;
    };
    const top = [];
    for (let i = 0; i < N; i++) {
      const x = i * DX - mid;
      let sum = 0;
      let weight = 0;
      for (let k = -8; k <= 8; k++) { // the air starts to move aside before it reaches the car
        const w = Math.exp(-(k * k) / 14);
        sum += w * raw(x + k * DX);
        weight += w;
      }
      const past = Math.max(0, x - wingX + 20);
      // the wing throws air upwards, and that is what pushes the wing down
      const upwash = 26 * car.wing.area * air.wing.cl * (1 - Math.exp(-Math.pow(past / 55, 2))) * Math.exp(-past / 260);
      top.push(sum / weight + upwash);
    }
    const colour = (u, a) => {
      const t = Math.max(-1, Math.min(1, u > 1 ? (u - 1) / 0.45 : (u - 1) / 0.5));
      return t >= 0
        ? `rgba(${Math.round(235 - 165 * t)},${Math.round(243 - 63 * t)},255,${a})`
        : `rgba(255,${Math.round(243 + 95 * t)},${Math.round(255 + 185 * t)},${a})`;
    };
    const trace = (heightAt, speedAt, strength) => {
      let travelled = 0;
      let px = 0;
      let py = floorY - heightAt(0);
      for (let i = 1; i < N; i++) {
        const u = speedAt(i);
        travelled += DX / u;
        const puff = 0.5 + 0.5 * Math.cos(((travelled - state.flow) / 46) * Math.PI * 2);
        const x = i * DX;
        const y = floorY - heightAt(i);
        ctx.strokeStyle = colour(u, (0.1 + 0.75 * puff) * strength);
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(x, y);
        ctx.stroke();
        px = x;
        py = y;
      }
    };

    const windy = Math.min(1, state.wind / 120);
    const strength = 0.2 + 0.8 * windy;
    const churn = (car.wake + 1.2 * air.wing.stalled) * windy;
    ctx.save();
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    for (let row = 0; row < 12; row++) {
      const h0 = 5 + row * 20;
      const fade = Math.pow(1 - h0 / 520, 1.3);
      const slope = (-1.3 / 520) * Math.pow(1 - h0 / 520, 0.3);
      const near = Math.exp(-h0 / 60);
      trace((i) => {
        const back = i * DX - mid - (air.wing.stalled > 0.3 ? wingX : tail);
        const swirl = back > 0
          ? Math.sin((i * DX - state.flow) * 0.06 + row * 1.7) * 11 * churn * near * Math.min(1, back / 60) : 0;
        return Math.max(4, h0 + top[i] * fade + swirl);
      }, (i) => {
        const x = i * DX - mid;
        const nose = Math.exp(-Math.pow((x - edge[0][0] + 8) / 24, 2)) * Math.exp(-h0 / 28);
        const wake = x > tail ? 0.6 * car.wake * near * Math.exp(-(x - tail) / 160) : 0;
        return Math.max(0.35, (1 / (1 + top[i] * slope)) * (1 - 0.6 * nose - wake));
      }, strength);
    }
    // under the floor: a narrow gap, so the air rushes (unless it is too narrow and chokes)
    const rush = 0.12 + Math.min(1, car.floor) * (air.choked ? -0.45 : 0.6 * air.suction);
    for (const h of [7, 15]) {
      const under = (i) => {
        const x = i * DX - mid;
        return 1 / ((1 + Math.exp(-(x + 150) / 14)) * (1 + Math.exp((x - 150) / 14)));
      };
      trace((i) => h - 2 * under(i) + Math.max(0, i * DX - mid - tail) * 0.12 * air.suction,
        (i) => 1 + rush * under(i), strength);
    }
    ctx.restore();
  }

  function render(car, air) {
    const fKg = air.front / G;
    const rKg = air.rear / G;
    const [fSquat, rSquat] = state.ride.map((r, i) => Math.max(-10, Math.min(12,
      ((car.ride[i] - r) / 1000) * PX_PER_M * SPRING_ZOOM)));
    const W = canvas.logicalWidth;
    const H = canvas.logicalHeight;
    const floorY = 365;
    labBackdrop(ctx, W, H, floorY, { wall: '#161c26', floor: '#1e2530' });

    // Tunnel ceiling with light strips
    const cg = ctx.createLinearGradient(0, 0, 0, 46);
    cg.addColorStop(0, '#0b0e13');
    cg.addColorStop(1, '#1d2430');
    ctx.fillStyle = cg;
    ctx.fillRect(0, 0, W, 46);
    for (let x = 30; x < W; x += 120) {
      const lg = ctx.createLinearGradient(0, 30, 0, 90);
      lg.addColorStop(0, 'rgba(220,235,255,0.22)');
      lg.addColorStop(1, 'rgba(220,235,255,0)');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.moveTo(x, 40); ctx.lineTo(x + 60, 40); ctx.lineTo(x + 80, 110); ctx.lineTo(x - 20, 110);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#e8f1ff';
      ctx.fillRect(x, 38, 60, 4);
    }
    // Honeycomb flow straightener at the inlet (left wall)
    ctx.save();
    ctx.fillStyle = '#0c1016';
    ctx.fillRect(0, 46, 22, floorY - 46);
    ctx.strokeStyle = 'rgba(160,175,195,0.35)';
    ctx.lineWidth = 1;
    for (let y = 50; y < floorY; y += 8) {
      for (let x = 2 + ((y / 8) % 2) * 4; x < 22; x += 8) {
        ctx.beginPath();
        ctx.arc(x, y, 3.2, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();

    // Moving-belt rolling road under the car
    const beltG = ctx.createLinearGradient(0, floorY, 0, floorY + 10);
    beltG.addColorStop(0, '#3a414c');
    beltG.addColorStop(1, '#14181e');
    ctx.fillStyle = beltG;
    ctx.fillRect(150, floorY - 2, 540, 10);
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1;
    const beltOff = 24 - (state.flow % 24);
    for (let x = 150 - beltOff; x < 690; x += 24) {
      if (x < 150) continue;
      ctx.beginPath(); ctx.moveTo(x, floorY); ctx.lineTo(x, floorY + 7); ctx.stroke();
    }

    drawSmoke(W, floorY, car, air, (fSquat + rSquat) / 2);

    // Front & Rear Load-Scale Platforms under tires
    const carCenterX = 420;
    const fwX = 315;
    const rwX = 525;
    for (const [sx, kg, weight, lbl] of [
      [fwX, fKg, car.mass * car.front, 'FRONT'], [rwX, rKg, car.mass * (1 - car.front), 'REAR']]) {
      // steel load-cell platform
      const pg = ctx.createLinearGradient(0, floorY, 0, floorY + 22);
      pg.addColorStop(0, '#c9d1db');
      pg.addColorStop(0.2, '#8a95a3');
      pg.addColorStop(1, '#3a414c');
      ctx.fillStyle = pg;
      ctx.strokeStyle = '#06080b';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(sx - 46, floorY, 92, 20, 3);
      ctx.fill();
      ctx.stroke();
      boltHead(ctx, sx - 38, floorY + 10, 3);
      boltHead(ctx, sx + 38, floorY + 10, 3);
      // LED readout
      ctx.fillStyle = '#050807';
      ctx.beginPath();
      ctx.roundRect(sx - 66, floorY + 26, 132, 34, 4);
      ctx.fill();
      ctx.strokeStyle = '#2a313b';
      ctx.stroke();
      ctx.save();
      ctx.shadowColor = '#ffd23f';
      ctx.shadowBlur = 6;
      ctx.fillStyle = '#ffd23f';
      ctx.font = 'bold 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`${lbl} ${Math.max(0, Math.round(weight + kg))} kg`, sx, floorY + 40);
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#b9a45c';
      ctx.font = '9px "JetBrains Mono", monospace';
      ctx.fillText(`car ${Math.round(weight)} ${kg < 0 ? '-' : '+'} air ${Math.abs(Math.round(kg))}`, sx, floorY + 53);
      ctx.restore();
    }
    ctx.textAlign = 'center';
    ctx.font = '10px "JetBrains Mono", monospace';
    ctx.fillStyle = air.touching ? '#ff7b6b' : '#aab4c3';
    ctx.fillText(`Gap under the car: front ${Math.round(state.ride[0])} mm, rear ${Math.round(state.ride[1])} mm${air.touching ? '. SQUASHED FLAT!' : ''}`, 420, floorY + 80);
    ctx.fillStyle = '#7d8796';
    ctx.fillText(`Air, belt and wheels in ${SLOW_MO}x slow motion. Spring movement drawn ${SPRING_ZOOM}x bigger.`, 420, floorY + 97);
    ctx.textAlign = 'left';

    // Car Body (tilts & squats independently on front/rear springs, with proper wheel-arch cutouts!)
    const fY = floorY - 34 + fSquat;
    const rY = floorY - 34 + rSquat;
    const pitchRad = Math.atan2(fY - rY, rwX - fwX);

    ctx.save();
    ctx.translate(carCenterX, (fY + rY) * 0.5);
    ctx.rotate(pitchRad);

    const carProfile = { hatch: 'hatch', gt3: 'coupe', lmp: 'lmp', formula: 'formula' }[state.profile] || 'coupe';
    ctx.restore();
    groundShadow(ctx, carCenterX, floorY + 2, 190, 9, 0.6);
    ctx.save();
    ctx.translate(carCenterX, (fY + rY) * 0.5);
    ctx.rotate(pitchRad);
    sideCarBody(ctx, {
      profile: carProfile,
      color: car.color,
      L: 162,
      wb: 105,
      ar: 31,
      roofH: car.roofH,
      splitter: state.frontAero / 100,
      wingDeg: state.rearWingDeg,
    });
    ctx.restore();

    // Coil springs visible in the arch gap, then the wheels
    for (const [wx, squat] of [[fwX, fSquat], [rwX, rSquat]]) {
      const hubY = floorY - 26;
      const topY = floorY - 34 + squat - 30;
      if (carProfile === 'formula') {
        helixSpring(ctx, wx, topY + 6, wx, hubY - 4, 5, 5, 2.5, '#e8b923');
      }
      sideWheel(ctx, wx, hubY, 26, -state.flow / 26, { spokes: carProfile === 'formula' ? 6 : 5 });
    }

    // Force Vector Arrows
    if (state.wind > 15) {
      const full = { hatch: 150, gt3: 700, lmp: 1100, formula: 1100 }[state.profile];
      const label = (text, x, y) => { // dark outline so the words stay readable over the smoke
        ctx.strokeStyle = 'rgba(10,13,18,0.9)';
        ctx.lineWidth = 4;
        ctx.lineJoin = 'round';
        ctx.strokeText(text, x, y);
        ctx.fillText(text, x, y);
      };
      const drawArrow = (x, y, dx, dy, color, text) => {
        ctx.fillStyle = color;
        glowStroke(ctx, color, 4, () => {
          ctx.moveTo(x, y);
          ctx.lineTo(x + dx, y + dy);
        });
        const len = Math.hypot(dx, dy);
        if (len > 6) {
          const ux = dx / len, uy = dy / len;
          ctx.beginPath();
          ctx.moveTo(x + dx + ux * 8, y + dy + uy * 8);
          ctx.lineTo(x + dx - uy * 6, y + dy + ux * 6);
          ctx.lineTo(x + dx + uy * 6, y + dy - ux * 6);
          ctx.closePath();
          ctx.fill();
        }
        ctx.font = 'bold 11px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        label(text, x + dx * 0.5, dy < 0 ? y + 18 : y - 10);
      };
      drawArrow(fwX, 145, 0, Math.min(70, Math.max(-40, (fKg / full) * 70)), fKg >= 0 ? '#38ef7d' : '#ff4d4d', `F: ${Math.round(fKg)}kg`);
      drawArrow(rwX, 145, 0, Math.min(70, Math.max(-40, (rKg / full) * 70)), rKg >= 0 ? '#38ef7d' : '#ff4d4d', `R: ${Math.round(rKg)}kg`);
      drawArrow(624, 290, Math.min(110, air.drag * 0.02), 0, '#ff7b00', `DRAG ${Math.round(air.drag)}N`);
      ctx.fillStyle = '#ffb469';
      ctx.font = '10px "JetBrains Mono", monospace';
      ctx.textAlign = 'left';
      label(`needs ${Math.round(air.power / 745.7)} HP`, 624, 310);
      const tips = [];
      if (air.wing.stalled > 0.15) tips.push('WING TOO STEEP: the air has let go (stall)');
      if (air.choked) tips.push('CAR TOO LOW: the air is stuck underneath');
      ctx.textAlign = 'center';
      ctx.font = 'bold 12px "JetBrains Mono", monospace';
      ctx.fillStyle = '#ffd23f';
      tips.forEach((t, i) => label(t, 420, 66 + i * 18));
      ctx.textAlign = 'left';
    }
  }

  rafId = requestAnimationFrame(step);

  return () => {
    cancelAnimationFrame(rafId);
    audio.stopWind();
  };
}
