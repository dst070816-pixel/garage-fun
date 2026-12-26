import { audio } from '../audio.js?v=12';
import { crispContext, sideCarBody, sideWheel, instrumentPanel } from '../render-kit.js?v=2';
import { drawLcd } from '../gauges.js?v=1';
import { AEB, CAR, ROADS, aebDelay, axleLoads, bestSlip, brakeRun, grip, highwayCode, leastWarning, samplesCsv, speedAt, withDelay } from '../brake-physics.js?v=2';
import { writeSetup } from '../setup-link.js?v=2';
import { G } from '../aero-physics.js?v=1';
import { keysDrive } from '../settings-menu.js?v=2';
import { addTurning, lab3d, dragHint } from '../turning.js?v=2';

const [W, H] = [840, 480];
const PX = 46; // px per metre
const ART = PX / 78; // the shared side-view car is drawn at 78 px per metre, facing left
const [CAR_L, CAR_WB, CAR_R] = [162, 105, 26]; // half its length and half its wheelbase, and its wheel radius, in that drawing's px
const NOSE = 380; // where the front bumper stays on the screen
const AXLES = [(CAR_L - CAR_WB) / 78, (CAR_L + CAR_WB) / 78]; // metres behind the front bumper
const ROAD = { top: 262, tyres: 318, bottom: 366 };
const RUN_UP = 1.3; // seconds of driving before the line
const WAIT = [1.8, 4.5]; // seconds before the cone pops up: any time in between, so it is a surprise
const TOO_QUICK = 0.5; // seconds after Go!, or after braking, in which a second press is a slip of the finger
const ROOM = 60; // metres to the cone when the surprise is first switched on
const PATIENCE = 12; // seconds: a longer stop is played faster, and says so
const LOCKED = 0.9; // slip
const BALANCE = 84; // % at the front: just enough that the front wheels lock first on every road

const LOOK = {
  dry: { road: '#454952', edge: '#5d7a4c', line: '#f4efe2', mark: 'rgba(14,14,17,0.75)', puff: '225,225,230', sky: ['#41315f', '#c9676f', '#f6a566'] },
  wet: { road: '#2a303a', edge: '#3f5a45', line: '#cfd6de', mark: 'rgba(150,175,200,0.25)', puff: '170,200,230', sky: ['#2b3346', '#4d5b72', '#8392a5'] },
  snow: { road: '#d3dce6', edge: '#f2f6fa', line: '#aab8c8', mark: 'rgba(110,130,152,0.6)', puff: '255,255,255', sky: ['#5b6b8c', '#9db0ca', '#dfe8f1'] },
  ice: { road: '#a4cbe2', edge: '#e4f0f7', line: '#e9f6fd', mark: 'rgba(255,255,255,0.75)', puff: '235,248,255', sky: ['#3b4a78', '#7f9ac8', '#d4e6f5'] },
};

// who brakes: at the line by itself, or after a cone pops up
const WHO = { line: 'At the line', you: 'You press', tinker: 'Tinker presses', aeb: 'Robot helper' };
const THOUGHT = '#c9a2ff';

const mph = (kmh) => Math.round(kmh / 1.609344);
const metres = (m) => (m < 100 ? m.toFixed(1) : String(Math.round(m)));

