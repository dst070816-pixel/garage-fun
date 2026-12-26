import { audio } from '../audio.js?v=12';
import { crispContext, instrumentPanel, sideCarBody, sideWheel } from '../render-kit.js?v=2';
import { drawLcd } from '../gauges.js?v=1';
import { EV, KWH, SLOPE, airDensity, bestSpeed, drive, heightAt, newTrip, perKm, power, range } from '../battery-physics.js?v=1';
import { G } from '../aero-physics.js?v=1';
import { addTurning, dragHint, lab3d } from '../turning.js?v=2';

const [W, H] = [840, 500];
const SCENE = 340; // px, height of the road picture; the map is under it
const PLAY = 20; // seconds a trip at 90 km/h takes on the screen
const CLOSE = 10; // % left: made it, but only just
const [CAR_L, CAR_WB, CAR_R] = [162, 105, 26]; // the flat picture's car: half length, half wheelbase, wheel radius
const START = { speed: 110, distance: 300, charge: 80, temp: 15, wind: 0, mountain: 0, regen: true };

const miles = (km) => Math.round(km / 1.609344);
const clock = (s) => { const min = Math.round(s / 60); return `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')} min`; };

export function mountBatteryTrip(container) {
  const slider = (key, name, min, max, step) => `
        <div class="control-group">
          <div class="control-label"><span>${name}</span><span class="control-val" id="val-bt${key}"></span></div>
          <input id="sl-bt${key}" type="range" min="${min}" max="${max}" step="${step}" />
        </div>`;
  container.innerHTML = `
    <div class="game-shell">
      <div>
        <div class="canvas-frame">
          <canvas id="bt-canvas" width="${W}" height="${H}" role="img" aria-label="An electric car driving along a road. Below it, a map of the trip shows the hills, the car and the charger at the end."></canvas>
        </div>

        <div class="retro-panel drive-panel" style="align-items:center;">
          <button type="button" id="bt-go" class="retro-btn retro-btn-primary" style="flex:1 0 150px; max-width:240px; min-height:60px; font-size:19px;">Go!</button>
          <button type="button" id="bt-pause" class="retro-btn" style="min-height:60px;" hidden>Pause</button>
          <p class="panel-note" id="bt-note" role="status" style="flex:1000 1 220px; margin:0; font-size:17px;"></p>
        </div>

        <div class="telemetry-strip">
          <div class="stat-box"><div class="stat-label">Battery Left</div><div class="stat-value" id="bt-left"></div></div>
          <div class="stat-box"><div class="stat-label">Can Still Go (flat road)</div><div class="stat-value" id="bt-range"></div></div>
          <div class="stat-box"><div class="stat-label">Energy for each km (flat road)</div><div class="stat-value" id="bt-perkm"></div></div>
          <div class="stat-box"><div class="stat-label">Trip Time</div><div class="stat-value" id="bt-time"></div></div>
        </div>

        <details class="more-panel" id="bt-more">
          <summary>More numbers</summary>
          <p class="panel-note" id="bt-power" style="margin-bottom:10px;"></p>
          <h3 class="more-title" id="bt-where"></h3>
          <div id="bt-bars"></div>
          <h3 class="more-title">How far a full battery goes at each speed</h3>
          <canvas id="bt-graph" width="560" height="280" role="img" aria-label="Graph of range against speed on a flat road, in this weather. Range climbs to a peak at a slow speed, then falls the faster you go. A dot shows your speed."></canvas>
          <p class="panel-note" id="bt-best" style="margin-top:10px;"></p>
          <h3 class="more-title">The sums, with your numbers (flat road)</h3>
          <dl class="sums" id="bt-sums"></dl>
          <h3 class="more-title">What this lab leaves out</h3>
          <ul class="more-list">
            <li>Traffic, corners, stopping and starting: the car keeps a steady speed.</li>
            <li>A cold battery: a real one gives less when it is cold, so winter range is even shorter than this. A cold or nearly full one also takes back less energy downhill.</li>
            <li>Heat pumps: some cars have one, and it warms the inside with less energy than our plain heater.</li>
            <li>Rain, snow and cold tyres. They all make a car harder to roll.</li>
            <li>Age: a battery slowly holds less as it gets older.</li>
            <li>Motor efficiency: here ${Math.round(EV.out * 100)}% of the energy sent to the motor always reaches the wheels. In a real car it is usually lower at gentle speeds, so the slow end of the graph is a bit too good.</li>
            <li>Thinner air on the mountain. That would help a little.</li>
            <li>The car is typical (${EV.mass.toLocaleString('en-GB')} kg, ${EV.battery} kWh battery, drag coefficient ${EV.cd}), not any maker's own. The efficiency, the ${Math.round(EV.back * 100)}% caught by braking, the heater and the ${EV.electronics} W for electronics are our own estimates too.</li>
          </ul>
        </details>
      </div>

      <aside class="retro-panel">
        <h2 class="panel-title">Reach the charger</h2>
        ${slider('speed', 'Speed', 20, 130, 5)}
        ${slider('distance', 'Charger Distance', 100, 500, 10)}
        ${slider('charge', 'Battery at the Start', 20, 100, 5)}
        ${slider('temp', 'Outside Temperature', -15, 35, 1)}
        ${slider('wind', 'Wind', -40, 60, 5)}
        ${slider('mountain', 'Mountain', 0, 1500, 100)}
        <div class="control-group">
          <div class="control-label" id="bt-regen-name">Catch energy downhill</div>
          <div class="btn-grid" id="bt-regen" role="group" aria-labelledby="bt-regen-name">
            <button type="button" class="retro-btn retro-btn-sm" data-regen="on">On</button>
            <button type="button" class="retro-btn retro-btn-sm" data-regen="off">Off</button>
          </div>
        </div>
        <div class="info-note">You can change <strong>Speed</strong> while the car is driving. Press <strong>Pause</strong> if you want time to think. On a real trip, traffic and weather change too, so drivers charge long before the battery is empty.</div>
      </aside>
    </div>`;

  const $ = (sel) => container.querySelector(sel);
  const canvas = $('#bt-canvas');
  const ctx = crispContext(canvas);
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const set = { ...START };
  let phase = 'ready'; // 'ready' | 'going' | 'done'
  let trip = newTrip(set);
  let last = null; // the trip before: { km, left (%), time, words, there }
  let seen = 0; // metres of road rolled past in the picture, at real speed
  let warned = false; // said that the battery is low
  let paused = false;
  let slopeSaid = ''; // the last thing said about the mountain
  let saying = 0; // timer: while a slider moves, the words wait until it rests, so a screen reader is not flooded
  let nextNumbers = 0;
  const say = (words, wait = 0) => {
    clearTimeout(saying);
    if (wait) { saying = setTimeout(() => say(words), wait); return; }
    if ($('#bt-note').textContent !== words) $('#bt-note').textContent = words; // the same words again would be read out again
  };
  /** Would going a bit slower save energy? Not when it is already slow: then the heater and electronics run for longer. */
  const slowerHelps = () => set.speed - 5 >= bestSpeed(set);
  const tooSlow = () => `Going slower will not help now: the ${set.temp < 20 ? 'heater' : set.temp > 24 ? 'cooling' : 'lights and computers'} would be on for longer.`;
  function pause(on) {
    paused = on;
    $('#bt-pause').textContent = on ? 'Carry on' : 'Pause';
    if (on) audio.updateWind(0);
  }
  function showPause(on) {
    if (!on && document.activeElement === $('#bt-pause')) $('#bt-go').focus(); // do not lose the keyboard's place
    $('#bt-pause').hidden = !on;
  }

  const left = () => (trip.energy / (EV.battery * KWH)) * 100; // %
  const percent = (p) => `${p > 0 && p < 1 ? 'less than 1' : Math.round(p)}%`;
  const fast = () => (set.distance / 90) * 3600 / PLAY; // how many times faster than real life the trip is shown

  // ---- numbers ----
  function show() {
    const words = {
      speed: `${set.speed} km/h (${miles(set.speed)} mph)`,
      distance: `${set.distance} km (${miles(set.distance)} miles)`,
      charge: `${set.charge}%`,
      temp: `${set.temp} °C`,
      wind: !set.wind ? 'none' : `${Math.abs(set.wind)} km/h ${set.wind > 0 ? 'against you' : 'behind you'}`,
      mountain: set.mountain ? `${set.mountain} m high` : 'none',
    };
    for (const [key, text] of Object.entries(words)) $(`#val-bt${key}`).textContent = text;
    container.querySelectorAll('[data-regen]').forEach((b) => {
      const on = (b.dataset.regen === 'on') === set.regen;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', on);
    });
    live();
    nextNumbers = 0;
  }
  function live() {
    $('#bt-left').textContent = percent(left());
    $('#bt-left').classList.toggle('is-warning', left() < 20);
    $('#bt-range').textContent = `${Math.floor(range(set, trip.energy / KWH))} km`;
    $('#bt-perkm').textContent = `${Math.round(perKm(set))} Wh`;
    $('#bt-time').textContent = phase === 'ready' ? '-' : clock(trip.time);
  }

  // ---- the trip ----
  const plan = () => `Will ${set.charge}% be enough for ${set.distance} km${set.mountain ? ' and a mountain' : ''}? Press Go! to find out.`;
  function remember() {
    if (phase === 'done') last = { km: trip.x / 1000, left: left(), time: trip.time, there: trip.end === 'there', mean: Math.round((trip.x / trip.time) * 3.6) };
  }
  function ready(wait = 0) {
    remember();
    phase = 'ready';
    trip = newTrip(set);
    warned = false;
    slopeSaid = '';
    nextNumbers = 0;
    pause(false);
    showPause(false);
    audio.updateWind(0);
    $('#bt-go').textContent = 'Go!';
    say(plan(), wait);
  }
  function finish() {
    phase = 'done';
    pause(false);
    showPause(false);
    audio.updateWind(0);
    $('#bt-go').textContent = 'Go again';
    const km = trip.x / 1000;
    const parts = [];
    if (trip.end === 'there') {
      parts.push(`★ You made it! ${percent(left())} left after ${clock(trip.time)}.`);
      if (left() < CLOSE) parts.push('That was close! Real drivers keep more in reserve.');
      if (trip.caught > 0) parts.push(`Going downhill put ${(trip.caught / KWH).toFixed(1)} kWh back in the battery.`);
    } else parts.push(`Out of charge! It stopped ${Math.max(1, Math.round(set.distance - km))} km before the charger. ${set.speed > 60 && slowerHelps() ? 'Slow down and it goes further.' : 'Try more charge, or a charger that is nearer.'}`);
    if (last) {
      const was = `Last time, at about ${last.mean} km/h, `;
      parts.push(last.there ? `${was}you had ${percent(last.left)} left after ${clock(last.time)}.` : `${was}it stopped after ${Math.round(last.km)} km.`);
    }
    say(parts.join(' '));
    live();
    nextNumbers = 0;
  }
  $('#bt-go').addEventListener('click', () => {
    audio.playClick();
    if (phase === 'going') { drive(trip, set, Infinity); finish(); return; }
    ready();
    phase = 'going';
    $('#bt-go').textContent = 'Skip to the end';
    say(`Off we go! One second here is about ${Math.round(fast() / 60)} minutes of driving. You can change Speed on the way.`);
    showPause(true);
  });
  $('#bt-pause').addEventListener('click', () => {
    audio.playClick();
    pause(!paused);
    say(paused ? 'Paused. Take your time. You can change Speed now, then press Carry on.' : 'Off we go again!');
  });
  // a held Enter repeats, and would press the button again and again
  for (const id of ['#bt-go', '#bt-pause']) $(id).addEventListener('keydown', (e) => { if (e.repeat && e.key === 'Enter') e.preventDefault(); });

  for (const key of ['speed', 'distance', 'charge', 'temp', 'wind', 'mountain']) {
    const el = $(`#sl-bt${key}`);
    el.value = set[key];
    el.addEventListener('input', () => {
      if (set[key] === Number(el.value)) return;
      const live = key === 'speed' && phase === 'going'; // a driver can change speed on the way; anything else is a new trip
      if (!live) remember();
      set[key] = Number(el.value);
      if (!live) { if (phase === 'done') phase = 'ready'; ready(500); }
      show();
    });
  }
  $('#bt-regen').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-regen]');
    if (!btn) return;
    audio.playClick();
    if (set.regen === (btn.dataset.regen === 'on')) return;
    remember();
    set.regen = !set.regen;
    if (phase === 'done') phase = 'ready';
    ready();
    show();
  });

  /** What the driver would notice. It only changes when something does, so it is not read out all the time. */
  function comment() {
    if (!warned && left() < 20) {
      warned = true;
      say(`Only 20% left, and ${Math.round(set.distance - trip.x / 1000)} km to go. ${slowerHelps() ? 'Slowing down makes it last longer.' : tooSlow()}`);
      return;
    }
    if (!set.mountain) return;
    const now = trip.slope > 0 ? 'Up the mountain! Lifting the car takes a lot of energy.'
      : trip.slope < 0 ? (power(set, -SLOPE).battery < 0 ? 'Downhill! The motor works as a generator and fills the battery a little.' : 'Downhill! The mountain helps to push the car.')
        : trip.x > set.distance * 500 ? 'The mountain is behind you. The road is flat from here.' : '';
    if (now && now !== slopeSaid) say(slopeSaid = now);
  }

  // ---- picture ----
  const model = lab3d(() => import('../brake3d.js?v=2'));
  const VIEW = { x: 0, y: 0, w: W, h: SCENE };
  const turning = {};
  addTurning(canvas, VIEW, turning, { ready: () => model.ready, yaw: [-60, 50], pitch: [-7, 45] });
  const none = [[], []];
  let big = 1; // on a phone the picture is shown much smaller, so its words are drawn bigger
  function label(words, x, y, colour = '#fff', size = 13, align = 'center') {
    ctx.font = `700 ${size * big}px "Space Grotesk", sans-serif`;
    ctx.textAlign = align;
    ctx.lineJoin = 'round';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(10,13,18,0.85)';
    ctx.strokeText(words, x, y);
    ctx.fillStyle = colour;
    ctx.fillText(words, x, y);
  }

  /** Metres from the car to the charger in the picture. The road there rolls past at real speed, so it only comes into view at the very end. */
  const ahead = () => (phase === 'ready' || trip.end === 'empty' || (calm && phase === 'going') ? Infinity : (set.distance * 1000 - trip.x) / fast());

  // The sky and the car's body never change, so the flat picture paints them once.
  const HORIZON = 210;
  const BODY = { w: 460, h: 190, x: 240, y: 130 }; // room round the drawing, and where its middle sits
  let sky = null;
  let body = null;
  function paintOnce() {
    sky = ctx.createLinearGradient(0, 0, 0, HORIZON);
    ['#41315f', '#c9676f', '#f6a566'].forEach((c, i) => sky.addColorStop(i / 2, c));
    body = document.createElement('canvas');
    [body.width, body.height] = [BODY.w * 2, BODY.h * 2];
    const c = body.getContext('2d');
    c.setTransform(2, 0, 0, 2, BODY.x * 2, BODY.y * 2);
    sideCarBody(c, { profile: 'hatch', color: '#2ec4b6', L: CAR_L, wb: CAR_WB, ar: 31, roofH: 92, splitter: 0, wing: false });
  }

  function drawFlat() {
    if (!body) paintOnce();
    const px = 46; // per metre
    const [horizon, tyres, nose] = [HORIZON, 290, 470];
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, horizon);
    ctx.fillStyle = 'rgba(60,40,80,0.6)';
    ctx.beginPath();
    ctx.moveTo(0, horizon + 20);
    for (let x = 0; x <= W; x += 12) { const a = x + seen * 3; ctx.lineTo(x, horizon - 34 * (0.5 + 0.3 * Math.sin(a / 97) + 0.2 * Math.sin(a / 41))); }
    ctx.lineTo(W, horizon + 20);
    ctx.fill();
    ctx.fillStyle = '#5d7a4c';
    ctx.fillRect(0, horizon, W, SCENE - horizon);
    ctx.fillStyle = '#454952';
    ctx.fillRect(0, 232, W, 92);
    ctx.fillStyle = '#f4efe2';
    for (let x = -((seen * px) % (6 * px)); x < W; x += 6 * px) ctx.fillRect(x, 250, 2.4 * px, 4);
    const post = nose + ahead() * px;
    if (post < W + 60) {
      ctx.fillStyle = '#f1ece0'; ctx.fillRect(post - 40, 142, 34, 92);
      ctx.fillStyle = '#2ec4b6'; ctx.fillRect(post - 42, 142, 38, 10);
      ctx.fillStyle = '#7dffae'; ctx.fillRect(post - 35, 160, 24, 18);
    }
    const art = px / 78;
    ctx.save();
    ctx.translate(nose - CAR_L * art, tyres);
    ctx.scale(-art, art);
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath(); ctx.ellipse(0, 1, CAR_L * 0.98, 9, 0, 0, Math.PI * 2); ctx.fill();
    ctx.save();
    ctx.translate(0, -CAR_R - 8);
    ctx.drawImage(body, -BODY.x, -BODY.y, BODY.w, BODY.h);
    ctx.restore();
    for (const x of [-CAR_WB, CAR_WB]) sideWheel(ctx, x, -CAR_R, CAR_R, -seen / 0.31);
    ctx.restore();
  }

  function drawDash() {
    const p = power(set, phase === 'going' ? trip.slope : 0);
    const moving = phase === 'going' && !paused;
    ctx.save();
    ctx.scale(big, big);
    ctx.fillStyle = 'rgba(12,15,22,0.72)';
    ctx.beginPath(); ctx.roundRect(10, 6, 246, 56, 10); ctx.fill();
    drawLcd(ctx, 18, 24, 108, 32, 'SPEED', `${phase === 'done' ? 0 : set.speed} km/h`);
    drawLcd(ctx, 134, 24, 114, 32, 'POWER', moving ? `${(p.battery / 1000).toFixed(1)} kW` : '0.0 kW');
    ctx.restore();
    // the battery, big enough to see it drain
    const s = Math.min(1.35, big);
    const [w, h] = [170 * s, 54 * s];
    const [x, y] = [W - w - 26, 14];
    const full = left() / 100;
    ctx.fillStyle = 'rgba(12,15,22,0.8)';
    ctx.strokeStyle = '#fff0e0';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 10); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff0e0';
    ctx.fillRect(x + w + 3, y + h * 0.3, 7, h * 0.4);
    ctx.fillStyle = full < 0.2 ? '#ff8b7b' : full < 0.4 ? '#ffd23f' : '#5fdc92';
    if (full > 0) { ctx.beginPath(); ctx.roundRect(x + 6, y + 6, Math.max(3, (w - 12) * full), h - 12, 5); ctx.fill(); }
    ctx.font = `700 ${25 * s}px "Space Grotesk", sans-serif`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(10,13,18,0.9)';
    ctx.strokeText(`${Math.round(left())}%`, x + w / 2, y + h / 2 + 9 * s);
    ctx.fillStyle = '#fff';
    ctx.fillText(`${Math.round(left())}%`, x + w / 2, y + h / 2 + 9 * s);
    if (moving && p.battery < 0) label('FILLING UP', x + w / 2, y + h + 20 * big, '#7dffae');
    else if (trip.end === 'empty') label('EMPTY', x + w / 2, y + h + 20 * big, '#ff8b7b', 15);
  }

  const panel = document.createElement('canvas'); // painted once: its shadow and grid are slow to draw
  [panel.width, panel.height] = [W * 2, (H - SCENE) * 2];
  {
    const c = panel.getContext('2d');
    c.scale(2, 2);
    c.fillStyle = '#1b1420';
    c.fillRect(0, 0, W, H - SCENE);
    instrumentPanel(c, 12, 8, W - 24, H - SCENE - 20, '');
  }
  function drawMap() {
    ctx.drawImage(panel, 0, SCENE, W, H - SCENE);
    const [x0, x1, y] = [40, W - 62, 446];
    const X = (m) => x0 + ((x1 - x0) * m) / (set.distance * 1000);
    const Y = (m) => y - (heightAt(set, m) / 1500) * 58;
    const line = (to) => {
      ctx.beginPath();
      for (let i = 0; i <= 120; i++) ctx.lineTo(X((to * i) / 120), Y((to * i) / 120));
      ctx.stroke();
    };
    ctx.lineCap = 'round';
    ctx.lineWidth = 7;
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    line(set.distance * 1000);
    ctx.strokeStyle = trip.end === 'empty' ? '#ff8b7b' : '#7dffae';
    if (trip.x) line(trip.x);
    // charger at the end
    ctx.fillStyle = '#2ec4b6';
    ctx.beginPath(); ctx.roundRect(x1 + 9, y - 34, 22, 40, 4); ctx.fill();
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath(); ctx.moveTo(x1 + 22, y - 30); ctx.lineTo(x1 + 14, y - 13); ctx.lineTo(x1 + 20, y - 13); ctx.lineTo(x1 + 17, y); ctx.lineTo(x1 + 26, y - 18); ctx.lineTo(x1 + 20, y - 18); ctx.fill();
    label(`Charger ${set.distance} km`, W - 24, y + 12 + 13 * big, '#7fe6db', 13, 'right');
    if (set.mountain) label(`${set.mountain} m`, X(set.distance * 500), Y(set.distance * 500) - 10, '#c3ccd9', 12);
    if (last && phase !== 'ready' && !last.there && last.km <= set.distance) {
      const x = X(last.km * 1000);
      ctx.fillStyle = '#ffe9a8';
      ctx.fillRect(x - 1.5, Y(last.km * 1000) - 14, 3, 28);
      if (big === 1) label('Last time', x, Y(last.km * 1000) - 20, '#ffe9a8', 12);
    }
    const [cx, cy] = [X(trip.x), Y(trip.x)];
    ctx.fillStyle = '#ffd23f';
    ctx.strokeStyle = '#1b1420';
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(cx, cy, 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    if (trip.end !== 'there') label(`${Math.round(trip.x / 1000)} km`, Math.max(x0 + 14, Math.min(W - 24 - 190 * big, cx)), y + 12 + 13 * big, '#ffd23f', 13);
  }

  // ---- "More numbers" ----
  const more = $('#bt-more');
  more.addEventListener('toggle', () => { nextNumbers = 0; });
  const g2 = crispContext($('#bt-graph'));
  function drawGraph() {
    const [w, h, x0, x1, y0, y1] = [560, 280, 62, 540, 232, 24];
    const at = [];
    for (let speed = 10; speed <= 130; speed += 2) at.push([speed, range({ ...set, speed })]);
    const top = Math.ceil(Math.max(...at.map(([, km]) => km)) / 200) * 200;
    const X = (v) => x0 + ((x1 - x0) * v) / 130;
    const Y = (km) => y0 + ((y1 - y0) * km) / top;
    const text = (words, x, y, align = 'center', colour = '#c9c2d4') => { g2.font = '600 14px "Space Grotesk", sans-serif'; g2.textAlign = align; g2.fillStyle = colour; g2.fillText(words, x, y); };
    g2.clearRect(0, 0, w, h);
    g2.strokeStyle = 'rgba(255,240,224,0.16)';
    g2.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const km = (top * i) / 4;
      g2.beginPath(); g2.moveTo(x0, Y(km)); g2.lineTo(x1, Y(km)); g2.stroke();
      text(Math.round(km), x0 - 8, Y(km) + 5, 'right');
    }
    for (let v = 0; v <= 120; v += 20) text(v, X(v), y0 + 20);
    text('Speed, km/h', (x0 + x1) / 2, y0 + 40, 'center', '#fff0e0');
    text('Range, km', x0 + 6, 16, 'left', '#fff0e0');
    g2.strokeStyle = '#ffc793';
    g2.lineWidth = 3;
    g2.beginPath();
    for (const [v, km] of at) g2.lineTo(X(v), Y(km));
    g2.stroke();
    const mine = range(set);
    g2.fillStyle = '#ffd23f';
    g2.strokeStyle = '#2a1c31';
    g2.lineWidth = 2;
    g2.beginPath(); g2.arc(X(set.speed), Y(mine), 8, 0, Math.PI * 2); g2.fill(); g2.stroke();
    text(`You: ${Math.round(mine)} km`, Math.min(x1 - 60, Math.max(x0 + 60, X(set.speed))), Y(mine) - 16, 'center', '#ffd23f');
  }
  function numbers() {
    const p = power(set);
    const used = phase === 'ready' ? p : trip.used;
    const names = { air: 'Pushing the air away', tyres: 'Squashing the tyres as they roll', hill: 'Lifting the car', losses: 'Lost as heat in the motor, electronics and brakes', cabin: 'Heating or cooling the inside', electronics: 'Computers, lights and screens' };
    const list = Object.entries(names).filter(([key]) => key !== 'hill' || (phase !== 'ready' && Math.abs(used.hill) > 1000)); // up and down cancel out
    const all = Object.values(used).reduce((a, b) => a + b, 0) || 1;
    const most = Math.max(...list.map(([key]) => Math.abs(used[key])), 1);
    const flow = phase === 'going' && !paused ? power(set, trip.slope).battery / 1000 : 0;
    $('#bt-power').textContent = `Power now: ${Math.abs(flow).toFixed(1)} kW ${flow < 0 ? 'going back into the battery' : 'leaving the battery'}.`;
    $('#bt-where').textContent = phase === 'ready' ? 'Where the power goes at this speed, on a flat road' : 'Where the energy went on this trip';
    const amount = (n) => (phase === 'ready' ? `${(n / 1000).toFixed(1)} kW` : `${(n / KWH).toFixed(1)} kWh`);
    // our own words and numbers only
    $('#bt-bars').innerHTML = list.map(([key, name]) => `<p class="df-bar"><span>${name}: <strong>${amount(used[key])}</strong> (${Math.round((used[key] / all) * 100)}%)</span><i style="width:${Math.max(0, (used[key] / most) * 100).toFixed(1)}%"></i></p>`).join('')
      + (trip.caught ? `<p class="df-bar"><span>Caught going downhill and used again: <strong>${amount(trip.caught)}</strong></span><i class="is-need" style="width:${Math.min(100, (trip.caught / most) * 100).toFixed(1)}%"></i></p>` : '');
    const best = bestSpeed(set);
    $('#bt-best').textContent = `In this weather it goes furthest at about ${best} km/h (${miles(best)} mph). Slower than that, the ${set.temp < 20 ? 'heater' : set.temp > 24 ? 'cooling' : 'car'}${set.temp < 20 || set.temp > 24 ? ' and electronics stay' : "'s electronics stay"} on for longer than it is worth.`;
    const v = set.speed / 3.6;
    const past = (set.speed + set.wind) / 3.6;
    const rho = airDensity(set.temp);
    const [air, tyres] = [p.air / v, p.tyres / v];
    const wheels = air + tyres;
    const sums = [
      ['Push of the air (drag)', '1/2 x air density x drag coefficient x front area x air speed²', `1/2 x ${rho.toFixed(3)} x ${EV.cd} x ${EV.area} x ${past.toFixed(1)}² = ${Math.round(air)} N${past < 0 ? ', from behind' : ''}`],
      ['Rolling resistance', 'mass x g x rolling coefficient', `${EV.mass} x ${G} x ${EV.rolling} = ${Math.round(tyres)} N`],
      ['Power for moving', '(drag + rolling) x speed / efficiency', `${Math.round(wheels)} x ${v.toFixed(1)} / ${EV.out} = ${((wheels * v) / EV.out / 1000).toFixed(1)} kW`],
      ['Power for the cabin and electronics', 'the same at any speed', `${(p.cabin / 1000).toFixed(2)} + ${(p.electronics / 1000).toFixed(2)} = ${((p.cabin + p.electronics) / 1000).toFixed(2)} kW`],
      ['Energy for each km', 'all the power / speed in km/h', `${Math.round(p.battery)} W / ${set.speed} km/h = ${Math.round(perKm(set))} Wh (${(1000 / perKm(set) / 1.609344).toFixed(1)} miles per kWh)`],
      ['Range of a full battery', 'battery / energy for each km', `${EV.battery * 1000} / ${Math.round(perKm(set))} = about ${Math.round(range(set))} km`],
      ['Lifting the car up the mountain', 'mass x g x height', `${EV.mass} x ${G} x ${set.mountain} m = ${((EV.mass * G * set.mountain) / KWH).toFixed(1)} kWh. Braking can put back up to ${Math.round(EV.back * 100)}% of what is left after drag and rolling`],
    ];
    $('#bt-sums').innerHTML = sums.map(([name, sum, now]) => `<div><dt>${name}</dt><dd>${sum}<br><strong>${now}</strong></dd></div>`).join('');
  }

  let before = performance.now();
  let rafId = 0;
  function frame(now) {
    const dt = Math.min(0.05, (now - before) / 1000);
    before = now;
    if (phase === 'going' && !paused) {
      if (!calm) seen += (set.speed / 3.6) * dt;
      drive(trip, set, dt * fast());
      audio.updateWind(Math.max(0, set.speed + set.wind));
      comment();
      if (trip.end) finish(); else live();
    }
    big = Math.max(1, Math.min(1.7, 640 / (canvas.clientWidth || W)));
    const at = model.draw(ctx, VIEW, { x: 10, y: 62, w: W - 20, h: SCENE - 74 }, {
      electric: true, road: 'dry', x: seen, turned: [seen, seen], nod: 0, braking: false, hardest: 0, coneAt: null, gone: 0, last: null, sliding: none,
      lineAt: null, surprise: true, chargerAt: Number.isFinite(ahead()) ? seen + ahead() : null,
    }, turning.turn);
    if (!at) drawFlat();
    drawDash();
    if (at && !turning.turned && phase !== 'going' && big === 1) dragHint(ctx, W / 2 + 40, 24);
    drawMap();
    if (more.open && now >= nextNumbers) {
      nextNumbers = phase === 'going' ? now + 250 : Infinity; // still words can be read and copied
      numbers();
      drawGraph();
    }
    rafId = requestAnimationFrame(frame);
  }

  ready();
  show();
  rafId = requestAnimationFrame(frame);
  return () => {
    cancelAnimationFrame(rafId);
    clearTimeout(saying);
    audio.stopWind();
  };
}
