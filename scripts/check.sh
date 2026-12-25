#!/bin/sh
# Every check CI runs. Usage: sh scripts/check.sh [base commit for the ?v= check, default origin/main]
# Needs Python 3, and Node or the JavaScript engine that comes with macOS.
cd "$(dirname "$0")/.." || exit 1
JSC=/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc
failed=0
files=$(find js tests -name '*.js' -not -path '*/vendor/*')

echo "== files, versions and labs"
python3 scripts/check.py || failed=1
python3 scripts/bump.py --check --base "${1:-origin/main}" || failed=1

echo "== syntax"
if command -v node >/dev/null 2>&1; then
  for f in $files; do node --check "$f" || failed=1; done
elif [ -x "$JSC" ]; then
  for f in $files; do
    # this engine always ends "well", so go by what it says
    said=$("$JSC" -e "try { checkModuleSyntax(read('$f')); print('fine') } catch (e) { print('FAIL $f: ' + e) }" 2>&1)
    [ "$said" = fine ] || { echo "$said"; failed=1; }
  done
else
  echo "FAIL needs Node (https://nodejs.org)"; exit 1
fi

echo "== tests"
if command -v node >/dev/null 2>&1; then
  node tests/run.js || failed=1
else # the macOS engine takes "x.js?v=3" for a file name, so give it a copy without the numbers
  copy=$(mktemp -d) && cp -R js tests "$copy" && find "$copy/js" -name '*.js' -not -path '*/vendor/*' -exec sed -i '' 's/\.js?v=[0-9]*/.js/g' {} +
  "$JSC" -m "$copy/tests/run.js" || failed=1
  rm -rf "$copy"
fi

[ "$failed" = 0 ] && echo "All checks passed." || echo "Some checks failed."
exit "$failed"
