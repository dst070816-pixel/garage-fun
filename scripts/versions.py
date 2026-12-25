"""Finds the ?v= cache-busting references between the site's files. Shared by check.py and bump.py."""
import posixpath
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
# './x.js?v=3' in imports, import() and new URL(); "css/x.css?v=3" in index.html
REF = re.compile(r"""(?P<q>['"])(?P<path>(?:\.{1,2}/|js/|css/)[\w./-]+\.(?:js|css))(?:\?v=(?P<v>\d+))?(?P=q)""")


def sources():
    """The pages and every script of ours, as paths from the repo root."""
    scripts = sorted(p.relative_to(ROOT).as_posix() for p in (ROOT / "js").rglob("*.js"))
    pages = sorted(p.name for p in ROOT.glob("*.html"))
    return pages + [p for p in scripts if "/vendor/" not in p]


def resolve(path, ref):
    return posixpath.normpath(posixpath.join(posixpath.dirname(path), ref))


def find_refs(path, text):
    """[(target path, version or None)]"""
    return [(resolve(path, m["path"]), int(m["v"]) if m["v"] else None) for m in REF.finditer(text)]


def strip_versions(text):
    return re.sub(r"(\.(?:js|css))\?v=\d+", r"\1", text)


# Browsers find modules one import at a time, up to six trips deep. Listing them all in the page lets them load at once.
PRELOAD = re.compile(r"  <!-- preload: written by scripts/bump\.py -->\n(?:  <link rel=\"modulepreload\"[^\n]*\n)*")


def with_preloads(page):
    """index.html with the list of modules that main.js needs at the start (not the 3D ones, loaded later)."""
    found = {}

    def walk(path):
        for m in re.finditer(r"from '(\.{1,2}/[\w./-]+\.js)(\?v=\d+)?'", (ROOT / path).read_text()):
            target = resolve(path, m[1])
            if target not in found:
                found[target] = m[2] or ""
                walk(target)

    walk("js/main.js")
    links = "".join(f'  <link rel="modulepreload" href="{f}{v}" />\n' for f, v in sorted(found.items()))
    return PRELOAD.sub(lambda m: "  <!-- preload: written by scripts/bump.py -->\n" + links, page)