/** setup: settings from a link (setup-link.js has checked them), or nothing for the usual start. */
export function mountBrakeLab(container, setup) {
  container.innerHTML = `
    <div class="game-shell">
      <div>
        <div class="canvas-frame">
          <canvas id="br-canvas" width="${W}" height="${H}" role="img"></canvas>
        </div>
        <p class="heard-only" id="br-alert" role="alert"></p>

        <div class="retro-panel drive-panel" style="align-items:center;">
          <button type="button" id="br-go" class="retro-btn retro-btn-primary" style="flex:1 0 150px; max-width:240px; min-height:60px; font-size:19px;">Go!</button>
          <p class="panel-note" id="br-note" role="status" style="flex:1000 1 220px; margin:0; font-size:17px;"></p>
        </div>

        <div class="telemetry-strip">
          <div class="stat-box">
            <div class="stat-label" id="br-dist-name">Braking Distance</div>
            <div class="stat-value" id="br-dist">-</div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Time to Stop</div>
            <div class="stat-value" id="br-time">-</div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Hardest Slowing</div>
            <div class="stat-value" id="br-g">-</div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Highway Code (thinking + braking)</div>
            <div class="stat-value" id="br-code"></div>
          </div>
        </div>

        <details class="more-panel" id="br-more">
          <summary>More numbers</summary>
          <p class="panel-note" id="br-when"></p>
          <canvas id="br-graph" width="560" height="300" role="img" aria-label="Graph of tyre grip against wheel slip for this road. Grip climbs quickly, peaks, then falls as the wheel locks. Two dots show the front and back tyres."></canvas>
          <p class="panel-note" style="margin-bottom:12px;">Bright line: this road. Faint lines: the other roads.</p>
          <dl class="fact-row">
            <div><dt>Front tyres</dt><dd id="br-front"></dd></div>
            <div><dt>Back tyres</dt><dd id="br-rear"></dd></div>
            <div><dt>Share of the load on the front</dt><dd id="br-share"></dd></div>
            <div><dt>Best grip on this road</dt><dd id="br-best"></dd></div>
          </dl>
          <div class="control-group">
            <div class="control-label">
              <span>Brake Balance (front)</span>
              <span class="control-val" id="val-brbal"></span>
            </div>
            <input id="sl-brbal" type="range" min="40" max="95" step="1" />
          </div>
          <h3 class="more-title">The sums, with your numbers</h3>
          <dl class="sums" id="br-sums"></dl>
          <h3 class="more-title">What this lab leaves out</h3>
          <ul class="more-list">
            <li>The robot helper: real ones combine several sensors, usually warn the driver first, and can miss things. They look mainly for vehicles and people, so many would ignore a cone. Ours always sees it, gives no warning, and pushes as hard as Brake Push says.</li>
            <li>Lifting off: while the driver thinks, our car keeps its speed.</li>
            <li>Cornering and spinning: the car only goes straight, even when the back wheels lock.</li>
            <li>Springs: the load shifts to the front at once. In a real car it takes a moment.</li>
            <li>Heat and wear: the brakes and tyres never get hot or tired.</li>
            <li>Tyre size and make: grip figures are typical values from MathWorks, and car figures are typical of a family hatchback.</li>
            <li>Load and grip: a real tyre gains a little less grip for each extra kilogram on it.</li>
            <li>Speed and grip: a real sliding tyre grips less at high speed, most of all in the wet.</li>
          </ul>
          <div class="btn-row">
            <button type="button" id="br-data" class="retro-btn retro-btn-sm">Download the data (CSV)</button>
            <button type="button" id="br-link" class="retro-btn retro-btn-sm">Copy a link to this setup</button>
          </div>
          <p class="panel-note" id="br-shared" role="status"></p>
          <input id="br-address" class="retro-select" type="text" readonly hidden aria-label="Link to this setup" />
        </details>
      </div>

      <aside class="retro-panel">
        <h2 class="panel-title">Stop before the cone</h2>

        <div class="control-group">
          <div class="control-label" id="br-who-name">Who brakes?</div>
          <div class="btn-grid" id="br-who" role="group" aria-labelledby="br-who-name">
            ${Object.entries(WHO).map(([id, name]) => `<button type="button" class="retro-btn retro-btn-sm" data-who="${id}">${name}</button>`).join('')}
          </div>
        </div>

        <div class="control-group" id="br-think-group">
          <div class="control-label">
            <span>Thinking Time</span>
            <span class="control-val" id="val-brthink"></span>
          </div>
          <input id="sl-brthink" type="range" min="50" max="300" step="10" />
        </div>

        <div class="control-group">
          <label class="control-label" for="br-road">Road</label>
          <select id="br-road" class="retro-select">
            ${Object.entries(ROADS).map(([id, r]) => `<option value="${id}">${r.name}</option>`).join('')}
          </select>
        </div>

        <div class="control-group">
          <div class="control-label">
            <span>Speed</span>
            <span class="control-val" id="val-brspeed"></span>
          </div>
          <input id="sl-brspeed" type="range" min="20" max="130" step="5" />
        </div>

        <div class="control-group">
          <div class="control-label">
            <span>Brake Push</span>
            <span class="control-val" id="val-brpush"></span>
          </div>
          <input id="sl-brpush" type="range" min="10" max="100" step="2" />
        </div>

        <div class="control-group">
          <div class="control-label">
            <span>Cone Distance</span>
            <span class="control-val" id="val-brcone"></span>
          </div>
          <input id="sl-brcone" type="range" min="5" max="400" step="5" />
        </div>

        <div class="control-group">
          <div class="control-label" id="br-abs-name">ABS (anti-lock brakes)</div>
          <div class="btn-grid" id="br-abs" role="group" aria-labelledby="br-abs-name">
            <button type="button" class="retro-btn retro-btn-sm" data-abs="on">On</button>
            <button type="button" class="retro-btn retro-btn-sm" data-abs="off">Off</button>
          </div>
        </div>

        <div class="info-note" id="br-surprise-note">
          The <strong>robot helper</strong> is only a backup. Real ones can miss things, so a driver must always look and leave room. Its real name is automatic emergency braking (AEB). Ours is a simple one, not any maker's own. Pressing a button is quicker than moving your foot in a real car, and here you know a cone is coming. So real drivers need longer than you do.
        </div>
        <div class="info-note" id="br-line-note">
          This car has very good tyres. It brakes as soon as it reaches the line. Real drivers need time to think first, so real cars go further. The <strong>Highway Code</strong> is the UK's book of road rules. Its number is thinking + braking on a dry road. On real roads, always leave more room.
        </div>
      </aside>
    </div>
  `;

  const $ = (sel) => container.querySelector(sel);
  const canvas = $('#br-canvas');
  const ctx = crispContext(canvas);
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const els = {
    go: $('#br-go'), note: $('#br-note'), dist: $('#br-dist'), time: $('#br-time'), g: $('#br-g'), code: $('#br-code'), road: $('#br-road'),
  };

  const set = { road: 'dry', speed: 80, push: 100, balance: BALANCE, cone: 35, abs: true, who: 'line', think: 150, ...setup };
  if (setup?.abs) set.abs = setup.abs === 'on';
  let hello = setup ? 'This setup came from a link. ' : '';
  let run = null; // the stop being shown, or the one just finished
  let last = null; // the stop before it: { distance, words }
  let phase = 'ready'; // 'ready' | 'going' | 'done'
  let clock = 0; // seconds since the car reached the line, or since the cone popped up; below 0 it is still driving up to it
  let shownAt = 0; // when the cone popped up, in real milliseconds: a slow device must not make anyone look quicker than they were
  let swallow = false; // this press of the button has braked, so the click that ends it must not do anything else
  let held = ''; // the key that braked, until it is let go
  let settled = 0; // real milliseconds; until then a press of the button is a second tap by accident
  let releasing = 0; // timer
  let saying = 0; // timer: while a slider moves, the words wait until it rests, so a screen reader is not flooded
  let late = false; // nobody pressed: the brakes went on at the cone
  let wait = RUN_UP; // seconds of driving before the line, or before the cone pops up
  let rate = 1; // how much faster than real life a very long stop is shown
  let puffs = [];
  let coneHit = null; // clock when the cone was hit
  let nod = 0; // how far the nose dips, radians
  let nextSqueal = 0;
  let nextFacts = 0; // when the written numbers are next worked out
  let absUntil = 0; // clock until which the ABS light stays on, so it does not flicker
  const surprise = () => set.who !== 'line';
  const popped = () => !surprise() || phase === 'done' || (phase === 'going' && clock >= 0); // can the cone be seen?
  const listening = () => phase === 'going' && set.who === 'you' && !run; // waiting for the player to brake
  const say = (text, wait = 0) => {
    clearTimeout(saying);
    if (wait) { saying = setTimeout(() => say(text), wait); return; }
    if (els.note.textContent !== text) els.note.textContent = text; // the same words again would be read out again
  };

  const seconds = (s) => `${s.toFixed(2).replace(/0$/, '')} s`;
  const who = (r) => (late ? 'nobody pressed in time' : { you: `you pressed after ${seconds(r.delay)}`, tinker: `Tinker pressed after ${seconds(r.delay)}`, aeb: `the robot helper braked after ${seconds(r.delay)}` }[set.who]);
  const words = (s) => `${ROADS[s.road].name.toLowerCase()}, ${s.speed} km/h, brakes at ${s.push}%, ABS ${s.abs ? 'on' : 'off'}${s.balance === BALANCE ? '' : `, ${s.balance}% of the braking at the front`}`;

  // ---- controls ----
  const show = () => {
    $('#val-brspeed').textContent = `${set.speed} km/h (${mph(set.speed)} mph)`;
    $('#val-brpush').textContent = `${set.push}%`;
    $('#val-brcone').textContent = `${set.cone} m`;
    $('#val-brbal').textContent = `${set.balance}% front, ${100 - set.balance}% back`;
    $('#val-brthink').textContent = seconds(set.think / 100);
    canvas.setAttribute('aria-label', surprise()
      ? 'A car driving on a straight road. A traffic cone pops up ahead by surprise. Below it, a ruler shows where the car stopped.'
      : 'A car braking on a straight road with a traffic cone ahead. Below it, a ruler shows where the car stopped.');
    $('#br-think-group').hidden = set.who !== 'tinker';
    $('#br-surprise-note').hidden = !surprise();
    $('#br-line-note').hidden = surprise();
    $('#br-dist-name').textContent = surprise() ? 'Before braking + braking' : 'Braking Distance';
    const code = highwayCode(set.speed);
    const [think, brake] = [Math.round(code.thinking), Math.round(code.braking)];
    els.code.textContent = `${think} + ${brake} = ${think + brake} m`;
    container.querySelectorAll('[data-abs]').forEach((b) => {
      const on = (b.dataset.abs === 'on') === set.abs;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', on);
    });
    container.querySelectorAll('[data-who]').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.who === set.who);
      b.setAttribute('aria-pressed', b.dataset.who === set.who);
    });
  };
  /** A changed setting puts the car back at the start, ready for the next go. */
  function change(key, value, wait = 0) {
    if (set[key] === value) return;
    remember();
    hello = '';
    if (key === 'who' && !surprise() !== (value === 'line')) {
      last = null; // measured from a different place, so not a fair comparison
      if (value !== 'line' && set.cone < ROOM) $('#sl-brcone').value = set.cone = ROOM; // room for thinking too
    }
    set[key] = value;
    ready(wait);
    show();
  }
  function ready(wait = 0) {
    phase = 'ready';
    run = null;
    rate = 1;
    $('#br-alert').textContent = '';
    $('#br-shared').textContent = '';
    $('#br-address').hidden = true;
    late = false;
    clock = -RUN_UP;
    puffs = [];
    coneHit = null;
    nod = 0;
    audio.updateWind(0);
    els.go.textContent = 'Go!';
    els.go.classList.remove('brake-now');
    nextFacts = 0;
    absUntil = -Infinity;
    const plan = {
      line: 'Will it stop before the cone? Press Go! to find out.',
      you: `A cone will pop up ${set.cone} m ahead. Press Go! When you see the cone, press BRAKE! as fast as you can.`,
      tinker: `A cone will pop up ${set.cone} m ahead. Tinker will brake after ${seconds(set.think / 100)} of thinking. Press Go!`,
      aeb: `A cone will pop up ${set.cone} m ahead. Can the robot helper stop in time? Press Go!`,
    }[set.who];
    say(`${hello}${plan}${last ? ` Last time it took ${metres(last.distance)} m (${last.words}).` : ''}`, wait);
    for (const el of [els.dist, els.time, els.g]) el.textContent = '-';
  }
  const remember = () => { if (phase === 'done') last = { distance: run.distance, words: run.words }; };

  for (const [id, key] of [['#sl-brspeed', 'speed'], ['#sl-brpush', 'push'], ['#sl-brcone', 'cone'], ['#sl-brbal', 'balance'], ['#sl-brthink', 'think']]) {
    $(id).value = set[key];
    $(id).addEventListener('input', (e) => change(key, Number(e.target.value), 500));
  }
  els.road.value = set.road;
  els.road.addEventListener('change', () => { change('road', els.road.value); audio.playClick(); });
  $('#br-abs').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-abs]');
    if (!btn) return;
    change('abs', btn.dataset.abs === 'on');
    audio.playClick();
  });

  $('#br-who').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-who]');
    if (!btn) return;
    change('who', btn.dataset.who);
    audio.playClick();
  });

  // The player's brake counts from the moment the button goes down, not when it is let go.
  function press(when) {
    if (clock < TOO_QUICK - wait) return;
    settled = performance.now() + TOO_QUICK * 1000;
    if (clock >= 0) {
      const took = Math.max(0, (when - shownAt) / 1000);
      late = took >= reach();
      brakeNow(Math.min(took, reach()));
      return;
    }
    ready();
    say('Too soon! There was no cone yet. Braking hard for nothing can surprise the driver behind you. Press Go! to try again.');
  }
  const reach = () => set.cone / (set.speed / 3.6); // seconds from the cone popping up to the car reaching it
  /** The press is over. Its click comes just after this, if it comes at all. */
  function released() {
    clearTimeout(releasing);
    releasing = setTimeout(() => { swallow = false; }, 400);
  }
  els.go.addEventListener('pointerdown', (e) => {
    clearTimeout(releasing);
    swallow = false;
    if (e.button || !listening()) return;
    swallow = true;
    press(e.timeStamp);
  });
  const onUp = () => { if (swallow) released(); };
  const onKeyUp = (e) => {
    if (e.key.toLowerCase() !== held) return;
    held = '';
    released();
  };
  const onBlur = () => { held = ''; swallow = false; };
  // Nobody can see the cone from another tab, so that try does not count.
  const onHidden = () => {
    if (!document.hidden || !listening()) return;
    ready();
    say('You looked away, so that try does not count. Press Go! to try again.');
  };
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  document.addEventListener('visibilitychange', onHidden);
  function onKey(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return; // a shortcut of the browser
    const mine = e.target === els.go;
    const key = e.key.toLowerCase();
    if (key === held) { e.preventDefault(); return; } // still holding the brake: it must not press the button again, or scroll the page
    if (mine && e.repeat && (key === ' ' || key === 'enter')) { e.preventDefault(); return; } // holding Go! presses it once
    if (mine) swallow = false;
    if (!listening()) return;
    const pushed = (mine && (key === ' ' || key === 'enter')) || (keysDrive() && [' ', 's', 'arrowdown'].includes(key) && (mine || !e.target.closest?.('button, a, input, select, summary, dialog')));
    if (!pushed) return;
    e.preventDefault();
    if (e.repeat) return;
    clearTimeout(releasing);
    held = key;
    swallow = mine;
    press(e.timeStamp);
  }
  window.addEventListener('keydown', onKey);

  els.go.addEventListener('click', () => {
    if (swallow) { swallow = false; return; }
    if (performance.now() < settled) return;
    if (listening()) { press(performance.now()); return; } // a screen reader or voice control: a click with no press before it
    audio.playClick();
    if (phase === 'going') { finish(); return; }
    remember();
    hello = '';
    ready();
    wait = surprise() ? WAIT[0] + Math.random() * (WAIT[1] - WAIT[0]) : RUN_UP;
    clock = -wait;
    phase = 'going';
    nextSqueal = 0;
    if (set.who === 'you') {
      els.go.textContent = 'Wait for it...'; // it becomes the brake when the cone pops up
      say('Watch the road...');
      return;
    }
    work({ line: null, tinker: set.think / 100, aeb: aebDelay(set.speed, set.cone) }[set.who]);
    els.go.textContent = 'Skip to the end';
    say(surprise() ? 'Watch the road...' : `The brakes go on at the yellow line.${faster()}`);
    if (calm) finish();
  });
  const faster = () => (rate > 1.05 ? ` This is a long stop, so it is shown ${rate.toFixed(1)} times faster than real life.` : '');

  function brakeNow(delay) {
    settled = performance.now() + TOO_QUICK * 1000;
    work(delay);
    clock = run.delay;
    els.go.textContent = 'Skip to the end';
    els.go.classList.remove('brake-now');
    if (calm) finish();
  }

  /** Works out the whole stop. delay = seconds from the cone popping up to the brakes, or null when they go on at the line. */
  function work(delay) {
    const { road, speed, push, balance, abs } = set;
    run = brakeRun({ road, speed, push: push / 100, balance: balance / 100, abs });
    rate = Math.max(1, run.time / PATIENCE);
    run = withDelay(run, delay || 0);
    run.hardest = run.samples.reduce((a, b) => (b.slowing > a.slowing ? b : a));
    run.words = `${delay === null ? '' : `${who(run)}, `}${words(set)}`;
    run.eased = run.samples.some((s) => s.easing.some(Boolean));
    run.locked = [0, 1].map((a) => run.samples.some((s) => s.v > 2 && s.slip[a] > LOCKED));
    const first = run.samples.find((s) => s.v > 2 && Math.max(...s.slip) > LOCKED);
    run.tailFirst = !!first && first.slip[1] > first.slip[0];
    run.sliding = slides(run.samples);
    let [turned, before] = [[0, 0], run.samples[0]];
    for (const s of run.samples) { // how far each wheel has rolled, in metres
      turned = turned.map((m, a) => m + ((s.wheel[a] + before.wheel[a]) / 2) * (s.t - before.t));
      s.turned = turned;
      before = s;
    }
  }

  /** Stretches of road where each axle's tyres slid: [[[from, to], ...], ...] in metres travelled. */
  function slides(samples) {
    return [0, 1].map((a) => {
      const out = [];
      for (const s of samples) {
        if (s.slip[a] < 0.3 || s.v < 0.2) { if (out.length && !out.at(-1).ended) out.at(-1).ended = true; continue; }
        if (!out.length || out.at(-1).ended) out.push([s.x, s.x]);
        out.at(-1)[1] = s.x;
      }
      return out;
    });
  }

  /** Why the robot helper hit the cone: a setting, its own rule, or the road itself. */
  function whyMissed() {
    const { road, speed, push, balance, abs, cone } = set;
    const stops = (better) => withDelay(brakeRun({ road, speed, push: push / 100, balance: balance / 100, abs, ...better }), run.delay).distance <= cone;
    const [, fix] = [[{ push: 1 }, 'A harder Brake Push'], [{ abs: true }, 'Switching ABS on'], [{ push: 1, abs: true }, 'A harder Brake Push with ABS on']].find(([better]) => stops(better)) || [];
    if (fix) return `${fix} would have stopped it in time.`;
    if (reach() - AEB.check > leastWarning(speed, road)) return `Ours waits until ${AEB.ttc} seconds are left, and that was too late here. Braking sooner could have stopped it, but then it might also brake hard for nothing.`;
    return 'No robot can beat too much speed or a slippery road.';
  }

  function finish() {
    phase = 'done';
    clock = run.time;
    if (coneHit === null && run.distance > set.cone) coneHit = clock - 5;
    audio.updateWind(0);
    const spare = set.cone - run.distance;
    const now = metres(run.distance);
    const parts = [spare >= 0 ? `★ Stopped ${metres(spare)} m before the cone!` : `Bonk! It needed ${metres(-spare)} m more.`];
    if (surprise()) {
      if (spare < 0) parts.push(`It was going ${Math.max(1, Math.round(speedAt(run, set.cone) * 3.6))} km/h at the cone.`);
      const by = who(run);
      parts.push(late ? 'Nobody pressed in time, so the brakes went on at the cone.' : `${by[0].toUpperCase()}${by.slice(1)}.`);
      parts.push(`The car went ${metres(run.rolled)} m before the brakes, then ${metres(run.distance - run.rolled)} m braking.`);
      if (set.who === 'you' && !late) parts.push('That was a finger on a button. In a real car you must also move your foot, and nobody tells you a cone is coming. So it takes longer.');
      if (set.who === 'aeb') parts.push(spare < 0 ? `${whyMissed()} The driver must look ahead, slow down and leave room.` : 'Ours always sees the cone. Real ones can miss things. It is only a backup, so the driver must always look.');
    } else parts.push(`It took ${now} m.`);
    if (run.locked.some(Boolean)) {
      parts.push(`The ${run.locked.every(Boolean) ? 'wheels' : run.locked[0] ? 'front wheels' : 'back wheels'} locked and slid${run.locked[0] ? ', so the driver could not steer' : ''}.`);
      if (run.tailFirst) parts.push('The back wheels went first: a real car could spin round.');
    }
    if (run.eased) parts.push('ABS was working: it kept the wheels turning.');
    if (last) {
      const less = last.distance - run.distance;
      parts.push(Math.abs(less) < 0.05 ? 'The same as last time.' : `That is ${metres(Math.abs(less))} m ${less > 0 ? 'shorter' : 'longer'} than last time (${last.words}).`);
    }
    say(parts.join(' '));
    nextFacts = 0;
    els.go.textContent = 'Go again';
    els.go.classList.remove('brake-now');
    els.dist.textContent = surprise() ? `${metres(run.rolled)} + ${metres(run.distance - run.rolled)} = ${now} m` : `${now} m`;
    els.time.textContent = `${run.time.toFixed(1)} s`;
    els.g.textContent = `${(Math.max(...run.samples.map((s) => s.slowing)) / G).toFixed(2)} g`;
  }

  const loads = axleLoads(CAR, 0, 0);
  const still = [loads.front, loads.rear]; // N on each axle when parked
  /** The car at this moment: the two nearest samples blended. */
  function moment() {
    if (!run || clock <= 0) {
      const v = set.speed / 3.6;
      const x = phase === 'ready' ? -5 : calm ? 0 : clock * v; // with less motion the car waits where the cone will pop up
      return { x, v: phase === 'ready' ? 0 : v, slowing: 0, slip: [0, 0], load: still, grip: [0, 0], turned: [x, x], easing: [false, false], braking: false };
    }
    const list = run.samples;
    const i = Math.min(list.length - 2, Math.floor(clock / 0.02));
    const [a, b] = [list[i], list[i + 1]];
    const k = Math.min(1, Math.max(0, (clock - a.t) / (b.t - a.t || 1)));
    const mix = (p, q) => p + (q - p) * k;
    return {
      x: mix(a.x, b.x), v: mix(a.v, b.v), slowing: mix(a.slowing, b.slowing), slip: a.slip.map((s, n) => mix(s, b.slip[n])), load: a.load, grip: a.grip,
      wheel: a.wheel, turned: a.turned.map((m, n) => mix(m, b.turned[n])), easing: a.easing, braking: clock >= run.delay,
    };
  }

  // ---- picture ----
  // The body never changes, so it is painted once. It faces left; the lab turns it round.
  const body = document.createElement('canvas');
  const BODY = { w: 460, h: 190, x: 240, y: 130 }; // room round the drawing, and where its middle sits
  {
    const sharp = 2;
    body.width = BODY.w * sharp;
    body.height = BODY.h * sharp;
    const c = body.getContext('2d');
    c.setTransform(sharp, 0, 0, sharp, BODY.x * sharp, BODY.y * sharp);
    sideCarBody(c, { profile: 'hatch', color: '#ffd23f', L: CAR_L, wb: CAR_WB, ar: 31, roofH: 92, splitter: 0, wing: false });
  }
  const screenX = (x, car) => NOSE + (x - car) * PX;

  function drawCar(noseX, m, alpha = 1) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(noseX - CAR_L * ART, ROAD.tyres);
    ctx.scale(-ART, ART);
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();
    ctx.ellipse(0, 1, CAR_L * 0.98, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.translate(0, -CAR_R - 8);
    ctx.rotate(-nod * (alpha === 1 ? 1 : 0)); // the front, on the left here, goes down
    ctx.drawImage(body, -BODY.x, -BODY.y, BODY.w, BODY.h);
    if (m?.braking && phase === 'going') { // brake light
      const g = ctx.createRadialGradient(CAR_L - 4, -26, 2, CAR_L - 4, -26, 34);
      g.addColorStop(0, 'rgba(255,60,40,0.95)');
      g.addColorStop(1, 'rgba(255,40,30,0)');
      ctx.fillStyle = g;
      ctx.fillRect(CAR_L - 40, -62, 76, 72);
    }
    ctx.restore();
    [-CAR_WB, CAR_WB].forEach((x, a) => {
      const rolled = m ? m.turned[a] : 0;
      sideWheel(ctx, x, -CAR_R, CAR_R, -rolled / CAR.radius);
    });
    ctx.restore();
  }

  /** The cone pops up too far away to see in the picture, so a big sign shows it until the brakes go on. */
  function drawWarning() {
    if (!surprise() || phase !== 'going' || clock < 0 || lineAt() !== null) return;
    const s = Math.max(1, Math.min(2, 640 / (canvas.clientWidth || W))); // bigger on a phone, from its top right corner
    ctx.save();
    ctx.translate(822 * (1 - s), 114 * (1 - s));
    ctx.scale(s, s);
    ctx.fillStyle = '#ffd23f';
    ctx.strokeStyle = '#2b2422';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.roundRect(530, 114, 292, 92, 16);
    ctx.fill();
    ctx.stroke();
    ctx.save();
    ctx.translate(582, 196);
    ctx.scale(1.7, 1.7);
    paintCone();
    ctx.restore();
    ctx.fillStyle = '#2b2422';
    ctx.textAlign = 'left';
    ctx.font = '700 44px "Space Grotesk", sans-serif';
    ctx.fillText('CONE!', 632, 160);
    ctx.font = '700 25px "Space Grotesk", sans-serif';
    ctx.fillText(`${set.cone} m ahead`, 634, 191);
    ctx.restore();
  }

  function drawCone(x) {
    const gone = flown();
    ctx.save();
    ctx.translate(x + gone * 260, ROAD.tyres + 6 - Math.max(0, gone * 240 - gone * gone * 330));
    ctx.rotate(Math.min(1.57, gone * 6));
    paintCone();
    ctx.restore();
  }
  function paintCone() {
    ctx.fillStyle = '#2b2422';
    ctx.fillRect(-15, -4, 30, 5);
    ctx.fillStyle = '#ff7a1a';
    ctx.beginPath();
    ctx.moveTo(-11, -4); ctx.lineTo(-3, -40); ctx.lineTo(3, -40); ctx.lineTo(11, -4);
    ctx.fill();
    ctx.fillStyle = '#fff6e4';
    ctx.beginPath();
    ctx.moveTo(-7.8, -18); ctx.lineTo(-5.6, -28); ctx.lineTo(5.6, -28); ctx.lineTo(7.8, -18);
    ctx.fill();
  }

  // On a phone the picture is shown much smaller, so its words are drawn bigger.
  let big = 1;
  function label(text, x, y, colour = '#fff', size = 13, align = 'center') {
    size *= big;
    ctx.font = `700 ${size}px "Space Grotesk", sans-serif`;
    ctx.textAlign = align;
    ctx.lineJoin = 'round';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(10,13,18,0.85)';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = colour;
    ctx.fillText(text, x, y);
  }

  // Sky, road and verge never move, so each road's are painted once.
  const scenes = {};
  function scenery(id) {
    if (scenes[id]) return scenes[id];
    const c = document.createElement('canvas');
    [c.width, c.height] = [W, H];
    paintScenery(c.getContext('2d'), id);
    return (scenes[id] = c);
  }
  function paintScenery(ctx, id) {
    const look = LOOK[id];
    const sky = ctx.createLinearGradient(0, 0, 0, ROAD.top);
    look.sky.forEach((c, i) => sky.addColorStop(i / 2, c));
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, ROAD.top);
    ctx.fillStyle = look.edge;
    ctx.fillRect(0, 246, W, ROAD.top - 246);
    ctx.fillRect(0, ROAD.bottom, W, H - ROAD.bottom);
    ctx.fillStyle = look.road;
    ctx.fillRect(0, ROAD.top, W, ROAD.bottom - ROAD.top);
    if (id === 'wet' || id === 'ice') { // the sky shines in it
      const g = ctx.createLinearGradient(0, ROAD.top, 0, ROAD.bottom);
      g.addColorStop(0, 'rgba(255,255,255,0.28)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, ROAD.top, W, ROAD.bottom - ROAD.top);
    }
  }

  function drawWorld(m) {
    const look = LOOK[set.road];
    ctx.drawImage(scenery(set.road), 0, 0);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, 246);
    ctx.clip();
    // hills far away move slowly, nearer ones faster
    for (const [far, height, base, colour] of [[0.03, 38, 196, 'rgba(60,40,80,0.45)'], [0.12, 26, 232, 'rgba(45,34,62,0.65)']]) {
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.moveTo(0, ROAD.top);
      for (let x = 0; x <= W; x += 12) {
        const at = x + m.x * PX * far;
        ctx.lineTo(x, base - height * (0.5 + 0.3 * Math.sin(at / 97) + 0.2 * Math.sin(at / 41)));
      }
      ctx.lineTo(W, ROAD.top);
      ctx.fill();
    }
    ctx.restore();
    const left = m.x - NOSE / PX;
    const right = left + W / PX;
    ctx.fillStyle = look.line;
    for (let x = Math.floor(left / 6) * 6; x < right; x += 6) ctx.fillRect(screenX(x, m.x), ROAD.top + 18, 2.4 * PX, 4);
    // a post every 10 metres
    for (let x = Math.max(surprise() ? -Infinity : 0, Math.ceil(left / 10) * 10); x < right + 1; x += 10) {
      const sx = screenX(x, m.x);
      ctx.fillStyle = '#e9e4d8';
      ctx.fillRect(sx - 2, 222, 4, 36);
      if (x > 0 && popped()) label(`${x} m`, sx, 216);
    }
    if (surprise() && popped()) { // the road covered before braking
      ctx.fillStyle = 'rgba(176,124,255,0.55)';
      const from = Math.max(-10, screenX(0, m.x));
      ctx.fillRect(from, ROAD.top + 26, Math.max(0, screenX(rolled(m), m.x) - from), ROAD.bottom - ROAD.top - 30);
      if (left < 1) label('CONE!', screenX(0, m.x), 216, THOUGHT);
    }
    const brakes = lineAt();
    if (brakes !== null && left < brakes + 1) { // the line where the brakes go on
      const sx = screenX(brakes, m.x);
      ctx.fillStyle = '#ffd23f';
      ctx.fillRect(sx - 4, ROAD.top, 8, ROAD.bottom - ROAD.top);
      label('BRAKE', sx, surprise() ? 200 : 216, '#ffd23f');
    }
    if (run) { // rubber left on the road
      ctx.fillStyle = look.mark;
      run.sliding.forEach((list, a) => list.forEach(([from, to]) => {
        const [x0, x1] = [screenX(from - AXLES[a], m.x), screenX(Math.min(to, m.x) - AXLES[a], m.x)];
        if (x1 > x0) ctx.fillRect(x0, ROAD.tyres - 2 + a * 3, x1 - x0, 3);
      }));
    }
  }

  /** Where the yellow line is, or null while nobody has braked yet. */
  function lineAt() {
    if (!surprise()) return 0;
    return run && popped() && clock >= run.delay ? run.rolled : null;
  }
  /** Metres covered since the cone popped up with the brakes still off. */
  const rolled = (m) => (surprise() && popped() ? Math.max(0, Math.min(m.x, run ? run.rolled : Infinity)) : 0);

  const softPuffs = {};
  function puffPicture(colour) { // a round cloud with soft edges, painted once for each colour
    if (softPuffs[colour]) return softPuffs[colour];
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const q = c.getContext('2d');
    const g = q.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, `rgba(${colour},0.9)`);
    g.addColorStop(0.5, `rgba(${colour},0.5)`);
    g.addColorStop(1, `rgba(${colour},0)`);
    q.fillStyle = g;
    q.fillRect(0, 0, 64, 64);
    return (softPuffs[colour] = c);
  }
  function drawPuffs(m, dt, at) {
    const soft = puffPicture(LOOK[set.road].puff);
    if (phase === 'going' && clock > 0) {
      m.slip.forEach((slip, a) => {
        const amount = set.road === 'wet' ? m.v / 40 : (slip > 0.15 ? slip : 0) * Math.min(1, m.v / 8);
        if (Math.random() < amount * dt * 60) puffs.push({ x: m.x - AXLES[a], side: -760 - Math.random() * 250, age: 0, size: 5 + Math.random() * 6 });
      });
    }
    puffs = puffs.filter((p) => (p.age += dt) < 0.9).slice(-90);
    for (const p of puffs) {
      const r = p.size + p.age * 26;
      const spot = at ? at(p.x - 0.15, 110 + p.age * 560, p.side) : { x: screenX(p.x, m.x) - 8, y: ROAD.tyres - 5 - p.age * 26, size: PX };
      if (!spot) continue;
      const half = (r * 1.5 * spot.size) / PX;
      ctx.globalAlpha = 0.5 * (1 - p.age / 0.9);
      ctx.drawImage(soft, spot.x - half, spot.y - half, half * 2, half * 2);
    }
    ctx.globalAlpha = 1;
  }

  /** The whole stop at a glance: line, car, cone, last time and the Highway Code. */
  const rulerPanel = document.createElement('canvas'); // painted once: its shadow and grid are slow to draw
  [rulerPanel.width, rulerPanel.height] = [W * 2, 124 * 2];
  {
    const c = rulerPanel.getContext('2d');
    c.scale(2, 2);
    instrumentPanel(c, 12, 16, W - 24, 92, '');
  }
  function drawRuler(m) {
    const [x0, x1, y] = [34, W - 44, 424];
    ctx.drawImage(rulerPanel, 0, 362, W, 124);
    ctx.fillStyle = '#aab4c3';
    ctx.font = `bold ${10 * big}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'left';
    if (big === 1) ctx.fillText('HOW FAR DID IT GO?', 20, 392);
    const { thinking, braking } = highwayCode(set.speed);
    const code = braking + (surprise() ? thinking : 0);
    const far = Math.max(set.cone, popped() ? m.x : 0, run && lineAt() !== null ? run.distance : 0, last?.distance || 0, code) * 1.06;
    const at = (d) => x0 + ((x1 - x0) * Math.max(0, d)) / far;
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(x0, y - 3, x1 - x0, 6);
    ctx.fillStyle = run && m.x > set.cone ? '#ff8b7b' : '#7dffae';
    if (phase !== 'ready') ctx.fillRect(x0, y - 5, at(m.x) - x0, 10);
    ctx.fillStyle = THOUGHT;
    ctx.fillRect(x0, y - 5, at(rolled(m)) - x0, 10);
    const tick = (d, colour, up) => { ctx.fillStyle = colour; ctx.fillRect(at(d) - 1.5, up ? y - 16 : y, 3, 16); };
    const wide = (text) => { ctx.font = `700 ${12 * big}px "Space Grotesk", sans-serif`; return ctx.measureText(text).width; };
    const within = (x, w) => Math.max(x0 - 10, Math.min(W - 24 - w, x));
    tick(set.cone, '#ff9a4d', true);
    const cone = `Cone ${set.cone} m`;
    const coneX = within(at(set.cone) + 8, wide(cone));
    label(cone, coneX, y - 10, '#ff9a4d', 12, 'left');
    const early = `Before braking ${metres(rolled(m))} m`;
    if (rolled(m) && x0 + wide(early) + 14 < coneX) label(early, x0, y - 10, THOUGHT, 12, 'left');
    // under the bar, side by side and never on top of each other
    const under = [{ d: code, text: `Highway Code ${surprise() ? 'thinking + braking' : 'braking'} ${Math.round(code)} m${big > 1.2 ? '' : ' (dry road)'}`, colour: '#b9c3f5' }];
    if (last) under.push({ d: last.distance, text: `Last time ${metres(last.distance)} m`, colour: '#ffe9a8' });
    under.sort((a, b) => a.d - b.d);
    for (const u of under) { tick(u.d, u.colour, false); u.w = wide(u.text); u.x = within(at(u.d) - u.w / 2, u.w); }
    if (under.length > 1) {
      const [a, b] = under;
      const over = a.x + a.w + 18 - b.x;
      if (over > 0) {
        a.x = within(a.x - over / 2, a.w);
        b.x = within(a.x + a.w + 18, b.w);
        a.x = Math.min(a.x, b.x - a.w - 18);
      }
    }
    for (const u of under) label(u.text, u.x, y + 17 + 13 * big, u.colour, 12, 'left');
  }

  function drawDash(m, at) {
    ctx.save();
    ctx.scale(big, big);
    ctx.fillStyle = 'rgba(12,15,22,0.72)'; // so the small labels stay readable on a bright sky
    ctx.beginPath();
    ctx.roundRect(10, 6, 338, 56, 10);
    ctx.fill();
    drawLcd(ctx, 18, 24, 118, 32, 'SPEED', `${Math.round((phase === 'ready' ? set.speed / 3.6 : m.v) * 3.6)} km/h`);
    drawLcd(ctx, 144, 24, 92, 32, 'SLOWING', `${(m.slowing / G).toFixed(2)} g`);
    if (phase === 'going' && m.easing.some(Boolean)) absUntil = clock + 0.5 * rate;
    const working = phase === 'going' && clock < absUntil;
    ctx.fillStyle = working ? '#ffb400' : 'rgba(40,46,58,0.9)';
    ctx.beginPath();
    ctx.roundRect(244, 24, 96, 32, 8);
    ctx.fill();
    ctx.font = '700 13px "Space Grotesk", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = working ? '#2a1c31' : '#c3ccd9';
    ctx.fillText(working ? 'ABS working' : set.abs ? 'ABS on' : 'ABS off', 292, 45);
    ctx.restore();
    if (phase === 'going' && m.braking) {
      m.slip.forEach((slip, a) => {
        const p = at ? at(m.x - AXLES[a], 0, -900) : { x: NOSE - AXLES[a] * PX, y: ROAD.tyres };
        const [text, colour] = slip > LOCKED ? ['LOCKED', '#ff8b7b'] : ['ROLLING', '#7dffae'];
        if (p) label(text, p.x, p.y + 12 + 12 * big, colour, 12);
      });
    }
    if (phase === 'going' && rate > 1.05 && run && clock >= run.delay) {
      if (big > 1.2) label(`${rate.toFixed(1)} times faster than real life`, W - 14, 84 * big, '#ffd23f', 13, 'right');
      else label(`Shown ${rate.toFixed(1)} times faster than real life`, W - 18, 36, '#ffd23f', 13, 'right');
    }
  }

  // ---- the same picture in 3D, if this device can ----
  const model = lab3d(() => import('../brake3d.js?v=2'));
  const VIEW = { x: 0, y: 0, w: W, h: 380 };
  const turning = {};
  addTurning(canvas, VIEW, turning, { ready: () => model.ready, yaw: [-60, 50], pitch: [-7, 45] });
  const none = [[], []];
  const flown = () => (coneHit === null ? 0 : Math.max(0, Math.min(0.72, clock - coneHit))); // it lands and stays there
  /** Returns the function that says where a place on the road is in the picture, or null: then the flat picture is drawn instead. */
  function draw3d(m) {
    const at = model.draw(ctx, VIEW, { x: 10, y: 70, w: W - 20, h: 296 }, {
      surprise: surprise(), lineAt: lineAt(), rolled: rolled(m), road: set.road, x: m.x, turned: m.turned, nod, braking: phase === 'going' && m.braking, hardest: m.slowing / G,
      coneAt: popped() ? set.cone : null, gone: flown(), last: last ? last.distance : null, sliding: run?.sliding || none,
    }, turning.turn);
    if (!at) return null;
    ctx.fillStyle = '#1b1420'; // behind the ruler
    ctx.fillRect(0, VIEW.h, W, H - VIEW.h);
    const sign = (d, up, text, colour) => { const p = at(d, up, 2525); if (p && p.x > -40 && p.x < W + 40) label(text, p.x, p.y, colour); };
    if (surprise() && popped()) {
      sign(0, 1500, 'CONE!', THOUGHT);
      if (lineAt() !== null) sign(lineAt(), 1500, 'BRAKE', '#ffd23f');
    }
    let before = null; // signs along the road, as long as there is room for them
    for (let d = Math.max(surprise() ? 10 : 0, Math.ceil((m.x - 12) / 10) * 10); popped() && d < m.x + 90; d += 10) {
      const p = at(d, 1150, 2525);
      if (!p || p.x < -40 || p.x > W + 40 || p.y > VIEW.h - 20 || (p.x > at.car.left - 20 && p.x < at.car.right + 10 && p.y > at.car.top - 14) || (before && Math.abs(p.x - before.x) < 52 * big)) continue;
      before = p;
      if (d) label(`${d} m`, p.x, p.y); else label('BRAKE', p.x, p.y, '#ffd23f');
    }
    return at;
  }

  // ---- "More numbers": the same stop, for engineers ----
  const more = $('#br-more');
  const graph = $('#br-graph');
  const g2 = crispContext(graph);
  more.addEventListener('toggle', () => { nextFacts = 0; });

  const bests = Object.fromEntries(Object.entries(ROADS).map(([id, r]) => [id, bestSlip(r)]));
  function drawGraph(m) {
    const zoom = Math.max(1, Math.min(1.35, 480 / (graph.clientWidth || 480)));
    const [w, h, x0, y0, x1, y1] = [560, 300, 52, 252, 540, 24];
    const X = (slip) => x0 + (x1 - x0) * slip;
    const Y = (mu) => y0 + ((y1 - y0) * mu) / 1.1;
    const say = (text, x, y, colour = '#c9c2d4', align = 'center', size = 14) => {
      g2.font = `600 ${size * zoom}px "Space Grotesk", sans-serif`;
      g2.textAlign = align;
      g2.fillStyle = colour;
      g2.fillText(text, x, y);
    };
    g2.clearRect(0, 0, w, h);
    g2.lineWidth = 1;
    g2.strokeStyle = 'rgba(255,240,224,0.16)';
    for (const mu of [0, 0.25, 0.5, 0.75, 1]) {
      g2.beginPath(); g2.moveTo(x0, Y(mu)); g2.lineTo(x1, Y(mu)); g2.stroke();
      say(mu, x0 - 8, Y(mu) + 5, undefined, 'right');
    }
    for (const slip of [0, 0.25, 0.5, 0.75, 1]) say(`${slip * 100}%`, X(slip), y0 + 20);
    say('rolling', X(0), y0 + 38, '#c9c2d4', 'left', 13);
    say('Wheel slip', X(0.5), y0 + 40, '#fff0e0');
    say('locked', X(1), y0 + 38, '#c9c2d4', 'right', 13);
    say('Grip (friction coefficient)', x0 + 6, 16, '#fff0e0', 'left');
    const curve = (road, colour, width) => {
      g2.strokeStyle = colour;
      g2.lineWidth = width;
      g2.beginPath();
      for (let s = 0; s <= 1.0001; s += 0.01) g2.lineTo(X(s), Y(grip(road, s)));
      g2.stroke();
    };
    for (const [id, road] of Object.entries(ROADS)) if (id !== set.road) curve(road, 'rgba(255,240,224,0.22)', 1.5);
    const road = ROADS[set.road];
    curve(road, '#ffc793', 3);
    const best = bests[set.road];
    g2.setLineDash([5, 5]);
    g2.strokeStyle = '#7dffae';
    g2.lineWidth = 1.5;
    g2.beginPath(); g2.moveTo(X(best.slip), Y(best.grip)); g2.lineTo(X(best.slip), y0); g2.stroke();
    g2.setLineDash([]);
    // on the low, crowded curves of snow and ice there is free room above; on dry and wet there is some below
    say(`Best grip ${best.grip.toFixed(2)} at ${Math.round(best.slip * 100)}% slip`, X(best.slip) + 8, best.grip > 0.5 ? y0 - 10 : Y(best.grip) - 16, '#7dffae', 'left');
    [['Front', '#ffd23f', 8], ['Back', '#a9b4f0', 5]].forEach(([name, colour, r], a) => {
      g2.fillStyle = colour;
      g2.strokeStyle = '#2a1c31';
      g2.lineWidth = 2;
      g2.beginPath(); g2.arc(X(m.slip[a]), Y(grip(road, m.slip[a])), r, 0, Math.PI * 2); g2.fill(); g2.stroke();
      g2.beginPath(); g2.arc(x1 - 112 * zoom + a * 64 * zoom, 12, r, 0, Math.PI * 2); g2.fill();
      say(name, x1 - 100 * zoom + a * 64 * zoom, 17, colour, 'left');
    });
  }

  function facts(m) {
    const kN = (n) => `${(n / 1000).toFixed(2)} kN`;
    $('#br-when').textContent = { ready: 'Press Go! to fill this in.', going: 'Right now, as the car moves.', done: 'At the hardest moment of this stop.' }[phase];
    ['#br-front', '#br-rear'].forEach((id, a) => { $(id).textContent = `${Math.round(m.slip[a] * 100)}% slip, grip ${m.grip[a].toFixed(2)}, load ${kN(m.load[a])}`; });
    const share = Math.round((m.load[0] / (m.load[0] + m.load[1])) * 100);
    $('#br-share').textContent = phase === 'ready' ? `${share}% (parked)` : `${share}%. The best brake balance is the same`;
    const v = set.speed / 3.6;
    const road = ROADS[set.road];
    const best = bests[set.road];
    $('#br-best').textContent = `${best.grip.toFixed(2)} at ${Math.round(best.slip * 100)}% slip`;
    const num = (n) => Math.round(n).toLocaleString('en-GB');
    const sums = [
      ['Slip', 'slip = 1 - wheel speed / car speed',
        m.wheel && m.v > 0.3 ? `front: 1 - ${m.wheel[0].toFixed(1)} / ${m.v.toFixed(1)} = ${(m.slip[0] * 100).toFixed(0)}%` : 'press Go! first'],
      ['Grip (Magic Formula)', 'grip = D sin(C atan(Bs - E(Bs - atan(Bs)))), s = slip', `B = ${road.B}, C = ${road.C}, D = ${road.D}, E = ${road.E}`],
      ['Load that shifts to the front', 'mass x slowing x height / wheelbase',
        `${num(CAR.mass)} x ${m.slowing.toFixed(2)} x ${CAR.h} / ${CAR.wb} = ${num((CAR.mass * m.slowing * CAR.h) / CAR.wb)} N`],
      ['Moving energy at the line', '1/2 x mass x speed²', `1/2 x ${num(CAR.mass)} x ${v.toFixed(2)}² = ${num((CAR.mass * v * v) / 2000)} kJ (the turning wheels add a little)`],
      ['Shortest stop from tyres alone (air helps too, so a long stop can beat it)', 'speed² / (2 x best grip x g)', `${v.toFixed(2)}² / (2 x ${best.grip.toFixed(2)} x ${G}) = ${metres((v * v) / (2 * best.grip * G))} m${phase === 'done' ? `. This stop: ${metres(run.distance - run.rolled)} m` : ''}`],
    ];
    if (surprise()) {
      const delay = run && lineAt() !== null ? run.delay : null;
      sums.unshift(
        ['Distance before braking', 'speed x time before the brakes', delay === null ? 'press Go! first' : `${v.toFixed(2)} x ${delay.toFixed(2)} = ${metres(run.rolled)} m`],
        ['Time to collision (TTC) when the cone pops up', 'gap / closing speed', `${set.cone} / ${v.toFixed(2)} = ${(set.cone / v).toFixed(2)} s`],
        ['Least warning from tyres alone, with no thinking', 'speed / (2 x best grip x g)', `${v.toFixed(2)} / (2 x ${best.grip.toFixed(2)} x ${G}) = ${leastWarning(set.speed, set.road).toFixed(2)} s`],
        ['When the robot helper brakes', `once TTC is ${AEB.ttc} s, after at least ${AEB.check} s of checking (our own numbers)`,
          `the larger of ${AEB.check} and ${(set.cone / v).toFixed(2)} - ${AEB.ttc} = ${aebDelay(set.speed, set.cone).toFixed(2)} s. Braking earlier would mean more false alarms`],
      );
    }
    $('#br-sums').innerHTML = sums.map(([name, sum, now]) => `<div><dt>${name}</dt><dd>${sum}<br><strong>${now}</strong></dd></div>`).join(''); // our own words and numbers only
  }

  function engineer(m, now) {
    if (!more.open) return;
    const at = phase === 'done' ? run.hardest : m;
    if (phase === 'going' || now >= nextFacts) drawGraph(at);
    if (now < nextFacts) return;
    nextFacts = phase === 'going' ? now + 200 : Infinity; // still words can be read and copied
    facts(at);
  }

  const setupWords = () => ({ ...set, abs: set.abs ? 'on' : 'off' });
  $('#br-data').addEventListener('click', () => {
    audio.playClick();
    if (phase !== 'done') { $('#br-shared').textContent = 'Press Go! and let the car stop first, then there is data to download.'; return; }
    const url = URL.createObjectURL(new Blob([samplesCsv(run.samples)], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `brake-lab-${set.road}-${set.speed}kmh-push${set.push}-front${set.balance}-abs-${setupWords().abs}${surprise() ? `-${set.who}` : ''}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    $('#br-shared').textContent = `Saved as ${a.download}. Open it with any spreadsheet.`;
  });
  $('#br-link').addEventListener('click', async () => {
    audio.playClick();
    const address = window.location.origin + window.location.pathname + writeSetup('brake-lab', setupWords());
    try {
      await navigator.clipboard.writeText(address);
      $('#br-shared').textContent = 'Link copied. It holds only the settings of this lab.';
    } catch { // not every browser allows it: show the link instead
      const box = $('#br-address');
      box.value = address;
      box.hidden = false;
      box.focus();
      box.select();
      $('#br-shared').textContent = 'Copy this link. It holds only the settings of this lab.';
    }
  });

  function sounds(m) {
    if (phase !== 'going') return;
    audio.updateWind(m.v * 3.6);
    const hard = set.road === 'dry' || set.road === 'wet';
    const slip = Math.max(...m.slip);
    if (clock > nextSqueal && m.braking && m.v > 1.5) {
      if (slip > 0.15 && hard) audio.playTireSkid(slip * (set.road === 'dry' ? 2.4 : 0.65)); // loud enough to hear over the wind
      if (m.easing.some(Boolean)) audio.playAbsPulse(); // the pedal buzzing under your foot
      nextSqueal = clock + 0.11 * rate;
    }
  }

  let before = performance.now();
  let rafId = 0;
  function frame(now) {
    const dt = Math.min(0.05, (now - before) / 1000);
    before = now;
    if (phase === 'going') {
      const was = clock;
      if (listening() && was >= 0) clock = Math.max(was, (now - shownAt) / 1000); // real time: this is what the player's press is measured against
      else clock += dt * (run && clock >= run.delay ? rate : 1);
      if (surprise() && was < 0 && clock >= 0) {
        clock = 0; // the cone is first seen in this very picture
        shownAt = performance.now();
        audio.playPop();
        $('#br-alert').textContent = 'Cone!';
        if (set.who === 'you') {
          els.go.textContent = 'BRAKE!';
          els.go.classList.add('brake-now');
        }
        say({ you: 'Cone! BRAKE!', tinker: 'Cone! Tinker is thinking...', aeb: 'Cone! The robot helper is checking...' }[set.who]);
      }
      if (listening() && clock >= reach()) {
        late = true;
        brakeNow(reach());
      }
      if (surprise() && run && phase === 'going' && clock >= run.delay) say(`The brakes are on!${faster()}`);
      if (run && phase === 'going' && clock >= run.time) finish();
    } else if (phase === 'done') clock += dt; // a cone that was hit still has to land
    const m = phase === 'done' ? { ...run.samples.at(-1), braking: true } : moment();
    if (phase === 'going' && coneHit === null && m.x > set.cone) {
      coneHit = clock;
      audio.playThud(1);
    }
    nod += ((m.slowing / G) * 0.035 - nod) * Math.min(1, dt * 9);

    big = Math.max(1, Math.min(1.7, 640 / (canvas.clientWidth || W)));
    const at = draw3d(m);
    if (!at) {
      drawWorld(m);
      if (last) drawCar(screenX(last.distance, m.x), null, 0.28);
      if (popped()) drawCone(screenX(set.cone, m.x));
      drawCar(NOSE, m);
    }
    drawPuffs(m, dt, at);
    drawDash(m, at);
    drawWarning();
    if (at && !turning.turned && phase !== 'going' && big === 1) dragHint(ctx, W - 90, 22);
    drawRuler(m);
    engineer(m, now);
    sounds(m);
    rafId = requestAnimationFrame(frame);
  }

  show();
  ready();
  rafId = requestAnimationFrame(frame);
  return () => {
    cancelAnimationFrame(rafId);
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onUp);
    window.removeEventListener('blur', onBlur);
    document.removeEventListener('visibilitychange', onHidden);
    clearTimeout(saying);
    clearTimeout(releasing);
    audio.stopWind();
  };
}
