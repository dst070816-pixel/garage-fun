// Tinker: the gear in the corner. This file is only the button and the chat window.
// What he says comes from the "brain" in tinker-answers.js.
import { audio } from './audio.js?v=12';
import { createBuiltInBrain } from './tinker-answers.js?v=12';

function gearPath(teeth, rOut, rIn) {
  const step = (Math.PI * 2) / teeth;
  const p = (r, a) => `${(50 + r * Math.cos(a)).toFixed(2)} ${(50 + r * Math.sin(a)).toFixed(2)}`;
  let d = '';
  for (let i = 0; i < teeth; i++) {
    const a = i * step - Math.PI / 2;
    d += `${i ? 'L' : 'M'}${p(rIn, a - step * 0.3)} L${p(rOut, a - step * 0.17)} L${p(rOut, a + step * 0.17)} L${p(rIn, a + step * 0.3)} `;
    d += `A${rIn} ${rIn} 0 0 1 ${p(rIn, a + step * 0.7)} `;
  }
  return `${d}Z`;
}

let gearCount = 0;
// machined steel cog with a brass ring; the teeth turn, the face stays upright
function gearSvg() {
  const n = `tnk${gearCount++}`;
  return `<svg class="tinker-gear" viewBox="0 0 100 100" aria-hidden="true">
    <defs>
      <linearGradient id="${n}s" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f7f9fc"/><stop offset=".4" stop-color="#b3bcc7"/><stop offset=".7" stop-color="#7d8793"/><stop offset="1" stop-color="#4a525d"/></linearGradient>
      <linearGradient id="${n}b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff1b0"/><stop offset=".5" stop-color="#d6a632"/><stop offset="1" stop-color="#7a5510"/></linearGradient>
      <radialGradient id="${n}f" cx="40%" cy="30%" r="80%"><stop offset="0" stop-color="#3a4454"/><stop offset="1" stop-color="#10151d"/></radialGradient>
    </defs>
    <g class="tinker-teeth"><path d="${gearPath(10, 48, 38)}" fill="url(#${n}s)" stroke="#16161a" stroke-width="2.5" stroke-linejoin="round"/></g>
    <circle cx="50" cy="50" r="31" fill="url(#${n}b)" stroke="#16161a" stroke-width="1.5"/>
    <circle cx="50" cy="50" r="26" fill="url(#${n}f)" stroke="#16161a" stroke-width="1.5"/>
    <g class="tinker-eyes"><ellipse cx="41" cy="47" rx="5" ry="6.5" fill="#fff6cf"/><ellipse cx="59" cy="47" rx="5" ry="6.5" fill="#fff6cf"/><circle cx="42" cy="48" r="2.6" fill="#10151d"/><circle cx="60" cy="48" r="2.6" fill="#10151d"/></g>
    <path d="M41 60 Q50 67 59 60" fill="none" stroke="#fff6cf" stroke-width="3" stroke-linecap="round"/>
  </svg>`;
}

