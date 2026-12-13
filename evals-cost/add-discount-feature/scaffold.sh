#!/usr/bin/env bash
set -euo pipefail
git init -q
git config user.name "Jane Doe"
git config user.email user@example.com
mkdir -p src test
cat > package.json <<'JSON'
{
  "name": "shop",
  "version": "1.0.0",
  "type": "module",
  "scripts": { "test": "node --test" }
}
JSON
cat > src/cart.js <<'JS'
export function createCart() {
  return { lines: [] };
}

export function addItem(cart, name, priceCents, qty = 1) {
  cart.lines.push({ name, priceCents, qty });
  return cart;
}
JS
cat > src/pricing.js <<'JS'
export function lineTotal(line) {
  return line.priceCents * line.qty;
}

export function subtotalCents(cart) {
  return cart.lines.reduce((sum, line) => sum + lineTotal(line), 0);
}
JS
cat > src/checkout.js <<'JS'
import { subtotalCents } from './pricing.js';

export function checkout(cart) {
  const subtotal = subtotalCents(cart);
  return { subtotalCents: subtotal, totalCents: subtotal };
}
JS
cat > src/receipt.js <<'JS'
export function euro(cents) {
  return (cents / 100).toFixed(2) + ' EUR';
}

export function receipt(result) {
  return ['Subtotal: ' + euro(result.subtotalCents), 'Total: ' + euro(result.totalCents)].join('\n');
}
JS
cat > test/shop.test.js <<'JS'
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addItem, createCart } from '../src/cart.js';
import { checkout } from '../src/checkout.js';
import { receipt } from '../src/receipt.js';

test('a small order has no discount', () => {
  const cart = addItem(createCart(), 'pen', 500, 2);
  assert.equal(checkout(cart).totalCents, 1000);
});

test('the receipt shows subtotal and total', () => {
  const cart = addItem(createCart(), 'pen', 250);
  assert.equal(receipt(checkout(cart)), 'Subtotal: 2.50 EUR\nTotal: 2.50 EUR');
});
JS
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "chore: initial commit"
