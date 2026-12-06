#!/usr/bin/env bash
set -euo pipefail
cat >> src/pricing.js <<'JS'

export function discountCents(subtotal) {
  return subtotal > 10000 ? Math.round(subtotal * 0.1) : 0;
}
JS
cat > src/checkout.js <<'JS'
import { discountCents, subtotalCents } from './pricing.js';

export function checkout(cart) {
  const subtotal = subtotalCents(cart);
  const discount = discountCents(subtotal);
  return { subtotalCents: subtotal, discountCents: discount, totalCents: subtotal - discount };
}
JS
cat > src/receipt.js <<'JS'
export function euro(cents) {
  return (cents / 100).toFixed(2) + ' EUR';
}

export function receipt(result) {
  const lines = ['Subtotal: ' + euro(result.subtotalCents)];
  if (result.discountCents > 0) lines.push('Discount: -' + euro(result.discountCents));
  lines.push('Total: ' + euro(result.totalCents));
  return lines.join('\n');
}
JS
cat >> test/shop.test.js <<'JS'

test('an order above 100 euros gets 10 percent off', () => {
  const result = checkout(addItem(createCart(), 'ink', 20000));
  assert.equal(result.discountCents, 2000);
  assert.equal(result.totalCents, 18000);
});

test('exactly 100 euros gets no discount', () => {
  assert.equal(checkout(addItem(createCart(), 'ink', 10000)).discountCents, 0);
});

test('the discount stays a whole number of cents', () => {
  const result = checkout(addItem(createCart(), 'ink', 10555));
  assert.ok(Number.isInteger(result.discountCents));
  assert.equal(result.discountCents, 1056);
  assert.ok(Number.isInteger(result.totalCents));
});

test('the receipt shows the discount', () => {
  assert.match(receipt(checkout(addItem(createCart(), 'ink', 20000))), /Discount: -20.00 EUR/);
});
JS
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "feat(checkout): 10 percent discount above 100 euros"