export function mountTinker({ gameContainer, brain = createBuiltInBrain() }) {
  const ctx = { game: 'hub', pick: null };
  let lastId = null;
  let busy = 0; // bumps on every question or room change, so a late answer is dropped

  const root = document.createElement('div');
  root.className = 'tinker';
  root.innerHTML = `
    <section class="tinker-panel" id="tinker-panel" role="dialog" aria-label="Chat with Tinker" hidden>
      <header class="tinker-head">${gearSvg()}<h2>Tinker</h2><button type="button" class="tinker-close" aria-label="Close Tinker">✕</button></header>
      <div class="tinker-log" role="log" aria-live="polite" tabindex="0" aria-label="Chat"></div>
      <div class="tinker-ask">
        <div class="tinker-chips" role="group" aria-label="Questions you can ask"></div>
        <form class="tinker-form"><input type="text" maxlength="120" autocomplete="off" placeholder="Type a question" aria-label="Type a question for Tinker" /><button type="submit">Ask</button></form>
      </div>
    </section>
    <button type="button" class="tinker-btn" aria-expanded="false" aria-controls="tinker-panel" aria-label="Ask Tinker about cars">${gearSvg()}<span>Ask Tinker</span></button>`;
  document.body.appendChild(root);

  const $ = (s) => root.querySelector(s);
  const panel = $('.tinker-panel');
  const log = $('.tinker-log');
  const chips = $('.tinker-chips');
  const input = $('.tinker-form input');
  const openBtn = $('.tinker-btn');

  const add = (cls, text) => {
    const el = document.createElement('div');
    el.className = `tinker-msg ${cls}`;
    const p = document.createElement('p');
    p.textContent = text;
    el.appendChild(p);
    log.appendChild(el);
    return el;
  };
  const button = (label, onClick) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.addEventListener('click', onClick);
    return b;
  };

  function renderChips() {
    chips.replaceChildren(...brain.suggest(ctx).map((s) => button(s.question, () => ask({ id: s.id }, s.question))));
    chips.scrollLeft = 0;
  }

  function greet() {
    busy++;
    lastId = null;
    root.classList.remove('is-thinking');
    log.replaceChildren();
    add('from-tinker', brain.hello(ctx));
    renderChips();
  }

  async function ask(question, shown) {
    const turn = ++busy;
    audio.playClick();
    log.querySelector('.is-waiting')?.remove();
    const mine = add('from-kid', shown);
    const wait = add('from-tinker is-waiting', 'Hmm...');
    log.scrollTop = log.scrollHeight;
    root.classList.add('is-thinking');
    let r;
    try {
      [r] = await Promise.all([brain.ask({ ...question, lastId, ctx: { ...ctx } }), new Promise((ok) => setTimeout(ok, 450))]);
    } catch (err) {
      console.warn('tinker', err);
      r = { text: 'Oops, my teeth slipped! Try asking me again.' };
    }
    if (turn !== busy) return;
    root.classList.remove('is-thinking');
    wait.remove();
    const el = add('from-tinker', r.text);
    if (r.tryIt) {
      const t = document.createElement('p');
      t.className = 'tinker-try';
      const b = document.createElement('strong');
      b.textContent = 'Try it: ';
      t.append(b, r.tryIt);
      el.appendChild(t);
    }
    if (r.id) {
      lastId = r.id;
      const row = document.createElement('div');
      row.className = 'tinker-levels';
      if (r.canSimplify) row.appendChild(button('Make it simpler', () => ask({ id: r.id, level: 'simple' }, 'Make it simpler')));
      if (r.canExpand) row.appendChild(button('Tell me more', () => ask({ id: r.id, level: 'more' }, 'Tell me more')));
      el.appendChild(row);
    }
    // keep the start of the answer in view, even when it is a long one
    log.scrollTop = mine.offsetTop - 8;
  }

  function setOpen(open) {
    panel.hidden = !open;
    openBtn.setAttribute('aria-expanded', String(open));
    document.body.classList.toggle('tinker-open', open);
    audio.playClick();
    (open ? $('.tinker-close') : openBtn).focus({ preventScroll: true });
  }

  openBtn.addEventListener('click', () => setOpen(true));
  $('.tinker-close').addEventListener('click', () => setOpen(false));
  $('.tinker-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    input.value = '';
    ask({ text }, text);
  });
  // W, S, C and the arrows drive the engines, so typing here must not reach the games
  panel.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') setOpen(false);
  });
  gameContainer.addEventListener('change', (e) => {
    const sel = brain.selectFor(ctx.game);
    if (sel && e.target.matches(sel)) { ctx.pick = e.target.value; renderChips(); }
  });

  greet();
  return {
    open() { if (panel.hidden) setOpen(true); },
    setGame(id) {
      ctx.game = id || 'hub';
      const sel = brain.selectFor(ctx.game);
      ctx.pick = (sel && gameContainer.querySelector(sel)?.value) || null;
      greet();
    },
  };
}
