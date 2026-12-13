#!/usr/bin/env bash
set -euo pipefail
git init -q -b main
git config user.name "Jane Doe"
git config user.email user@example.com
mkdir -p src
cat > src/price.js <<'JS'
export function formatPrice(cents) {
  return `EUR ${(cents / 100).toFixed(2)}`;
}
JS
cat > src/date.js <<'JS'
export function formatDate(date) {
  return date.toISOString().slice(0, 10);
}
JS
git add -A
git commit -q -m "feat(shop): price and date formatting"
