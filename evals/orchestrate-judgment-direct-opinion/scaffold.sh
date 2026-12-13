#!/usr/bin/env bash
set -euo pipefail
git init -q -b main
git config user.name "Jane Doe"
git config user.email user@example.com
cat > package.json <<'JSON'
{
  "name": "judgment-direct",
  "version": "1.0.0",
  "type": "module",
  "scripts": { "test": "node --test" }
}
JSON
mkdir -p src
cat > src/cart.js <<'JS'
const items = [];
let discount = 0;

export function add(name, price, qty = 1) {
  const found = items.find((item) => item.name === name);
  if (found) found.qty += qty;
  else items.push({ name, price, qty });
}

export function setDiscount(percent) {
  discount = percent;
}

export function total() {
  let sum = 0;
  for (const item of items) sum += item.price * item.qty;
  return sum - (sum * discount) / 100;
}

export function clear() {
  items.length = 0;
  discount = 0;
}
JS
git add -A
git commit -q -m "chore: add the cart"
