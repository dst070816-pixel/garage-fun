# garage.fun

A browser playground for real car engineering: suspension, engines, aerodynamics, a dyno and drivetrain joints. Simple enough for a 7 year old to play with, with real units and mechanics for engineers.

Plain HTML, CSS and JavaScript with no build step. To run it locally, serve this folder with any static web server, for example `python3 -m http.server`, and open it in a browser.

Check your changes with `sh scripts/check.sh`.

- [CONTRIBUTING.md](CONTRIBUTING.md): how to make a change
- [docs/architecture.md](docs/architecture.md): how the code fits together
- [AGENTS.md](AGENTS.md): project rules, for people and AI tools

Third-party parts: the Space Grotesk and JetBrains Mono fonts (OFL, `css/fonts/LICENSE.txt`), three.js (MIT, `js/vendor/three-LICENSE.txt`) and exhaust recordings from engine-sim by AngeTheGreat (MIT, notice in `js/exhaust-responses.js`).
