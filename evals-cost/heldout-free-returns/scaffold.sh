#!/usr/bin/env bash
set -euo pipefail
git init -q
git config user.name "Jane Doe"
git config user.email user@example.com
mkdir -p src test
cat > package.json <<'EOF'
{
  "name": "offers",
  "version": "1.0.0",
  "type": "module",
  "scripts": { "test": "node --test" }
}
EOF
cat > src/offer.js <<'EOF'
const freeShippingPattern = /\b(gratis|free)\b/i;
const thresholdPattern = /\b(vanaf|boven|over|from|above)\b/i;
const euroAmountPattern = /€\s*\d+(?:[.,]\d{2})?/;
const daysPattern = /(\d+)(?:\s*-\s*(\d+))?\s*(?:werk)?(?:dagen|days?)\b/i;

export function parsePrice(text) {
  const digits = text.replace(/[^\d.,]/g, '');
  const decimalAt = Math.max(digits.lastIndexOf(','), digits.lastIndexOf('.'));
  if (decimalAt === -1 || digits.length - decimalAt - 1 === 3) return Number(digits.replace(/[.,]/g, ''));
  return Number(`${digits.slice(0, decimalAt).replace(/[.,]/g, '')}.${digits.slice(decimalAt + 1)}`);
}

export function parseDelivery(text) {
  let shippingEur = null;
  if (freeShippingPattern.test(text)) {
    shippingEur = thresholdPattern.test(text) ? null : 0;
  } else {
    const amount = text.match(euroAmountPattern)?.[0];
    shippingEur = amount ? parsePrice(amount) : null;
  }
  const days = text.match(daysPattern);
  const deliveryDays = days ? Math.max(Number(days[1]), Number(days[2] ?? days[1])) : null;
  return { shippingEur, deliveryDays };
}
EOF
cat > test/offer.test.js <<'EOF'
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseDelivery, parsePrice } from '../src/offer.js';

test('parsePrice reads Dutch and English formats', () => {
  assert.equal(parsePrice('EUR 49,95'), 49.95);
  assert.equal(parsePrice('€ 1.299,00'), 1299);
  assert.equal(parsePrice('€49.95'), 49.95);
});

test('free shipping costs nothing', () => {
  assert.deepEqual(parseDelivery('Gratis bezorging'), { shippingEur: 0, deliveryDays: null });
  assert.deepEqual(parseDelivery('Free delivery'), { shippingEur: 0, deliveryDays: null });
});

test('a shipping cost is read as euros', () => {
  assert.deepEqual(parseDelivery('€ 4,95 bezorging'), { shippingEur: 4.95, deliveryDays: null });
});

test('days take the highest number', () => {
  assert.deepEqual(parseDelivery('Levering in 2-3 dagen'), { shippingEur: null, deliveryDays: 3 });
  assert.deepEqual(parseDelivery('Delivery in 3 days'), { shippingEur: null, deliveryDays: 3 });
});

test('a free-shipping threshold is not free shipping', () => {
  assert.deepEqual(parseDelivery('Gratis verzending vanaf € 50'), { shippingEur: null, deliveryDays: null });
});
EOF
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "chore: add free-returns"
