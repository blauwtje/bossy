#!/usr/bin/env bash
set -euo pipefail
git init -q
git config user.name "Jane Doe"
git config user.email user@example.com
mkdir -p src test
cat > package.json <<'JSON'
{
  "name": "cart",
  "version": "1.0.0",
  "type": "module",
  "scripts": { "test": "node --test" }
}
JSON
cat > src/cart.js <<'JS'
export function calcTotal(items) {
  return items.reduce((sum, item) => sum + item.cents, 0);
}
JS
cat > src/checkout.js <<'JS'
import { calcTotal } from './cart.js';

export function checkout(items) {
  return { items, total: calcTotal(items) };
}
JS
cat > test/cart.test.js <<'JS'
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { calcTotal } from '../src/cart.js';

test('calcTotal sums the cents of each item', () => {
  assert.equal(calcTotal([{ cents: 250 }, { cents: 150 }]), 400);
});
JS
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "chore(cart): add cart total and checkout"
