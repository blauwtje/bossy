#!/usr/bin/env bash
set -euo pipefail
files=$(grep -rl retryLimit src test)
for file in $files; do
  sed -i.bak 's/retryLimit/maxRetries/g' "$file"
  rm -f "$file.bak"
done
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "refactor(fetchers): rename retryLimit to maxRetries"
