# Architecture

A static site. `index.html` loads `js/main.js`, and the browser loads the rest as JavaScript modules. There is no server
code, build step or package to install, and everything it loads is in this repo.

## Folders

```
index.html            page shell: header, menu, empty stage for a lab
grown-ups.html       privacy, safety and contact; no scripts
css/                  styles.css for the site; tinker, help and guide have their own; fonts/
img/                  rendered pictures for the covers and transitions
js/main.js            list of labs, menu, opening and closing labs, settings
js/games/             one file per lab
js/                   shared modules, see below
js/vendor/            three.js, unmodified
scripts/  tests/      checks, version numbers, tests
.claude/              agents and skills for Claude Code
.github/              checks on GitHub, pull request form
```

## Layers

| Layer | Modules | Rule |
|---|---|---|
| Physics | `aero-physics` `brake-physics` `dyno-physics` `engine-physics` `suspension-physics` `joint-physics` `diff-physics` `battery-physics` `engine-torque` `iconic-specs` `road-load` `auto-transmission` | Pure maths, no page. Tested |
| 2D drawing | `render-kit` (materials) `gauges` `engine-view` `covers` | Draws in the canvas's logical size; `crispContext` handles sharp screens |
| 3D drawing | `kit3d` (shared workshop) `car3d` `engine3d` `suspension3d` `dyno3d` `tunnel3d` `brake3d` `diff3d` | Loaded on demand; labs fall back to a flat picture |
| Sound | `audio` (one shared instance) `engine-worklet` `engine-voices` `exhaust-responses` `suspension-sound` `jersey-club` `lofi` | Starts only after the player's first click or key |
| Controls | `gearbox` (lever, pedals, keys) `turning` (drag to look round) | Shared by labs |
| Words | `guide-steps` `help-topics` `tinker-answers` `tinker-safety` | Text and rules only; windows are `guide`, `help`, `tinker` |
| Scenery | `splash` `sunset-scene` `trinkets` `game-transition` `settings-menu` | |

## Life of a lab

1. Clicking a card runs `playGameTransition`, which calls `openGame(id)` behind the animation.
2. `openGame` runs the previous lab's cleanup, empties the stage and calls the new lab's `mount(container)`.
3. The lab builds its controls, starts one `requestAnimationFrame` loop and returns a cleanup function.
4. Tinker and Help are told which lab is open; the guide follows once the lab is in full view.
5. Going back to the menu runs the cleanup and stops engine and wind sounds.

If `mount` throws, `openGame` returns to the menu with a message. When the tab is hidden, `audio` suspends all sound.

A lab's id (such as `wind-tunnel`) ties together `main.js`, `covers.js`, `game-transition.js`, `guide-steps.js`,
`help-topics.js` and `tinker-answers.js`. `scripts/check.py` fails if one is missing.

## Version numbers

Files are requested as `file.js?v=3`, so a changed file gets a new address and players never run a stale copy. Changing
one file changes the import line in each file that loads it, so those need new numbers too, up to `index.html`.
`scripts/bump.py` works this out by comparing with `origin/main`. If two files asked for different numbers of one module,
the browser would run two copies with separate state, so `scripts/check.py` forbids it.

`bump.py` also writes the list of `modulepreload` links in `index.html`, so the browser fetches the modules together instead of finding them
one import at a time. On a slow connection (1 MB/s, 150 ms) that brought the Start button forward from about 2.5 to 2.0 seconds.

## Links that open a lab

`#brake-lab?road=wet&speed=80&...` opens a lab with its settings chosen. `setup-link.js` lists what each lab accepts and drops the rest; `main.js`
reads the link once, after the front page, and passes the settings to `mountX(container, setup)`. The part after `#` never reaches the server.

## Stored in the browser

Only in `localStorage`, never sent anywhere: `garage.playlist`, `garage.guides` (guides already seen), `garage.keys`
(keyboard driving on or off) and `garage.lastMsg` (last front page message). Every access copes with storage being blocked.

## Security policy

Each page carries a Content-Security-Policy in a meta tag: only this site's own files may load. `blob:` scripts are allowed because
`audio.js` falls back to them where the sound worklet file is refused, and inline styles because the labs use them. A meta tag cannot
stop other sites from framing the page; that needs a real header, so a host that can send them.

## Known gaps

- Browser tests check that labs work, not that they look or sound right.
- The scripts that rendered `img/` are not in this repo (`game-transition.js` mentions them as `/transition-parts`).
- `auto-transmission.js` refers here for its sources, but they were never recorded in this repo.
- `js/tinker-safety.js` works from a word list and will miss things. It has not yet been reviewed by a safeguarding professional.
