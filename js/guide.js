// The step-by-step guide: a card along the bottom that walks through every control in a lab.
// The real controls stay live. The card sees when a step has been done, and "Skip guide" is always there.
// Words and steps: guide-steps.js.
import { audio } from './audio.js?v=12';
import { keysDrive } from './settings-menu.js?v=2';
import { hands as h } from './help.js?v=13';
import { GUIDES } from './guide-steps.js?v=13';

const STORE = 'garage.guides'; // labs whose guide was finished or skipped, so it doesn't open by itself again
const seen = new Set();
try { JSON.parse(localStorage.getItem(STORE) || '[]').forEach((id) => seen.add(id)); } catch { /* no storage: ask again next visit */ }

/** opts: { button }. Returns { setGame(id | null), start() }. */
export function mountGuide({ button }) {
  let game = null;
  let at = -1; // step number, -1 = closed
  let step = null;
  let acted = false; // the step's event has happened
  let done = false;
  let fixing = false;
  let timer = 0;
  let byKeys = false; // the card's last button was pressed with the keyboard
  document.addEventListener('click', (e) => { byKeys = e.detail === 0; }, true);

  const card = document.createElement('section');
  card.className = 'guide';
  card.setAttribute('aria-label', 'Step-by-step guide');
  card.hidden = true;
  card.innerHTML = `
    <div class="guide-bar"><i></i></div>
    <div class="guide-main">
      <p class="guide-count"></p>
      <div class="guide-words">
        <div class="guide-do"></div>
        <p class="guide-yay"></p>
        <div class="guide-oops"><p></p><button type="button" class="retro-btn retro-btn-sm retro-btn-primary"></button></div>
      </div>
    </div>
    <div class="guide-btns">
      <button type="button" class="retro-btn guide-skip">Skip guide</button>
      <button type="button" class="retro-btn guide-back">Back</button>
      <button type="button" class="retro-btn guide-next">Next</button>
    </div>
    <p class="guide-say" role="status"></p>`;
  const ring = document.createElement('div');
  ring.className = 'guide-ring';
  ring.hidden = true;
  document.body.append(card, ring);

  const $ = (s) => card.querySelector(s);
  const skipBtn = $('.guide-skip');
  const backBtn = $('.guide-back');
  const nextBtn = $('.guide-next');
  const oops = $('.guide-oops');
  const steps = () => GUIDES[game].steps;
  const target = () => {
    const el = step?.at && h.$(step.at);
    return el ? el.closest('.control-group') || el : null;
  };

  // the page needs room to scroll its last controls clear of the card
  new ResizeObserver(() => document.documentElement.style.setProperty('--guide-h', `${card.offsetHeight}px`)).observe(card);

  function show(i) {
    at = i;
    step = steps()[i];
    acted = false;
    done = false;
    const note = step.enter?.(h);
    const list = step.list ? `<ol>${step.list.map((s) => `<li>${s}</li>`).join('')}</ol>` : '';
    // only ever our own words from guide-steps.js
    $('.guide-do').innerHTML = `<p>${step.text}${note ? ` <em>${note}</em>` : ''}</p>${list}`;
    $('.guide-yay').innerHTML = step.yay ? `<strong>★ ${step.cheer || 'You did it!'}</strong> ${step.yay}` : '';
    $('.guide-count').textContent = `Step ${i + 1} of ${steps().length}`;
    $('.guide-bar i').style.width = `${((i + 1) / steps().length) * 100}%`;
    $('.guide-say').textContent = `Step ${i + 1}. ${$('.guide-do').textContent}`;
    card.classList.remove('is-done', 'is-oops');
    const last = i === steps().length - 1;
    skipBtn.hidden = last;
    backBtn.hidden = i === 0;
    nextBtn.textContent = i === 0 ? 'Start' : last ? 'Finish' : 'Next';
    nextBtn.classList.toggle('retro-btn-primary', !waits());
    bringIntoView();
  }

  const waits = () => !!(step.did || step.hold || step.done);

  function finishStep() {
    done = true;
    step.onDone?.(h);
    card.classList.add('is-done');
    nextBtn.classList.add('retro-btn-primary');
    $('.guide-say').textContent = $('.guide-yay').textContent;
  }

  function go(i) {
    step.leave?.(h);
    audio.playClick();
    show(i);
  }

  function open() {
    if (!game) return;
    if (at >= 0) step.leave?.(h);
    card.hidden = false;
    document.body.classList.add('guide-open');
    clearInterval(timer);
    timer = setInterval(watch, 120);
    show(0);
    follow();
  }

  function close({ remember, tidy }) {
    if (at < 0) return;
    if (tidy) step.leave?.(h);
    const hadFocus = card.contains(document.activeElement);
    at = -1;
    step = null;
    clearInterval(timer);
    card.hidden = true;
    ring.hidden = true;
    document.body.classList.remove('guide-open');
    if (!remember) return;
    if (hadFocus && byKeys) button.focus(); // hiding the card would lose the keyboard's place
    seen.add(game);
    try { localStorage.setItem(STORE, JSON.stringify([...seen])); } catch { /* fine, it just opens again next time */ }
  }

  // ---- has the step been done? ----
  const mine = (e, sel) => e.isTrusted && e.target.closest?.(sel);
  for (const type of ['input', 'change', 'click', 'pointerdown', 'pointerup']) {
    document.addEventListener(type, (e) => {
      if (!step) return;
      const pressed = type === 'click' && e.detail === 0; // Enter or a screen reader, where a pointer would press or drag
      if ((step.did?.[0] === type || (pressed && step.did?.[0].startsWith('pointer'))) && mine(e, step.did[1])) acted = true;
      if (step.hold && (pressed || type === 'pointerdown') && mine(e, step.hold[0])) acted = true;
    }, true);
  }
  window.addEventListener('keydown', (e) => {
    if ((step?.keys || step?.hold) && (e.key.length > 1 || keysDrive()) && !e.target.closest?.('dialog, input[type="text"]') && (step.keys || step.hold[1]).includes(e.key.toLowerCase())) acted = true;
  }, true);

  function watch() {
    const trouble = GUIDES[game].trouble;
    const stuck = !!trouble && step.trouble !== false && trouble.spot(h);
    if (stuck && !card.classList.contains('is-oops')) {
      oops.querySelector('p').innerHTML = `<strong>${trouble.spotted}</strong> That happens to real drivers too.`;
      oops.querySelector('button').textContent = trouble.fix.label;
      $('.guide-say').textContent = oops.querySelector('p').textContent;
    }
    card.classList.toggle('is-oops', stuck);
    if (done || !waits()) return;
    const ready = !(step.did || step.hold) || acted;
    if (ready && (!step.done || step.done(h))) finishStep();
  }
  oops.querySelector('button').addEventListener('click', async () => {
    if (fixing) return;
    fixing = true;
    try { await GUIDES[game]?.trouble.fix.run(h); } finally { fixing = false; }
  });

  // ---- point at the real control ----
  function bringIntoView() {
    const el = target();
    if (!el) return;
    requestAnimationFrame(() => {
      const head = document.querySelector('.site-header').getBoundingClientRect();
      const top = Math.max(0, head.bottom) + 14;
      const bottom = card.getBoundingClientRect().top - 18;
      const r = el.getBoundingClientRect();
      if (r.top >= top && r.bottom <= bottom) return;
      // just above the card, so as much of the picture as possible stays in sight
      const by = r.height > bottom - top ? r.top - top : r.bottom - bottom;
      const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollBy({ top: by, behavior: calm ? 'instant' : 'smooth' });
    });
  }

  function follow() {
    if (at < 0) return;
    const el = target();
    ring.hidden = !el || done;
    if (!ring.hidden) {
      const r = el.getBoundingClientRect();
      Object.assign(ring.style, { left: `${r.left - 6}px`, top: `${r.top - 6}px`, width: `${r.width + 12}px`, height: `${r.height + 12}px` });
    }
    requestAnimationFrame(follow);
  }

  nextBtn.addEventListener('click', () => {
    if (at === steps().length - 1) { audio.playClick(); close({ remember: true, tidy: true }); } else go(at + 1);
  });
  backBtn.addEventListener('click', () => go(at - 1));
  skipBtn.addEventListener('click', () => { audio.playClick(); close({ remember: true, tidy: true }); });
  button.addEventListener('click', () => {
    audio.playClick();
    open();
    if (byKeys) nextBtn.focus({ preventScroll: true }); else button.blur();
  });

  return {
    /** Call after the lab is on the page. The guide opens by itself the first time. */
    setGame(id, { quiet = false } = {}) {
      const same = id && id === game;
      if (same && at >= 0 && !quiet) { show(at); return; } // the lab was started again: carry on from the same step
      close({ remember: false, tidy: false });
      game = id;
      button.hidden = !id;
      if (id && !seen.has(id) && !quiet) open();
    },
    start: open,
  };
}
