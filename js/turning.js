/** Turns a picture without dragging, by mouse, finger or keyboard. onTurn(x, y) gets -1, 0 or 1 for each way. */
export function turnButtons(onTurn, onReset) {
  const row = document.createElement('div');
  row.className = 'turn-btns';
  row.setAttribute('role', 'group');
  row.setAttribute('aria-label', 'Turn the picture');
  const add = (label, name, onClick) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'retro-btn retro-btn-sm';
    b.textContent = label;
    if (name) b.setAttribute('aria-label', name);
    b.addEventListener('click', onClick);
    row.append(b);
  };
  add('←', 'Turn left', () => onTurn(-1, 0));
  add('→', 'Turn right', () => onTurn(1, 0));
  add('↑', 'Turn up', () => onTurn(0, -1));
  add('↓', 'Turn down', () => onTurn(0, 1));
  if (onReset) add('Put it back', '', onReset);
  return row;
}

// Drag across a 3D picture to walk round it; double-click puts it back. The buttons under it do the same. Vertical swipes still scroll the page on
// touch screens. look.turn = { yaw, pitch } in degrees, look.turned = true once someone has really dragged.
export function addTurning(canvas, frame, look, { ready = () => true, yaw = [-75, 75], pitch = [-60, 60] } = {}) {
  look.turn = { yaw: 0, pitch: 0 };
  const inside = (e) => {
    const r = canvas.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * canvas.logicalWidth;
    const y = ((e.clientY - r.top) / r.height) * canvas.logicalHeight;
    return x > frame.x && x < frame.x + frame.w && y > frame.y && y < frame.y + frame.h;
  };
  const keep = (v, [lo, hi]) => Math.max(lo, Math.min(hi, v));
  let from = null;
  canvas.style.touchAction = 'pan-y';
  const buttons = turnButtons((x, y) => {
    look.turned = true;
    look.turn = { yaw: keep(look.turn.yaw + x * 15, yaw), pitch: keep(look.turn.pitch + y * 12, pitch) };
  }, () => { look.turn = { yaw: 0, pitch: 0 }; });
  buttons.classList.add('is-row');
  canvas.closest('.canvas-frame').after(buttons);
  // only offered once the picture can turn; without 3D it never can
  const offer = () => {
    buttons.style.visibility = ready() ? '' : 'hidden';
    if (!ready() && buttons.isConnected) setTimeout(offer, 200);
  };
  offer();
  canvas.addEventListener('pointerdown', (e) => {
    if (!ready() || !inside(e)) return;
    from = { x: e.clientX, y: e.clientY, ...look.turn };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!from) { canvas.style.cursor = ready() && inside(e) ? 'grab' : ''; return; }
    canvas.style.cursor = 'grabbing';
    if (Math.hypot(e.clientX - from.x, e.clientY - from.y) > 12) look.turned = true;
    look.turn = {
      yaw: keep(from.yaw + (e.clientX - from.x) * 0.4, yaw),
      pitch: keep(from.pitch + (e.clientY - from.y) * 0.35, pitch),
    };
  });
  const stop = () => { from = null; canvas.style.cursor = ''; };
  canvas.addEventListener('pointerup', stop);
  canvas.addEventListener('pointercancel', stop);
  canvas.addEventListener('dblclick', (e) => { if (inside(e)) look.turn = { yaw: 0, pitch: 0 }; });
}

// Loads a lab's 3D pictures in the background. draw() returns null until they are ready, or for good if this
// device cannot do 3D, and the lab then draws its flat picture instead.
export function lab3d(load) {
  let draw = null;
  const lab = {
    ready: false,
    draw(...args) {
      if (!draw) return null;
      try {
        const out = draw(...args);
        lab.ready = !!out;
        return out;
      } catch (err) {
        console.warn('3D picture not available, using the flat one', err);
        draw = null;
        lab.ready = false;
        return null;
      }
    },
  };
  load().then((m) => { draw = m.draw; }).catch(() => {});
  return lab;
}

// Small words over a 3D picture, with a dark edge so they stay readable.
export function dragHint(ctx, x, y, text = 'Drag to look around') {
  ctx.save();
  ctx.font = '600 11px "Space Grotesk", sans-serif';
  ctx.textAlign = 'center';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(10,13,18,0.8)';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.strokeText(text, x, y);
  ctx.fillText(text, x, y);
  ctx.restore();
}
