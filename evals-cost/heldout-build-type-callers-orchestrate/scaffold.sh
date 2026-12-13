#!/usr/bin/env bash
set -euo pipefail
git init -q -b main
git config user.name "Jane Doe"
git config user.email user@example.com
mkdir -p data data/seasonal fixtures/cart samples/orders src/billing src/cart src/catalog src/data src/import src/models src/reports test
cat > data/catalog.json <<'EOF'
[
  {
    "sku": "w-100",
    "name": "Widget",
    "price": 12.5,
    "qty": 4
  },
  {
    "sku": "g-200",
    "name": "Gadget",
    "price": 30,
    "qty": 1
  },
  {
    "sku": "z-300",
    "name": "Gizmo",
    "price": 7.25,
    "qty": 10
  },
  {
    "sku": "d-400",
    "name": "Doohickey",
    "price": 99.99,
    "qty": 2
  },
  {
    "sku": "s-500",
    "name": "Sprocket",
    "price": 3.5,
    "qty": 25
  },
  {
    "sku": "c-600",
    "name": "Cog",
    "price": 1.2,
    "qty": 100
  }
]
EOF
cat > data/seasonal/sale.json <<'EOF'
[
  {
    "sku": "w-100",
    "name": "Widget",
    "price": 10,
    "qty": 2
  },
  {
    "sku": "l-700",
    "name": "Lever",
    "price": 45.5,
    "qty": 1
  },
  {
    "sku": "b-800",
    "name": "Bolt",
    "price": 0.75,
    "qty": 200
  },
  {
    "sku": "g-200",
    "name": "Gadget",
    "price": 24,
    "qty": 3
  }
]
EOF
cat > fixtures/cart/sample-cart.json <<'EOF'
[
  {
    "sku": "w-100",
    "name": "Widget",
    "price": 12.5,
    "qty": 2
  },
  {
    "sku": "z-300",
    "name": "Gizmo",
    "price": 7.25,
    "qty": 4
  },
  {
    "sku": "s-500",
    "name": "Sprocket",
    "price": 3.5,
    "qty": 6
  }
]
EOF
cat > package.json <<'EOF'
{
  "name": "price-catalog",
  "version": "1.0.0",
  "type": "module",
  "scripts": { "test": "node --test" }
}
EOF
cat > samples/orders/pending.json <<'EOF'
[
  {
    "sku": "d-400",
    "name": "Doohickey",
    "price": 99.99,
    "qty": 1
  },
  {
    "sku": "l-700",
    "name": "Lever",
    "price": 45.5,
    "qty": 2
  },
  {
    "sku": "b-800",
    "name": "Bolt",
    "price": 0.75,
    "qty": 50
  }
]
EOF
cat > src/billing/invoice.js <<'EOF'
import { cartTotal } from '../cart/totals.js';

// One line per item, then the total.
export function renderInvoice(items) {
  const lines = items.map((item) => item.name + ' x' + item.qty + ' @ ' + item.price.toFixed(2));
  lines.push('Total: ' + cartTotal(items).toFixed(2));
  return lines;
}
EOF
cat > src/cart/totals.js <<'EOF'
import { makeItem } from '../models/item.js';

const round2 = (value) => Math.round(value * 100) / 100;

// What the cart costs: price times quantity, summed, to two decimals.
export function cartTotal(items) {
  return round2(items.reduce((sum, item) => sum + item.price * item.qty, 0));
}

// The same items with every price lowered by a percentage.
export function applyDiscount(items, percent) {
  return items.map((item) => makeItem({ ...item, price: round2(item.price * (1 - percent / 100)) }));
}
EOF
cat > src/catalog/search.js <<'EOF'
// The cheapest items first, ties broken by sku.
export function cheapest(items, count = 3) {
  return [...items].sort((a, b) => a.price - b.price || a.sku.localeCompare(b.sku)).slice(0, count);
}

// Items that cost no more than the budget.
export function withinBudget(items, budget) {
  return items.filter((item) => item.price <= budget);
}

export function findBySku(items, sku) {
  return items.find((item) => item.sku === sku);
}
EOF
cat > src/data/load.js <<'EOF'
import fs from 'node:fs';
import { makeItem } from '../models/item.js';

// Reads a JSON file holding a list of item records and builds each one.
export function loadItems(file) {
  const rows = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (!Array.isArray(rows)) throw new TypeError(file + ' does not hold a list');
  return rows.map((row) => makeItem(row));
}
EOF
cat > src/import/csv.js <<'EOF'
import { makeItem } from '../models/item.js';

// Reads "sku,name,price,qty" lines, the first line being the header.
export function parseCatalog(text) {
  const [, ...lines] = text.trim().split('\n');
  return lines.filter((line) => line.trim() !== '').map((line) => {
    const [sku, name, price, qty] = line.split(',').map((part) => part.trim());
    return makeItem({ sku, name, price: Number(price), qty: Number(qty) });
  });
}

// Writes the same columns back, the price with two decimals.
export function toCsv(items) {
  const rows = items.map((item) => [item.sku, item.name, item.price.toFixed(2), item.qty].join(','));
  return ['sku,name,price,qty', ...rows].join('\n') + '\n';
}
EOF
cat > src/models/item.js <<'EOF'
/**
 * An item record, as every part of the project reads and builds it.
 * @typedef {object} Item
 * @property {string} sku
 * @property {string} name
 * @property {number} price  a number of dollars
 * @property {number} qty
 */

