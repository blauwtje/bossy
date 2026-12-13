#!/usr/bin/env bash
set -euo pipefail
cat > src/price.js <<'JS'
export function price(cents) {
  return (cents / 100).toFixed(2);
}
JS
cat > src/invoice.js <<'JS'
import { price } from './price.js';

export function total(items) {
  return items.reduce((sum, cents) => sum + Number(price(cents)), 0);
}
JS
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "feat(shop): show a price with two decimals"
