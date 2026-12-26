// The differential in the Drivetrain Lab: one engine, two wheels. drivetrain-joints.js mounts it the first time it is picked, and runs step().
import { audio } from '../audio.js?v=12';
import { crispContext, instrumentPanel, labBackdrop } from '../render-kit.js?v=2';
import { nameSliders } from '../control-names.js?v=1';
import { ROADS } from '../brake-physics.js?v=2';
import { AXLE, BIAS, axle, mostPull, pathShare, rpm, turnRadius } from '../diff-physics.js?v=1';
import { addTurning, dragHint, lab3d } from '../turning.js?v=2';

const [W, H] = [840, 500];
const BLUE = '#4aa3ff';
const ORANGE = '#ff8a1f';
const YELLOW = '#ffd23f';
const GEARS = {
  open: ['Open', 'The kind in most cars. It turns both wheels equally hard, so the wheel with less grip sets the limit for both.'],
  lsd: ['Limited-slip', `Plates (red) rub when one wheel tries to run away. So the wheel that grips can be turned up to ${BIAS} times harder than the one that slips. Racing cars and some sports cars use one.`],
  locked: ['Locked', 'A collar (red) joins one shaft to the case, so both wheels must turn at the same speed. Great in mud and snow, bad for corners on a dry road.'],
};
const kN = (n) => `${(n / 1000).toFixed(2)} kN`;
const place = { dry: 'the dry road', wet: 'the wet road', snow: 'the snow', ice: 'the ice' };

