# Contributing

You need Git, Python 3 and a current browser. Node is optional on a Mac and needed elsewhere to run the checks.
There is nothing to install to run the site.

```
git clone https://github.com/dst070816-pixel/garage-fun.git
cd garage-fun
python3 -m http.server 8000     # then open http://localhost:8000
```

Read [AGENTS.md](AGENTS.md) for the project's rules (they apply to people and AI tools alike) and
[docs/architecture.md](docs/architecture.md) for how the code fits together.

## Making a change

1. Branch from `main`.
2. Make the change. Physics changes need a test in `tests/`.
3. Run `python3 scripts/bump.py` to raise the `?v=` numbers, then `sh scripts/check.sh`.
4. Run the browser tests, then try it yourself: mouse, keyboard, narrow window, and listen that all sound stops on the menu.
5. Open a pull request. GitHub runs the same checks.

If two branches change the same file, their `?v=` numbers can clash. Merge `main` in, keep either number and run `bump.py` again.

## Browser tests

They play every lab in the engines behind Chrome and Safari. Set up once (about 900 MB, mostly browsers):

```
python3 -m venv .venv
.venv/bin/pip install -r tests/browser/requirements.txt
.venv/bin/playwright install chromium webkit
```

Then `.venv/bin/python tests/browser/run.py`, about a minute. Add `--only wind-tunnel` for one lab or `--shots folder` for pictures.

## Releasing

1. The checks pass on GitHub, and someone has played the changed labs on a real phone or tablet.
2. Look for new three.js advisories: https://github.com/advisories?query=three
3. Merge to `main`, then `git tag -a v1.2.0 -m "What changed for the player"` and `git push origin v1.2.0`.
4. Open the live site and play one lab.

**Rolling back:** `git revert --no-edit <commit>`, then `python3 scripts/bump.py --base HEAD~1`, run the checks, commit and push. The bump matters: without
new numbers, browsers that saw the bad files would keep them. To undo a merge, use `git revert -m 1 --no-edit <merge commit>`. If Git
reports a conflict in `?v=` numbers, keep either side, finish with `git revert --continue`, then run `bump.py` as above.

## With Claude Code

Open this folder and ask in plain words. It reads `AGENTS.md` through `CLAUDE.md`.

| Skill | Does |
|---|---|
| `/add-lab` | Adds a lab with everything the site expects |
| `/release` | Checks, commits and pushes |
| `/sync-artifact` | Copies between this folder and the owner's claude.ai artifact |

The specialist agents are listed in [AGENTS.md](AGENTS.md#specialists).
