#!/usr/bin/env bash
set -euo pipefail
cat > src/billing/invoice.js <<'EOF'
import { cartTotal } from '../cart/totals.js';

// One line per item, then the total.
export function renderInvoice(items) {
  const lines = items.map((item) => item.name + ' x' + item.qty + ' @ ' + item.price.amount.toFixed(2) + ' ' + item.price.currency);
  lines.push('Total: ' + cartTotal(items).toFixed(2));
  return lines;
}
EOF
cat > src/cart/totals.js <<'EOF'
import { makeItem } from '../models/item.js';

const round2 = (value) => Math.round(value * 100) / 100;

// What the cart costs: price times quantity, summed, to two decimals.
export function cartTotal(items) {
  return round2(items.reduce((sum, item) => sum + item.price.amount * item.qty, 0));
}

// The same items with every price lowered by a percentage.
export function applyDiscount(items, percent) {
  return items.map((item) => makeItem({ ...item, price: { amount: round2(item.price.amount * (1 - percent / 100)), currency: item.price.currency } }));
}
EOF
cat > src/catalog/search.js <<'EOF'
// The cheapest items first, ties broken by sku.
export function cheapest(items, count = 3) {
  return [...items].sort((a, b) => a.price.amount - b.price.amount || a.sku.localeCompare(b.sku)).slice(0, count);
}

// Items that cost no more than the budget.
export function withinBudget(items, budget) {
  return items.filter((item) => item.price.amount <= budget);
}

export function findBySku(items, sku) {
  return items.find((item) => item.sku === sku);
}
EOF
cat > src/import/csv.js <<'EOF'
import { makeItem } from '../models/item.js';

// Reads "sku,name,price,qty" lines, the first line being the header.
export function parseCatalog(text) {
  const [, ...lines] = text.trim().split('\n');
  return lines.filter((line) => line.trim() !== '').map((line) => {
    const [sku, name, price, qty] = line.split(',').map((part) => part.trim());
    return makeItem({ sku, name, price: { amount: Number(price), currency: 'USD' }, qty: Number(qty) });
  });
}

// Writes the same columns back, the price with two decimals.
export function toCsv(items) {
  const rows = items.map((item) => [item.sku, item.name, item.price.amount.toFixed(2), item.qty].join(','));
  return ['sku,name,price,qty', ...rows].join('\n') + '\n';
}
EOF
cat > src/models/item.js <<'EOF'
/**
 * An item record, as every part of the project reads and builds it.
 * @typedef {object} Item
 * @property {string} sku
 * @property {string} name
 * @property {{amount: number, currency: string}} price  an amount and a three-letter currency code
 * @property {number} qty
 */

// Builds an item and refuses a record that is not shaped like one.
export function makeItem({ sku, name, price, qty = 1 }) {
  if (typeof sku !== 'string' || sku === '') throw new TypeError('sku must be a non-empty string');
  if (price === null || typeof price !== 'object') {
    throw new TypeError('price must be an object with an amount and a currency');
  }
  const { amount, currency } = price;
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0) {
    throw new TypeError('price.amount must be a non-negative number');
  }
  if (typeof currency !== 'string' || !/^[A-Z]{3}$/.test(currency)) {
    throw new TypeError('price.currency must be a three-letter upper-case code');
  }
  if (!Number.isInteger(qty) || qty < 0) throw new TypeError('qty must be a non-negative integer');
  return Object.freeze({ sku, name: String(name ?? sku), price: Object.freeze({ amount, currency }), qty });
}

// True for a value that looks like an item as makeItem builds it.
export function isItem(value) {
  return value !== null
    && typeof value === 'object'
    && typeof value.sku === 'string'
    && value.price !== null
    && typeof value.price === 'object'
    && typeof value.price.amount === 'number'
    && typeof value.price.currency === 'string'
    && Number.isInteger(value.qty);
}
EOF
cat > src/reports/summary.js <<'EOF'
// Lowest, highest and average price, the average to two decimals.
export function priceStats(items) {
  if (items.length === 0) return { min: 0, max: 0, average: 0 };
  const prices = items.map((item) => item.price.amount);
  const sum = prices.reduce((total, price) => total + price, 0);
  return {
    min: Math.min(...prices),
    max: Math.max(...prices),
    average: Math.round((sum / prices.length) * 100) / 100,
  };
}