/** Fills stage (picture and numbers) and controls (sliders). Returns { step(seconds) }, to be called for each picture. */
export function mountDifferential(stage, controls) {
  stage.innerHTML = `
    <div class="canvas-frame">
      <canvas id="df-canvas" width="${W}" height="${H}" role="img" aria-label="A differential seen from behind the car, with its cover off. A ring gear turns a case with four gears inside, and a shaft goes to each wheel. A small map shows the car from above."></canvas>
    </div>
    <div class="retro-panel drive-panel"><p class="panel-note" id="df-note" role="status" style="margin:0; font-size:17px;"></p></div>
    <div class="telemetry-strip" id="df-stats">
      <div class="stat-box"><div class="stat-label">Left Wheel</div><div class="stat-value" id="df-left"></div></div>
      <div class="stat-box"><div class="stat-label">Right Wheel</div><div class="stat-value" id="df-right"></div></div>
      <div class="stat-box"><div class="stat-label">Ring Gear</div><div class="stat-value" id="df-ring"></div></div>
      <div class="stat-box"><div class="stat-label">Pull it can give / needs</div><div class="stat-value" id="df-pull"></div></div>
    </div>
    <details class="more-panel" id="df-more">
      <summary>More numbers</summary>
      <h3 class="more-title">The same roads and hill, with each kind of gears</h3>
      <div id="df-bars"></div>
      <h3 class="more-title">The sums, with your numbers</h3>
      <dl class="sums" id="df-sums"></dl>
      <h3 class="more-title">What this lab leaves out</h3>
      <ul class="more-list">
        <li>Rubbing inside the gears. It gives a real open differential a little more pull than this.</li>
        <li>Springs that press the plates together (preload). Many real limited-slip ones have them, so they still give a little push when one wheel has no grip at all.</li>
        <li>Resistance: a real limited-slip one makes the car a little harder to turn.</li>
        <li>Sideways grip, and weight moving from wheel to wheel. We only drive at walking pace.</li>
        <li>Weight on a hill: more of it sits on the back wheels, so a real car like this grips a little better.</li>
        <li>Pull lost to scrubbing, when locked wheels go round a corner.</li>
        <li>Rolling back: a car that cannot climb would slide or roll down. Imagine a block behind the wheels.</li>
        <li>Spinning tyres: a tyre that spins fast grips a little less than the best grip used here.</li>
        <li>Traction control: many cars brake the spinning wheel, which sends more push to the other one.</li>
        <li>Size: the wheels are drawn smaller than the gears, and close together. The car is a typical one, not any maker's own.</li>
      </ul>
    </details>`;
  const roads = Object.entries(ROADS).map(([id, r]) => `<option value="${id}">${r.name}</option>`).join('');
  controls.innerHTML = `
    <div class="control-group">
      <div class="control-label" id="df-gears-name">Gears inside</div>
      <div class="btn-grid" id="df-gears" role="group" aria-labelledby="df-gears-name">
        ${Object.entries(GEARS).map(([id, [name]]) => `<button type="button" class="retro-btn retro-btn-sm" data-gears="${id}">${name}</button>`).join('')}
      </div>
    </div>
    <div class="control-group">
      <div class="control-label"><span>Steering</span><span class="control-val" id="val-dfsteer"></span></div>
      <input id="sl-dfsteer" type="range" min="-30" max="30" step="2" />
    </div>
    <div class="control-group">
      <label class="control-label" for="df-road-l">Under the left wheel</label>
      <select id="df-road-l" class="retro-select">${roads}</select>
    </div>
    <div class="control-group">
      <label class="control-label" for="df-road-r">Under the right wheel</label>
      <select id="df-road-r" class="retro-select">${roads}</select>
    </div>
    <div class="control-group">
      <div class="control-label"><span>Hill</span><span class="control-val" id="val-dfhill"></span></div>
      <input id="sl-dfhill" type="range" min="0" max="20" step="1" />
    </div>
    <div class="control-group">
      <div class="control-label"><span>Speed</span><span class="control-val" id="val-dfspeed"></span></div>
      <input id="sl-dfspeed" type="range" min="0" max="6" step="0.5" />
    </div>
    <div class="info-note" id="df-desc"></div>`;

  const $ = (sel) => stage.querySelector(sel) || controls.querySelector(sel);
  const canvas = $('#df-canvas');
  const ctx = crispContext(canvas);
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const set = { gears: 'open', steer: 20, roads: ['dry', 'dry'], hill: 8, speed: calm ? 0 : 3 }; // speed in km/h
  let now = null; // what the axle is doing
  const turned = [0, 0, 0]; // radians: left, right, ring gear
  const rolled = [0, 0]; // metres of road under each wheel
  let telling = 0; // timer: while a slider moves, the words wait until it rests, so a screen reader is not flooded
  const text = (sel, words) => { if ($(sel).textContent !== words) $(sel).textContent = words; }; // the same words again would be read out again

  /** In a few words, what is happening and why. */
  function story() {
    const { gears, steer, roads: [l, r] } = set;
    const even = now.grips[0] === now.grips[1];
    const [slips, other] = now.grips[0] < now.grips[1] ? ['left', 'right'] : ['right', 'left'];
    const slick = place[slips === 'left' ? l : r];
    const tryLocked = mostPull('locked', now.grips) >= now.need ? 'Try Locked.' : 'Even Locked cannot climb this. Try a better road, or a smaller hill.';
    if (!now.moves) {
      if (even) return `Stuck! Both wheels spin on ${slick}. No gears can make grip that is not there.`;
      return {
        open: `Stuck! The ${slips} wheel spins on ${slick} and the ${other} wheel stands still. Open gears turn both wheels equally hard, and ${slick} can only take a little. ${tryLocked}`,
        lsd: `Stuck! The ${other} wheel now gets up to ${BIAS} times the push of the ${slips} one, but this hill needs more. ${tryLocked}`,
        locked: `Stuck! Both wheels turn together, but there is not enough grip for this hill.`,
      }[gears];
    }
    const outer = steer > 0 ? 'left' : 'right';
    const saved = gears !== 'open' && !axle({ ...set, gears: 'open', speed: 0 }).moves ? `It climbs! The ${other} wheel has grip, and now it can use it. ` : '';
    if (steer && gears === 'locked') return `${saved ? `${saved}But the` : 'The'} tyres fight in this corner. The ${outer} wheel has further to go, yet both must turn at the same speed. So the tyres slide ${Math.round(now.scrub * 100)} cm between them for every metre.`;
    if (steer) return `${saved}The ${outer} wheel is on the outside of the corner. It has further to go, so it turns faster. The small yellow gears spin to let it.`;
    if (saved) return saved.trim();
    return gears === 'locked' ? 'Straight on, both wheels turn at the same speed anyway. Now slide Steering.' : 'Straight on, both wheels turn at the same speed. The small yellow gears ride round but do not spin. Now slide Steering.';
  }

  function refresh(wait = 0) {
    const { gears, steer, hill, speed } = set;
    now = axle({ ...set, speed: speed / 3.6 });
    text('#val-dfsteer', steer ? `${Math.abs(steer)}° ${steer > 0 ? 'right' : 'left'}` : 'straight on');
    text('#val-dfhill', hill ? `${hill}% up` : 'flat');
    text('#val-dfspeed', `${speed} km/h`);
    text('#df-desc', GEARS[gears][1]);
    clearTimeout(telling);
    const tell = () => text('#df-note', `${story()}${set.speed ? '' : ' Slide Speed up to see it turn.'}`);
    if (wait) telling = setTimeout(tell, wait); else tell();
    [['#df-left', now.wheels[0]], ['#df-right', now.wheels[1]], ['#df-ring', speed / 3.6]].forEach(([id, v]) => text(id, `${rpm(v).toFixed(1)} RPM`));
    text('#df-pull', `${(now.most / 1000).toFixed(2)} / ${kN(now.need)}`);
    $('#df-pull').classList.toggle('is-warning', !now.moves);
    controls.querySelectorAll('[data-gears]').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.gears === gears);
      b.setAttribute('aria-pressed', b.dataset.gears === gears);
    });
    numbers();
  }

  function numbers() {
    const { gears, steer, hill, speed } = set;
    const most = Object.keys(GEARS).map((g) => [g, mostPull(g, now.grips)]);
    const full = Math.max(now.need, ...most.map(([, n]) => n)) * 1.02;
    const wide = (n) => `${((n / full) * 100).toFixed(1)}%`;
    // our own words and numbers only
    $('#df-bars').innerHTML = `${most.map(([g, n]) => `
      <p class="df-bar"><span>${GEARS[g][0]}: <strong>${kN(n)}</strong>, ${n < now.need ? 'stuck' : hill ? 'climbs' : 'goes'}</span><i style="width:${wide(n)}"${n >= now.need ? '' : ' class="is-short"'}></i></p>`).join('')}
      <p class="df-bar"><span>Needed ${hill ? 'for this hill' : 'on the flat'}: <strong>${kN(now.need)}</strong></span><i class="is-need" style="width:${wide(now.need)}"></i></p>`;
    const v = speed / 3.6;
    const R = turnRadius(steer);
    const share = pathShare(steer);
    const [lo, hi] = [...now.grips].sort((a, b) => a - b);
    const N = (n) => Math.round(n).toLocaleString('en-GB');
    const pull = {
      open: ['2 x lowest grip', `2 x ${N(lo)}`],
      lsd: [`lowest grip x (1 + torque bias ratio), but never more than both grips. Ratio ${BIAS}, a typical figure`, `the smaller of ${N(lo)} x (1 + ${BIAS}) and ${N(lo)} + ${N(hi)}`],
      locked: ['both grips added', `${N(lo)} + ${N(hi)}`],
    }[gears];
    const sums = [
      ['Speeds', 'left + right = 2 x ring gear, always', `${rpm(now.wheels[0]).toFixed(1)} + ${rpm(now.wheels[1]).toFixed(1)} = 2 x ${rpm(v).toFixed(1)} RPM`],
      ['Size of the turn (middle of the back axle)', 'radius = wheelbase / tan(steering angle)', steer ? `${AXLE.wb} / tan(${Math.abs(steer)}°) = ${Math.abs(R).toFixed(1)} m` : 'straight on, so there is no circle'],
      ['Distance for each wheel, per metre driven', '1 ± track / (2 x radius)', steer ? `1 ± ${AXLE.track} / (2 x ${Math.abs(R).toFixed(1)}): left ${share[0].toFixed(2)} m, right ${share[1].toFixed(2)} m` : 'left 1.00 m, right 1.00 m'],
      ['Grip of each tyre', 'best grip x load on that wheel', `left ${N(now.grips[0])} N, right ${N(now.grips[1])} N`],
      [`Most pull, ${GEARS[gears][0].toLowerCase()}`, pull[0], `${pull[1]} = ${N(now.most)} N`],
      ['Pull needed', 'weight x (sin slope + rolling resistance x cos slope)', `${N(AXLE.mass)} kg, ${hill}% hill: ${N(now.need)} N`],
      ['Pull at each tyre now', {
        open: 'always equal',
        lsd: `up to ${BIAS} times as much at one tyre as at the other. In a corner, the slower inner wheel gets more`,
        locked: 'both tyres slip alike, so the one with more grip takes more',
      }[gears], now.pulls ? `left ${N(now.pulls[0])} N, right ${N(now.pulls[1])} N` : 'not worked out: the inner tyre pushes and the outer one is dragged, so they fight each other'],
    ];
    $('#df-sums').innerHTML = sums.map(([name, sum, here]) => `<div><dt>${name}</dt><dd>${sum}<br><strong>${here}</strong></dd></div>`).join('');
  }

  // ---- controls ----
  for (const key of ['steer', 'hill', 'speed']) {
    const slider = $(`#sl-df${key}`);
    slider.value = set[key];
    slider.addEventListener('input', () => { set[key] = Number(slider.value); refresh(500); });
  }
  ['#df-road-l', '#df-road-r'].forEach((id, i) => $(id).addEventListener('change', (e) => {
    set.roads[i] = e.target.value;
    refresh();
    audio.playClick();
  }));
  $('#df-gears').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-gears]');
    if (!btn) return;
    set.gears = btn.dataset.gears;
    refresh();
    audio.playShiftClunk();
  });

  // ---- picture ----
  const model = lab3d(() => import('../diff3d.js?v=1'));
  const VIEW = { x: 0, y: 0, w: W, h: H };
  const turning = {};
  addTurning(canvas, VIEW, turning, { ready: () => model.ready, yaw: [-70, 70], pitch: [-30, 55] });
  let big = 1; // on a phone the picture is much smaller, so its words are drawn bigger
  function label(words, x, y, colour = '#fff', size = 14, align = 'center') {
    ctx.font = `700 ${size * big}px "Space Grotesk", sans-serif`;
    ctx.textAlign = align;
    ctx.lineJoin = 'round';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(10,13,18,0.85)';
    ctx.strokeText(words, x, y);
    ctx.fillStyle = colour;
    ctx.fillText(words, x, y);
  }

  /** Without 3D: the same parts seen straight from behind. Lines on each part climb as it rolls forwards. */
  function drawFlat() {
    const [cx, cy] = [W / 2, 330];
    const drum = (x, y, w, r, angle, colour, lines) => {
      ctx.fillStyle = colour;
      ctx.fillRect(x - w / 2, y - r, w, r * 2);
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      for (let i = 0; i < lines; i++) {
        const a = angle + (i / lines) * Math.PI * 2;
        if (Math.cos(a) > 0) ctx.fillRect(x - w / 2, y - r * Math.sin(a) - 1.5, w, 3 * Math.cos(a) + 0.5);
      }
    };
    const ground = { dry: '#565a63', wet: '#2f4256', snow: '#e8eef4', ice: '#93c8e6' };
    [-1, 1].forEach((side, i) => {
      const x = cx + side * 300;
      ctx.fillStyle = ground[set.roads[i]];
      ctx.fillRect(x - 70, cy + 92, 140, 14);
      drum(cx + side * 170, cy, 200, 10, turned[i], i ? ORANGE : BLUE, 3);
      drum(x, cy, 74, 92, turned[i], '#30343c', 14);
      const a = turned[i] % (Math.PI * 2);
      if (Math.cos(a) > 0) { ctx.fillStyle = '#fff6e4'; ctx.fillRect(x - 28, cy - 92 * Math.sin(a) - 4, 56, 8); }
    });
    drum(cx - 72, cy, 22, 100, turned[2], '#aab2bc', 41);
    ctx.strokeStyle = '#7a8492';
    ctx.lineWidth = 9;
    ctx.strokeRect(cx - 58, cy - 66, 116, 132);
    [-1, 1].forEach((side, i) => {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(cx + side * 14, cy - 22); ctx.lineTo(cx + side * 46, cy - 46); ctx.lineTo(cx + side * 46, cy + 46); ctx.lineTo(cx + side * 14, cy + 22);
      ctx.clip();
      drum(cx + side * 30, cy, 40, 46, turned[i], i ? ORANGE : BLUE, 16);
      ctx.restore();
    });
    const spin = ((turned[1] - turned[0]) / 2) * 1.6;
    for (const up of [-1, 1]) { // the small gears, seen from the side: their teeth pass across
      ctx.fillStyle = YELLOW;
      ctx.beginPath();
      ctx.moveTo(cx - 12, cy + up * 26); ctx.lineTo(cx + 12, cy + up * 26); ctx.lineTo(cx + 26, cy + up * 56); ctx.lineTo(cx - 26, cy + up * 56);
      ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      for (let i = 0; i < 10; i++) {
        const a = up * spin + (i / 10) * Math.PI * 2;
        if (Math.cos(a) > 0) ctx.fillRect(cx + Math.sin(a) * 19 - 1, cy + up * 41 - 13, 2, 26);
      }
    }
    if (set.gears !== 'open') {
      ctx.fillStyle = '#e2483d';
      if (set.gears === 'locked') ctx.fillRect(cx + 62, cy - 24, 26, 48);
      else for (const side of [-1, 1]) for (let i = 0; i < 3; i++) ctx.fillRect(cx + side * (92 + i * 8) - 2, cy - 26, 4, 52);
    }
    return [-1, 1].map((side) => ({ x: cx + side * 300, y: cy + 112 }));
  }

  /** The car from above, and the path of each back wheel. */
  const panel = document.createElement('canvas'); // painted only when its size changes: its shadow and grid are slow to draw
  let painted = 0;
  function drawMap() {
    const s = Math.min(1.25, big);
    const [w, h] = [230 * s, 178 * s];
    const [x0, y0] = [W - w - 14, 14];
    const edge = 14; // room for the shadow
    if (painted !== big) {
      painted = big;
      [panel.width, panel.height] = [Math.ceil((w + 2 * edge) * 2), Math.ceil((h + 2 * edge) * 2)];
      const c = panel.getContext('2d');
      c.scale(2, 2);
      instrumentPanel(c, edge, edge, w, h, big > 1.2 ? '' : 'FROM ABOVE');
    }
    ctx.drawImage(panel, x0 - edge, y0 - edge, panel.width / 2, panel.height / 2);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x0 + 4, y0 + 4, w - 8, h - 8);
    ctx.clip();
    ctx.translate(x0 + w / 2, y0 + h * 0.66);
    ctx.scale(s, s);
    const m = 14; // px per metre
    const R = turnRadius(set.steer);
    [-1, 1].forEach((side, i) => {
      const from = (side * AXLE.track) / 2;
      ctx.strokeStyle = i ? ORANGE : BLUE;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      for (let d = 0; d <= 6.001; d += 0.25) {
        const [x, y] = Number.isFinite(R) ? [R - (R - from) * Math.cos(d / R), (R - from) * Math.sin(d / R)] : [from, d];
        ctx.lineTo(x * m, -y * m);
      }
      ctx.stroke();
    });
    ctx.fillStyle = 'rgba(214,221,230,0.32)';
    ctx.strokeStyle = '#d6dde6';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(-0.9 * m, -3.55 * m, 1.8 * m, 4.4 * m, 7);
    ctx.fill();
    ctx.stroke();
    const tyre = (x, y, angle, colour) => {
      ctx.save();
      ctx.translate(x * m, y * m);
      ctx.rotate(angle);
      ctx.fillStyle = colour;
      ctx.fillRect(-2.5, -5.5, 5, 11);
      ctx.restore();
    };
    [-1, 1].forEach((side, i) => {
      const x = (side * AXLE.track) / 2;
      tyre(x, 0, 0, i ? ORANGE : BLUE);
      tyre(x, -AXLE.wb, set.steer ? Math.atan(AXLE.wb / (R - x)) : 0, '#fff0e0');
    });
    ctx.restore();
    const share = pathShare(set.steer);
    const size = big > 1.2 ? 12 : 12.5;
    label(`Left ${share[0].toFixed(2)} m`, x0 + 12, y0 + h - 12, BLUE, size, 'left');
    label(`Right ${share[1].toFixed(2)} m`, x0 + w - 12, y0 + h - 12, ORANGE, size, 'right');
  }

  function drawWords(feet) {
    feet.forEach((p, i) => {
      const [wheel, road] = [now.wheels[i], now.ground[i]];
      const does = !set.speed ? ['Not turning', '#fff0e0'] : !wheel ? ['STANDS STILL', '#ffd23f'] : !now.moves ? ['SPINS', '#ff8b7b']
        : Math.abs(wheel - road) > 1e-6 ? [wheel < road ? 'DRAGGED ALONG' : 'SLIPS', '#ff8b7b'] : ['ROLLS', '#7dffae'];
      const y = Math.min(H - 12, p.y + 16 * big);
      label(does[0], Math.max(75 * big, Math.min(W - 75 * big, p.x)), y, does[1], 15);
    });
  }

  refresh(100); // just after it is on the page, or a screen reader may miss the first words
  nameSliders(controls);
  return {
    step(dt) {
      const [l, r] = now.wheels;
      const ring = set.speed / 3.6;
      [l, r, ring].forEach((v, i) => { turned[i] += (v / AXLE.radius) * dt; });
      now.ground.forEach((v, i) => { rolled[i] += v * dt; });
      big = Math.max(1, Math.min(1.7, 640 / (canvas.clientWidth || W)));
      labBackdrop(ctx, W, H, 440, { wall: '#1b222d', floor: '#1d232c' });
      const feet = model.draw(ctx, VIEW, { x: 14, y: 150, w: W - 28, h: 318 }, { turned, rolled, gears: set.gears, roads: set.roads, hill: set.hill }, turning.turn) || drawFlat();
      drawMap();
      drawWords(feet);
      if (model.ready && !turning.turned && big === 1) dragHint(ctx, 90, 28);
    },
  };
}
