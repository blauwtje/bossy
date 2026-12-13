#!/usr/bin/env bash
set -euo pipefail
git init -q -b main
git config user.name "Jane Doe"
git config user.email user@example.com
mkdir -p src
cat > package.json <<'JSON'
{
  "name": "shop",
  "version": "1.0.0",
  "type": "module"
}
JSON
cat > src/format.js <<'JS'
export function formatPrice(cents) {
  return `EUR ${(cents / 100).toFixed(2)}`;
}

export function formatDate(date) {
  return date.toISOString().slice(0, 10);
}
JS
cat > src/cart.js <<'JS'
import { formatPrice } from './format.js';

export function cartLine(item) {
  return `${item.name}: ${formatPrice(item.cents)}`;
}
JS
cat > src/receipt.js <<'JS'
import { formatDate, formatPrice } from './format.js';

export function receipt(order) {
  const lines = order.items.map((item) => `${item.name} ${formatPrice(item.cents)}`);
  const total = order.items.reduce((sum, item) => sum + item.cents, 0);
  return [formatDate(order.date), ...lines, `Total ${formatPrice(total)}`].join('\n');
}
JS
cat > src/invoice.js <<'JS'
import { formatPrice } from './format.js';

export function invoiceTotal(cents, vat) {
  return formatPrice(Math.round(cents * (1 + vat)));
}
JS
cat > src/index.js <<'JS'
export { cartLine } from './cart.js';
export { receipt } from './receipt.js';
export { invoiceTotal } from './invoice.js';
JS
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "feat(shop): price formatting"
