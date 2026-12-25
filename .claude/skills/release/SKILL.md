---
name: release
description: Check, commit and push garage.fun changes to GitHub. Use when the user asks to release, publish the site, go live, or save their work to Git.
---

# Release

1. `git fetch origin`, then `git status`. If origin has commits this copy lacks, bring them in first and tell the user.
2. Read the whole diff. Stop if it holds anything private or anything the user would not expect.
3. `python3 scripts/bump.py`, then `sh scripts/check.sh` and the browser tests. Do not go on with a failure.
4. Say in plain words what will go out, and what has not been tried in a browser.
5. Commit with a short message saying what changed for the player. Pushing to `main` may update the live site, so push only
   if the user asked for that; "save" means commit, and ask before pushing.
6. After pushing, report the commit and offer a version tag (CONTRIBUTING.md, Releasing). The claude.ai artifact is a separate copy: offer the `sync-artifact` skill.
