#!/usr/bin/env bash
set -euo pipefail
cat > src/double.js <<'JS'
export function double(value) {
  return value + value;
}
JS
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "fix(doubler): return twice the value"