// Builds an item and refuses a record that is not shaped like one.
export function makeItem({ sku, name, price, qty = 1 }) {
  if (typeof sku !== 'string' || sku === '') throw new TypeError('sku must be a non-empty string');
  if (typeof price !== 'number' || !Number.isFinite(price) || price < 0) {
    throw new TypeError('price must be a non-negative number');
  }
  if (!Number.isInteger(qty) || qty < 0) throw new TypeError('qty must be a non-negative integer');
  return Object.freeze({ sku, name: String(name ?? sku), price, qty });
}

// True for a value that looks like an item as makeItem builds it.
export function isItem(value) {
  return value !== null
    && typeof value === 'object'
    && typeof value.sku === 'string'
    && typeof value.price === 'number'
    && Number.isInteger(value.qty);
}
EOF
cat > src/reports/summary.js <<'EOF'
// Lowest, highest and average price, the average to two decimals.
export function priceStats(items) {
  if (items.length === 0) return { min: 0, max: 0, average: 0 };
  const prices = items.map((item) => item.price);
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
    low: items.filter((item) => item.price < edge).map((item) => item.sku),
    high: items.filter((item) => item.price >= edge).map((item) => item.sku),
  };
}
EOF
cat > test/csv.test.js <<'EOF'
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseCatalog, toCsv } from '../src/import/csv.js';

const text = 'sku,name,price,qty\nw-1,Widget,12.50,3\ng-2,Gadget,4,10\n';

test('parseCatalog builds an item per line', () => {
  assert.deepEqual(parseCatalog(text), [
    { sku: 'w-1', name: 'Widget', price: 12.5, qty: 3 },
    { sku: 'g-2', name: 'Gadget', price: 4, qty: 10 },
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

test('renderInvoice writes a line per item and a total', () => {
  const lines = renderInvoice([
    makeItem({ sku: 'a1', name: 'Axle', price: 12.5, qty: 2 }),
    makeItem({ sku: 'b2', name: 'Bolt', price: 0.75, qty: 4 }),
  ]);
  assert.deepEqual(lines, ['Axle x2 @ 12.50', 'Bolt x4 @ 0.75', 'Total: 28.00']);
});

test('renderInvoice of nothing is just a zero total', () => {
  assert.deepEqual(renderInvoice([]), ['Total: 0.00']);
});
EOF
cat > test/item.test.js <<'EOF'
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isItem, makeItem } from '../src/models/item.js';

test('makeItem builds a frozen item with a numeric price', () => {
  const item = makeItem({ sku: 'a1', name: 'Widget', price: 10, qty: 2 });
  assert.deepEqual(item, { sku: 'a1', name: 'Widget', price: 10, qty: 2 });
  assert.ok(Object.isFrozen(item));
});

test('makeItem defaults the name to the sku and the quantity to 1', () => {
  const item = makeItem({ sku: 'a1', price: 3.5 });
  assert.equal(item.name, 'a1');
  assert.equal(item.qty, 1);
});

test('makeItem refuses a price that is not a non-negative number', () => {
  assert.throws(() => makeItem({ sku: 'a1', price: '10' }), TypeError);
  assert.throws(() => makeItem({ sku: 'a1', price: -1 }), TypeError);
});

test('isItem tells an item from other values', () => {
  assert.equal(isItem(makeItem({ sku: 'a1', price: 5 })), true);
  assert.equal(isItem({ sku: 'a1', price: 'free', qty: 1 }), false);
  assert.equal(isItem(null), false);
});
EOF
cat > test/load.test.js <<'EOF'
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadItems } from '../src/data/load.js';

const total = (items) => Math.round(items.reduce((sum, item) => sum + item.price * item.qty, 0) * 100) / 100;

test('the catalog loads', () => {
  const items = loadItems('data/catalog.json');
  assert.equal(items.length, 6);
  assert.equal(items[0].price, 12.5);
  assert.equal(total(items), 559.98);
});

test('the sale list loads', () => {
  const items = loadItems('data/seasonal/sale.json');
  assert.equal(items.length, 4);
  assert.equal(items[1].price, 45.5);
});

test('the sample cart loads', () => {
  const items = loadItems('fixtures/cart/sample-cart.json');
  assert.equal(items.length, 3);
  assert.equal(items[2].price, 3.5);
});

test('the pending orders load', () => {
  const items = loadItems('samples/orders/pending.json');
  assert.equal(items.length, 3);
  assert.equal(items[0].price, 99.99);
});
EOF
cat > test/search.test.js <<'EOF'
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cheapest, findBySku, withinBudget } from '../src/catalog/search.js';
import { makeItem } from '../src/models/item.js';

const items = [
  makeItem({ sku: 'b2', name: 'Bolt', price: 4 }),
  makeItem({ sku: 'a1', name: 'Axle', price: 12.5 }),
  makeItem({ sku: 'c3', name: 'Cog', price: 4 }),
  makeItem({ sku: 'd4', name: 'Drum', price: 30 }),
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

const items = [
  makeItem({ sku: 'a1', price: 2 }),
  makeItem({ sku: 'b2', price: 5 }),
  makeItem({ sku: 'c3', price: 9.5 }),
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

const items = [
  makeItem({ sku: 'a1', name: 'Axle', price: 12.5, qty: 2 }),
  makeItem({ sku: 'b2', name: 'Bolt', price: 0.75, qty: 10 }),
];

test('cartTotal sums price times quantity', () => {
  assert.equal(cartTotal(items), 32.5);
  assert.equal(cartTotal([]), 0);
});

test('applyDiscount lowers every price by a percentage and keeps the rest', () => {
  const sale = applyDiscount(items, 20);
  assert.deepEqual(sale.map((item) => item.price), [10, 0.6]);
  assert.deepEqual(sale.map((item) => item.qty), [2, 10]);
  assert.equal(items[0].price, 12.5);
});
EOF
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "chore: add price-catalog"