// Skus below the edge price and skus at or above it.
export function byPriceBand(items, edge) {
  return {
    low: items.filter((item) => item.price.amount < edge).map((item) => item.sku),
    high: items.filter((item) => item.price.amount >= edge).map((item) => item.sku),
  };
}
EOF
cat > test/csv.test.js <<'EOF'
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseCatalog, toCsv } from '../src/import/csv.js';

const usd = (amount) => ({ amount, currency: 'USD' });
const text = 'sku,name,price,qty\nw-1,Widget,12.50,3\ng-2,Gadget,4,10\n';

test('parseCatalog builds an item per line, every price in USD', () => {
  assert.deepEqual(parseCatalog(text), [
    { sku: 'w-1', name: 'Widget', price: usd(12.5), qty: 3 },
    { sku: 'g-2', name: 'Gadget', price: usd(4), qty: 10 },
  ]);
});

test('toCsv writes the same columns with two decimals', () => {
  assert.equal(toCsv(parseCatalog(text)), 'sku,name,price,qty\nw-1,Widget,12.50,3\ng-2,Gadget,4.00,10\n');
});
EOF
cat > test/invoice.test.js <<'EOF'
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { renderInvoice } from '../src/billing/invoice.js';
import { makeItem } from '../src/models/item.js';

const usd = (amount) => ({ amount, currency: 'USD' });

test('renderInvoice writes a line per item and a total', () => {
  const lines = renderInvoice([
    makeItem({ sku: 'a1', name: 'Axle', price: usd(12.5), qty: 2 }),
    makeItem({ sku: 'b2', name: 'Bolt', price: usd(0.75), qty: 4 }),
  ]);
  assert.deepEqual(lines, ['Axle x2 @ 12.50 USD', 'Bolt x4 @ 0.75 USD', 'Total: 28.00']);
});

test('renderInvoice of nothing is just a zero total', () => {
  assert.deepEqual(renderInvoice([]), ['Total: 0.00']);
});
EOF
cat > test/item.test.js <<'EOF'
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isItem, makeItem } from '../src/models/item.js';

const usd = (amount) => ({ amount, currency: 'USD' });

test('makeItem builds a frozen item with an amount and a currency', () => {
  const item = makeItem({ sku: 'a1', name: 'Widget', price: usd(10), qty: 2 });
  assert.deepEqual(item, { sku: 'a1', name: 'Widget', price: usd(10), qty: 2 });
  assert.ok(Object.isFrozen(item));
});

test('makeItem defaults the name to the sku and the quantity to 1', () => {
  const item = makeItem({ sku: 'a1', price: usd(3.5) });
  assert.equal(item.name, 'a1');
  assert.equal(item.qty, 1);
});

test('makeItem refuses a bare number, a negative amount and a bad currency', () => {
  assert.throws(() => makeItem({ sku: 'a1', price: 10 }), TypeError);
  assert.throws(() => makeItem({ sku: 'a1', price: usd(-1) }), TypeError);
  assert.throws(() => makeItem({ sku: 'a1', price: { amount: 10, currency: 'usd' } }), TypeError);
  assert.throws(() => makeItem({ sku: 'a1', price: { amount: 10 } }), TypeError);
});

test('isItem tells an item from other values', () => {
  assert.equal(isItem(makeItem({ sku: 'a1', price: usd(5) })), true);
  assert.equal(isItem({ sku: 'a1', price: 5, qty: 1 }), false);
  assert.equal(isItem(null), false);
});
EOF
cat > test/load.test.js <<'EOF'
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadItems } from '../src/data/load.js';

const total = (items) => Math.round(items.reduce((sum, item) => sum + item.price.amount * item.qty, 0) * 100) / 100;

test('the catalog loads', () => {
  const items = loadItems('data/catalog.json');
  assert.equal(items.length, 6);
  assert.deepEqual(items[0].price, { amount: 12.5, currency: 'USD' });
  assert.equal(total(items), 559.98);
});

test('the sale list loads', () => {
  const items = loadItems('data/seasonal/sale.json');
  assert.equal(items.length, 4);
  assert.deepEqual(items[1].price, { amount: 45.5, currency: 'USD' });
});

