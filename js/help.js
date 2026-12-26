// The Help button in the header: a window for when something is stuck or puzzling.
// It looks at the page first and puts any problem it can see at the top. Words and fixes: help-topics.js.
import { audio } from './audio.js?v=12';
import { revealSetting } from './settings-menu.js?v=2';
import { HELP } from './help-topics.js?v=12';

const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));

const $ = (sel) => document.querySelector(sel);
/** Works the real controls. The guide (guide.js) uses it too. */
export const hands = {
  $,
  wait,
  press: (sel) => $(sel)?.click(),
  slide(sel, value) {
    const el = $(sel);
    if (!el) return;
    el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  },
  pick(sel, value) {
    const el = $(sel);
    if (!el) return;
    el.value = value;
    el.dispatchEvent(new Event('change', { bubbles: true }));
  },
};

/** opts: { button, restartLab(), restartSite(), askTinker(), startGuide() }. Returns { setGame(id | null) }. */
export function mountHelp({ button, restartLab, restartSite, askTinker, startGuide }) {
  let game = 'hub';
  let byKeys = false; // Help was opened with the keyboard, so keep the keyboard's place

  const box = document.createElement('dialog');
  box.className = 'help-box';
  box.setAttribute('aria-labelledby', 'help-title');
  box.innerHTML = `
    <header class="help-head">
      <button type="button" class="head-btn help-back" hidden>Back</button>
      <h2 id="help-title" tabindex="-1"></h2>
      <button type="button" class="help-close" aria-label="Close help">✕</button>
    </header>
    <div class="help-body"></div>`;
  document.body.appendChild(box);
  const title = box.querySelector('h2');
  const back = box.querySelector('.help-back');
  const body = box.querySelector('.help-body');

  const h = {
    ...hands,
    restartLab,
    restartSite() { box.close(); restartSite(); },
    askTinker() { box.close(); askTinker(); },
    startGuide() { box.close(); startGuide(); },
  };

  const topics = () => HELP[game] || HELP.hub;
  const make = (tag, cls, html = '') => {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    el.innerHTML = html; // only ever our own words from help-topics.js
    return el;
  };
  const btn = (cls, html, onClick) => {
    const el = make('button', cls, html);
    el.type = 'button';
    el.addEventListener('click', onClick);
    return el;
  };
  const isHere = (t) => { try { return !!t.spot?.(h); } catch { return false; } };

  function page(heading, onList, ...content) {
    title.textContent = heading;
    back.hidden = onList;
    body.replaceChildren(...content);
    body.scrollTop = 0;
    title.focus({ preventScroll: true });
  }

  function showList() {
    const all = topics();
    const found = all.filter(isHere);
    const parts = [];
    if (found.length) {
      const seen = make('div', 'help-found');
      for (const t of found) {
        const row = make('div', 'help-found-row', `<p><strong>${t.spotted}</strong></p>`);
        row.append(btn('retro-btn retro-btn-primary', t.fix.label, () => runFix(t)));
        seen.append(row);
      }
      parts.push(seen);
    }
    const list = make('div', 'help-list');
    list.append(...all.filter((t) => !found.includes(t)).map((t) => btn('help-topic', t.q, () => showTopic(t))));
    parts.push(list);
    page('What do you need help with?', true, ...parts);
  }

  function showTopic(t) {
    const steps = make('ol', 'help-steps', t.steps.map((s) => `<li>${s}</li>`).join(''));
    const row = make('div', 'btn-row');
    if (t.fix) row.append(btn('retro-btn retro-btn-primary', t.fix.label, () => runFix(t)));
    if (t.show && $(t.show) && !$(t.show).closest('[data-view][hidden]')) row.append(btn('retro-btn', 'Show me where', () => pointAt(t.show)));
    page(t.q, false, steps, row, more(t));
  }

  function more(t) {
    const next = topics().filter((o) => t.links?.includes(o.id));
    const stuck = topics().find((o) => o.id === 'stuck');
    if (t !== stuck) next.push({ ...stuck, q: "That didn't help" });
    const list = make('div', 'help-list help-more');
    list.append(...next.map((o) => btn('help-topic', o.q, () => showTopic(o.id === 'stuck' ? stuck : o))));
    return list;
  }

  async function runFix(t) {
    body.querySelectorAll('button').forEach((b) => { b.disabled = true; });
    await t.fix.run(h);
    if (!box.open) return;
    const row = make('div', 'btn-row');
    row.append(btn('retro-btn retro-btn-primary', game === 'hub' ? 'Back to the garage' : 'Back to the lab', () => box.close()));
    page('Done!', false, make('p', 'help-done', t.fix.done), row, more(t));
  }

  /** Close the window and put a glowing ring round the real button or slider. */
  function pointAt(sel) {
    box.close();
    const el = $(sel);
    if (!el) return;
    revealSetting(el);
    if (byKeys) (el.matches('button, input, select, summary') ? el : el.querySelector('button, input, select'))?.focus({ preventScroll: true });
    const target = el.closest('.control-group') || el;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    target.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' });
    document.querySelector('.help-ring')?.remove();
    const ring = make('div', 'help-ring');
    document.body.append(ring);
    const until = performance.now() + 5000;
    const follow = () => { // the page may still be scrolling
      if (performance.now() > until || !target.isConnected || box.open) { ring.remove(); return; }
      const r = target.getBoundingClientRect();
      Object.assign(ring.style, { left: `${r.left - 8}px`, top: `${r.top - 8}px`, width: `${r.width + 16}px`, height: `${r.height + 16}px` });
      requestAnimationFrame(follow);
    };
    follow();
  }

  button.addEventListener('click', (e) => {
    byKeys = e.detail === 0;
    audio.playClick();
    showList();
    box.showModal();
    title.focus({ preventScroll: true });
  });
  back.addEventListener('click', showList);
  box.querySelector('.help-close').addEventListener('click', () => box.close());
  box.addEventListener('click', (e) => { if (e.target === box) box.close(); }); // a tap outside the window
  // the game must not hear these keys; it still hears keyup, so no pedal gets stuck down
  box.addEventListener('keydown', (e) => e.stopPropagation());
  // after a click SPACE is the clutch again, so it must not press Help
  box.addEventListener('close', () => { if (!byKeys) button.blur(); });

  return { setGame(id) { game = id || 'hub'; } };
}
