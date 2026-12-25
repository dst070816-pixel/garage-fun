#!/usr/bin/env python3
"""Static checks for garage.fun. Standard library only.

1. Every import and stylesheet link points at a file that exists.
2. Every file is requested with one ?v= number everywhere. Two numbers would load a module twice.
3. Every lab in js/main.js also has a cover, transition, guide, help topics and Tinker answers.
"""
import re
import sys

from versions import PRELOAD, ROOT, find_refs, sources, with_preloads

LAB_FILES = ["covers", "game-transition", "guide-steps", "help-topics", "tinker-answers"]


def main():
    problems = []
    seen = {}
    for path in sources():
        for target, version in find_refs(path, (ROOT / path).read_text()):
            if not (ROOT / target).is_file():
                problems.append(f"{path}: {target} does not exist")
            elif version is None and "/vendor/" not in target:
                problems.append(f"{path}: {target} is loaded without ?v=")
            elif version is not None:
                seen.setdefault(target, {}).setdefault(version, []).append(path)
    for target, versions in sorted(seen.items()):
        if len(versions) > 1:
            where = "; ".join(f"v{v} in {', '.join(files)}" for v, files in sorted(versions.items()))
            problems.append(f"{target} is loaded with different versions: {where}")

    page = (ROOT / "index.html").read_text()
    if not PRELOAD.search(page) or with_preloads(page) != page:
        problems.append("index.html: the preload list is out of date, run python3 scripts/bump.py")

    labs = re.findall(r"^    id: '([\w-]+)'", (ROOT / "js/main.js").read_text(), re.M)
    if not labs:
        problems.append("js/main.js: no labs found, has the GAMES list changed shape?")
    for name in LAB_FILES:
        text = (ROOT / f"js/{name}.js").read_text()
        for lab in labs:
            if not re.search(rf"^  '{lab}'\s*[:(]", text, re.M):
                problems.append(f"js/{name}.js: nothing for the lab '{lab}'")

    for p in problems:
        print(f"FAIL {p}")
    if not problems:
        print(f"ok   {len(seen)} versioned files, {len(labs)} labs")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
