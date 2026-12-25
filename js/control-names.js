// Gives every slider in a lab a name and a readable value for screen readers, from the words already beside it:
// <div class="control-label"><span>Turbo Boost</span><span class="control-val">13 PSI</span></div>
export function nameSliders(container) {
  for (const slider of container.querySelectorAll('.control-group input[type="range"]')) {
    const [name, value] = slider.closest('.control-group').querySelectorAll('.control-label > span');
    if (!name) continue;
    name.id = name.id || `${slider.id}-name`;
    slider.setAttribute('aria-labelledby', name.id);
    if (!value) continue;
    const read = () => slider.setAttribute('aria-valuetext', value.textContent);
    read();
    new MutationObserver(read).observe(value, { childList: true, characterData: true, subtree: true });
  }
}
