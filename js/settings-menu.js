// The Settings panel in the top bar: music, sounds and Restart live in here so the bar stays short.
// The controls keep their old ids, so main.js, help.js and the guide still work them while the panel is shut.
const button = document.getElementById('settings-btn');
const panel = document.getElementById('settings-panel');

function setOpen(open) {
  panel.hidden = !open;
  button.setAttribute('aria-expanded', String(open));
}

/** Opens the panel if the control lives inside it, so that Help can point at it. */
export function revealSetting(el) {
  if (el && panel.contains(el)) setOpen(true);
}

button.addEventListener('click', () => setOpen(panel.hidden));
document.addEventListener('pointerdown', (e) => {
  if (!panel.hidden && !panel.contains(e.target) && !button.contains(e.target)) setOpen(false);
});
document.addEventListener('focusin', (e) => { // tabbed out of it
  if (!panel.hidden && !panel.contains(e.target) && e.target !== button) setOpen(false);
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || panel.hidden) return;
  e.stopPropagation(); // Escape shuts this first, not the guide behind it
  setOpen(false);
  button.focus();
}, true);
