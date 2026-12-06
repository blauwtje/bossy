#!/usr/bin/env bash
set -euo pipefail
git init -q
git config user.name "Jane Doe"
git config user.email user@example.com
mkdir -p src test
cat > package.json <<'J'
{
  "name": "shipping",
  "version": "1.0.0",
  "type": "module",
  "scripts": { "test": "node --test" }
}
J
cat > src/shipping.js <<'JS'
export function shippingCost(weight, rate) {
  return weight * rate;
}
JS
cat > src/order.js <<'JS'
import { shippingCost } from './shipping.js';

export function orderTotal(subtotal, weight) {
  return subtotal + shippingCost(weight, 5);
}
JS
cat > test/shipping.test.js <<'JS'
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { shippingCost } from '../src/shipping.js';
import { orderTotal } from '../src/order.js';

test('shippingCost multiplies weight by rate', () => {
  assert.equal(shippingCost(3, 2), 6);
});

test('orderTotal adds shipping at the standard rate', () => {
  assert.equal(orderTotal(100, 2), 110);
});
JS
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "chore(shipping): add shipping cost and order total"