test('the sample cart loads', () => {
  const items = loadItems('fixtures/cart/sample-cart.json');
  assert.equal(items.length, 3);
  assert.deepEqual(items[2].price, { amount: 3.5, currency: 'USD' });
});

test('the pending orders load', () => {
  const items = loadItems('samples/orders/pending.json');
  assert.equal(items.length, 3);
  assert.deepEqual(items[0].price, { amount: 99.99, currency: 'USD' });
});
EOF
cat > test/search.test.js <<'EOF'
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cheapest, findBySku, withinBudget } from '../src/catalog/search.js';
import { makeItem } from '../src/models/item.js';

const usd = (amount) => ({ amount, currency: 'USD' });

const items = [
  makeItem({ sku: 'b2', name: 'Bolt', price: usd(4) }),
  makeItem({ sku: 'a1', name: 'Axle', price: usd(12.5) }),
  makeItem({ sku: 'c3', name: 'Cog', price: usd(4) }),
  makeItem({ sku: 'd4', name: 'Drum', price: usd(30) }),
];

test('cheapest lists the lowest prices first and breaks ties by sku', () => {
  assert.deepEqual(cheapest(items, 3).map((item) => item.sku), ['b2', 'c3', 'a1']);
});

test('withinBudget keeps items that cost no more than the budget', () => {
  assert.deepEqual(withinBudget(items, 12.5).map((item) => item.sku), ['b2', 'a1', 'c3']);
  assert.deepEqual(withinBudget(items, 1), []);
});

test('findBySku finds an item or returns undefined', () => {
  assert.equal(findBySku(items, 'd4').name, 'Drum');
  assert.equal(findBySku(items, 'zz'), undefined);
});
EOF
cat > test/summary.test.js <<'EOF'
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makeItem } from '../src/models/item.js';
import { byPriceBand, priceStats } from '../src/reports/summary.js';

const usd = (amount) => ({ amount, currency: 'USD' });

const items = [
  makeItem({ sku: 'a1', price: usd(2) }),
  makeItem({ sku: 'b2', price: usd(5) }),
  makeItem({ sku: 'c3', price: usd(9.5) }),
];

test('priceStats gives the lowest, highest and average price', () => {
  assert.deepEqual(priceStats(items), { min: 2, max: 9.5, average: 5.5 });
  assert.deepEqual(priceStats([]), { min: 0, max: 0, average: 0 });
});

test('byPriceBand splits skus at the edge price', () => {
  assert.deepEqual(byPriceBand(items, 5), { low: ['a1'], high: ['b2', 'c3'] });
});
EOF
cat > test/totals.test.js <<'EOF'
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyDiscount, cartTotal } from '../src/cart/totals.js';
import { makeItem } from '../src/models/item.js';

const usd = (amount) => ({ amount, currency: 'USD' });

const items = [
  makeItem({ sku: 'a1', name: 'Axle', price: usd(12.5), qty: 2 }),
  makeItem({ sku: 'b2', name: 'Bolt', price: usd(0.75), qty: 10 }),
];

test('cartTotal sums price times quantity', () => {
  assert.equal(cartTotal(items), 32.5);
  assert.equal(cartTotal([]), 0);
});

test('applyDiscount lowers every price by a percentage and keeps the rest', () => {
  const sale = applyDiscount(items, 20);
  assert.deepEqual(sale.map((item) => item.price), [usd(10), usd(0.6)]);
  assert.deepEqual(sale.map((item) => item.qty), [2, 10]);
  assert.deepEqual(items[0].price, usd(12.5));
});
EOF
node - <<'EOF'
const fs = require('node:fs');
const files = ['data/catalog.json', 'data/seasonal/sale.json', 'fixtures/cart/sample-cart.json', 'samples/orders/pending.json'];
for (const file of files) {
  const rows = JSON.parse(fs.readFileSync(file, 'utf8'));
  const next = rows.map((row) => ({ ...row, price: { amount: row.price, currency: 'USD' } }));
  fs.writeFileSync(file, JSON.stringify(next, null, 2) + '\n');
}
EOF
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "refactor: price is an amount and a currency"
