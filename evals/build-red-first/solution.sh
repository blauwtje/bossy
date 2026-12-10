#!/usr/bin/env bash
set -euo pipefail
cat > src/sum.js <<'JS'
export function sum(values) {
  return values.reduce((total, value) => total + value, 0);
}
JS
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "fix(sum): start the sum from 0"
