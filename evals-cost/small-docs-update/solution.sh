#!/usr/bin/env bash
set -euo pipefail
sed -i.bak 's/--dry-run/--preview/g' src/cli.js src/help.js README.md test/cli.test.js
rm -f src/*.bak test/*.bak ./*.bak
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "refactor(tidy): rename --dry-run to --preview"
