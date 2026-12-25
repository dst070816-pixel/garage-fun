#!/usr/bin/env python3
"""Raises the ?v= numbers of changed files, and of every file that loads them.

  python3 scripts/bump.py [--base origin/main]           fix the numbers
  python3 scripts/bump.py --check [--base origin/main]   only report, exit 1 if any are stale

Browsers cache each file by its full address, so a changed file needs a new number. That changes the file that
loads it, which then needs a new number too, all the way up to index.html. Safe to run twice: numbers go to one
above the base, never higher. Images (?v= in js/covers.js and js/game-transition.js) are not covered.
"""
import argparse
import subprocess
import sys

from versions import REF, ROOT, find_refs, resolve, sources, strip_versions, with_preloads


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--base", default="origin/main", help="what is live now (default: origin/main)")
    ap.add_argument("--check", action="store_true")
    args = ap.parse_args()

    if subprocess.run(["git", "rev-parse", "--verify", "-q", f"{args.base}^{{commit}}"], cwd=ROOT, capture_output=True).returncode:
        sys.exit(f"FAIL {args.base} is not a commit here; run git fetch or pass --base")

    def at_base(path):
        r = subprocess.run(["git", "show", f"{args.base}:{path}"], cwd=ROOT, capture_output=True, text=True)
        return r.stdout if r.returncode == 0 else None

    files = sources()
    now = {p: (ROOT / p).read_text() for p in files}
    now.update({p.relative_to(ROOT).as_posix(): p.read_text() for p in (ROOT / "css").glob("*.css")})
    base = {p: at_base(p) for p in now}

    old = {}
    for path in files:
        for target, version in find_refs(path, base[path] or ""):
            if version is not None:
                old[target] = max(version, old.get(target, 0))

    stale = {p for p in now if base[p] is None or strip_versions(now[p]) != strip_versions(base[p])}
    loads = {p: {t for t, _ in find_refs(p, now[p])} for p in files}
    while True:
        more = {p for p in files if p not in stale and loads[p] & stale}
        if not more:
            break
        stale |= more

    wrong = []
    for path in files:
        def fix(m):
            target = resolve(path, m["path"])
            if m["v"] is None or target not in now:
                return m[0]
            have = int(m["v"])
            least = old.get(target, 0) + (1 if target in stale else 0)
            if have >= least:
                return m[0]
            wrong.append(f"{path}: {target} v{have} -> v{least}")
            return f"{m['q']}{m['path']}?v={least}{m['q']}"

        text = REF.sub(fix, now[path])
        if text != now[path] and not args.check:
            (ROOT / path).write_text(text)

    if not args.check:
        page = ROOT / "index.html"
        page.write_text(with_preloads(page.read_text()))

    for w in wrong:
        print(("FAIL " if args.check else "bump ") + w)
    if not wrong:
        print(f"ok   versions are up to date with {args.base}")
    elif args.check:
        print("Run: python3 scripts/bump.py")
    return 1 if wrong and args.check else 0


if __name__ == "__main__":
    sys.exit(main())
