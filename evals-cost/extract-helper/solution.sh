#!/usr/bin/env bash
set -euo pipefail
cat > src/format.js <<'JS'
export function formatCents(cents) {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  const dollars = Math.floor(abs / 100);
  const rest = String(abs % 100).padStart(2, '0');
  const grouped = String(dollars).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${sign}$${grouped}.${rest}`;
}
JS
for f in invoice receipt report; do
  { echo "import { formatCents } from './format.js';"; echo; tail -n +10 "src/$f.js"; } > "src/$f.tmp"
  mv "src/$f.tmp" "src/$f.js"
done
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "refactor(billing): share formatCents"
