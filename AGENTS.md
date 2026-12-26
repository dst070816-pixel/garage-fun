# garage.fun

A browser playground for real car engineering, for two audiences at once: children from 7 play with it, and adult learners and
working engineers learn from it. Eight labs, plain HTML, CSS and JavaScript modules, no build step and no installed dependencies. How it fits together: [docs/architecture.md](docs/architecture.md).

## Commands

- Run it: `python3 -m http.server 8000`, then open http://localhost:8000 (opening `index.html` as a file does not work)
- All checks, the same as CI: `sh scripts/check.sh`
- Play it in real browsers: `python tests/browser/run.py` (setup in CONTRIBUTING.md)
- Raise `?v=` numbers after editing anything in `js/` or `css/`: `python3 scripts/bump.py`

## Rules

- **`?v=` numbers.** Browsers cache by full address, and a module loaded under two numbers runs twice. Never edit the
  numbers by hand; run `bump.py`. For a changed image, raise its number in `js/covers.js` or `js/game-transition.js` yourself.
- **Physics stays pure.** `*-physics.js`, `road-load.js`, `engine-torque.js`, `iconic-specs.js` and `auto-transmission.js` never touch the page, so the tests can
  run them. State units in comments. Say when a figure is typical rather than a maker's own.
- **Labs clean up.** `mountX(container)` returns a function that cancels its animation frame, removes its window listeners
  and stops its sounds. Forgetting one leaves an engine running on the menu.
- **A control change is a words change.** Guide, help and Tinker point at real controls by selector. When one is added,
  renamed or removed, update `js/guide-steps.js`, `js/help-topics.js` and `js/tinker-answers.js` too.
- **Dragging needs three things:** pointer capture, `pointercancel` handled like `pointerup`, and another way to do it by key or button.
- **Name what you draw.** Canvases need `role="img"` and an `aria-label`. Sliders get their names from the `.control-label` beside them.
- **3D is optional.** Every 3D picture has a flat fallback for devices that cannot draw it.
- **Do not edit** `js/vendor/`, `js/exhaust-responses.js` or `css/fonts/` (third-party code, recordings and fonts; keep their licence notices).
- No new dependency, framework or build step without the owner agreeing first.

## Children use this

- Collect nothing: no accounts, analytics, ads, or free text that leaves the browser. No requests to other sites, and no links out except
  on `grown-ups.html`, whose promises must stay true.
- Tinker answers only from written text. `js/tinker-safety.js` spots a child in trouble and comes before every other answer. Never narrow
  it to stop a false alarm. Its words need checking by someone trained in safeguarding.
- Respect `prefers-reduced-motion`, and keep everything usable by touch, mouse and keyboard.

## Words for two audiences

- The first thing anyone reads is for a 7 year old: short sentences, everyday words, British spelling.
- Never say something untrue to make it simple. Keep the correct term and unit in sight, because an engineer is reading too.
- Depth goes where people ask for it: Tinker's `more` answers, "More numbers" panels and the comments in the physics files.

## Specialists

Ask for one by name. Reviewers can only read, so give them the changed files and any test results.

| Role | Agent | Can |
|---|---|---|
| Researches and suggests new features | `automotive-product-scout` | read, search the web |
| Plans big changes | `software-architect` | read |
| Builds and fixes | `lab-engineer` | edit, run |
| Car engineering and maths | `physics-reviewer` | read |
| Words, for both audiences | `kids-content-reviewer` | read |
| Child safety, privacy, security | `safety-privacy-reviewer` | read |
| Accessibility | `accessibility-reviewer` | read |
| Lab code, leaks, speed | `lab-reviewer` | read |
| Plays it in real browsers | `browser-tester` | run |
| Release go or no-go | `release-engineer` | run |

Usual order: architect (big changes only), engineer, the reviewers the change calls for, tester, release engineer.

## Before calling work done

Run `sh scripts/check.sh` and the browser tests. They cannot judge whether a picture looks right or a sound is good, so look at the changed
lab too. Say what you could not check. Commit or push only when asked.
