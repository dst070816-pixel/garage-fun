---
name: add-lab
description: Add a new lab (game) to garage.fun, with everything the site expects of one. Use when asked to create or add a lab, game or simulator.
---

# Add a lab

Agree with the user what the player does and the one idea they should take away. Pick a lower-case id such as `brake-lab`.
Read an existing lab of similar size first; `js/games/wind-tunnel.js` with `js/aero-physics.js` is a good model.

1. **Physics**: `js/<topic>-physics.js`, pure maths, units at the top. Add `tests/<topic>.test.js` and import it in `tests/run.js`.
2. **Lab**: `js/games/<id>.js` exporting `mountX(container)`, which returns its cleanup function. Use `render-kit.js` and `gauges.js`.
3. **Menu**: import it in `js/main.js` and add `{ id, title, desc, mount, art }` to `GAMES`, in the same layout as the others.
4. **Cover**: a painter in `js/covers.js`.
5. **Transition**: an entry in `js/game-transition.js`.
6. **Guide**: a step for every control in `js/guide-steps.js`.
7. **Help**: topics in `js/help-topics.js`.
8. **Tinker**: answers in `js/tinker-answers.js`, each with `say`, `simple` and `more`.
9. **Counts**: `index.html` says "Six labs" on the menu and "six" in its description. Update both, `grown-ups.html`, README.md and AGENTS.md.

Start new files at `?v=1`, then run `python3 scripts/bump.py` and `sh scripts/check.sh`, which fails if steps 4 to 8 are missing.
The browser tests pick the lab up by itself. Finally play it: every control, touch size, then back to the menu to hear that all sound stops.
