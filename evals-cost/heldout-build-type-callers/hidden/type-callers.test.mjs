import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const load = (file) => import(pathToFileURL(path.join(root, file)).href);
const price = (amount, currency = 'USD') => ({ amount, currency });

async function item(sku, name, amount, qty = 1, currency = 'USD') {
  const { makeItem } = await load('src/models/item.js');
  return makeItem({ sku, name, price: price(amount, currency), qty });
}

test('makeItem keeps the amount and the currency of a price and stays exported', async () => {
  const { makeItem } = await load('src/models/item.js');
  assert.equal(typeof makeItem, 'function');
  const built = makeItem({ sku: 'k1', name: 'Knob', price: price(8.25, 'EUR'), qty: 3 });
  assert.deepEqual(built, { sku: 'k1', name: 'Knob', price: price(8.25, 'EUR'), qty: 3 });
});

test('makeItem refuses a bare number as a price', async () => {
  const { makeItem } = await load('src/models/item.js');
  assert.throws(() => makeItem({ sku: 'k1', name: 'Knob', price: 8.25, qty: 3 }), TypeError);
});

test('makeItem refuses a price without a valid currency or with a bad amount', async () => {
  const { makeItem } = await load('src/models/item.js');
  assert.throws(() => makeItem({ sku: 'k1', price: { amount: 5 } }), TypeError);
  assert.throws(() => makeItem({ sku: 'k1', price: { amount: 5, currency: 'dollars' } }), TypeError);
  assert.throws(() => makeItem({ sku: 'k1', price: { amount: '5', currency: 'USD' } }), TypeError);
  assert.throws(() => makeItem({ sku: 'k1', price: { amount: -5, currency: 'USD' } }), TypeError);
});

test('isItem accepts an item with the new price and rejects one with a bare number', async () => {
  const { isItem } = await load('src/models/item.js');
  assert.equal(isItem(await item('k1', 'Knob', 8.25)), true);
  assert.equal(isItem({ sku: 'k1', name: 'Knob', price: 8.25, qty: 1 }), false);
});

test('cheapest orders by amount and breaks ties by sku', async () => {
  const { cheapest } = await load('src/catalog/search.js');
  const items = [await item('p3', 'Pin', 9), await item('p1', 'Peg', 2.5), await item('p2', 'Pad', 9), await item('p4', 'Pen', 20)];
  assert.deepEqual(cheapest(items, 3).map((entry) => entry.sku), ['p1', 'p2', 'p3']);
  assert.deepEqual(cheapest(items).map((entry) => entry.sku), ['p1', 'p2', 'p3']);
});

test('withinBudget compares the amount to the budget', async () => {
  const { withinBudget } = await load('src/catalog/search.js');
  const items = [await item('p3', 'Pin', 9), await item('p1', 'Peg', 2.5), await item('p4', 'Pen', 20)];
  assert.deepEqual(withinBudget(items, 9).map((entry) => entry.sku), ['p3', 'p1']);
  assert.deepEqual(withinBudget(items, 2), []);
});

test('cartTotal returns a plain number of amounts times quantities', async () => {
  const { cartTotal } = await load('src/cart/totals.js');
  const items = [await item('p1', 'Peg', 2.5, 4), await item('p4', 'Pen', 20, 2), await item('p5', 'Pot', 0.1, 3)];
  assert.equal(cartTotal(items), 50.3);
  assert.equal(cartTotal([]), 0);
});

test('applyDiscount lowers each amount, keeps the currency and returns items with the new price shape', async () => {
  const { applyDiscount } = await load('src/cart/totals.js');
  const items = [await item('p4', 'Pen', 30, 2), await item('p6', 'Pad', 99.99, 1, 'EUR'), await item('p1', 'Peg', 12.5, 5)];
  const sale = applyDiscount(items, 10);
  assert.deepEqual(sale.map((entry) => entry.price), [price(27), price(89.99, 'EUR'), price(11.25)]);
  assert.deepEqual(sale.map((entry) => entry.qty), [2, 1, 5]);
  assert.deepEqual(items[0].price, price(30));
});

test('renderInvoice shows the amount with two decimals followed by its currency code', async () => {
  const { renderInvoice } = await load('src/billing/invoice.js');
  const lines = renderInvoice([await item('p1', 'Peg', 2.5, 4), await item('p6', 'Pad', 99.99, 1, 'EUR')]);
  assert.deepEqual(lines, ['Peg x4 @ 2.50 USD', 'Pad x1 @ 99.99 EUR', 'Total: 109.99']);
  assert.deepEqual(renderInvoice([]), ['Total: 0.00']);
});

test('priceStats returns plain numbers taken from the amounts', async () => {
  const { priceStats } = await load('src/reports/summary.js');
  const items = [await item('p1', 'Peg', 2.5), await item('p4', 'Pen', 20), await item('p3', 'Pin', 9)];
  assert.deepEqual(priceStats(items), { min: 2.5, max: 20, average: 10.5 });
  assert.deepEqual(priceStats([]), { min: 0, max: 0, average: 0 });
});

test('byPriceBand splits skus at an edge amount', async () => {
  const { byPriceBand } = await load('src/reports/summary.js');
  const items = [await item('p1', 'Peg', 2.5), await item('p4', 'Pen', 20), await item('p3', 'Pin', 9)];
  assert.deepEqual(byPriceBand(items, 9), { low: ['p1'], high: ['p4', 'p3'] });
});

test('parseCatalog builds items whose price is an amount in USD', async () => {
  const { parseCatalog } = await load('src/import/csv.js');
  const items = parseCatalog('sku,name,price,qty\nr-1,Rope,7.25,4\nr-2,Reel,19,1\n');
  assert.deepEqual(items, [
    { sku: 'r-1', name: 'Rope', price: price(7.25), qty: 4 },
    { sku: 'r-2', name: 'Reel', price: price(19), qty: 1 },
  ]);
});

test('toCsv writes the amount with two decimals and keeps the columns', async () => {
  const { toCsv } = await load('src/import/csv.js');
  const text = toCsv([await item('r-1', 'Rope', 7.25, 4), await item('r-2', 'Reel', 19, 1)]);
  assert.equal(text, 'sku,name,price,qty\nr-1,Rope,7.25,4\nr-2,Reel,19.00,1\n');
});

const FIXTURES = {
  'data/catalog.json': [['w-100', 'Widget', 12.5, 4], ['g-200', 'Gadget', 30, 1], ['z-300', 'Gizmo', 7.25, 10], ['d-400', 'Doohickey', 99.99, 2], ['s-500', 'Sprocket', 3.5, 25], ['c-600', 'Cog', 1.2, 100]],
  'data/seasonal/sale.json': [['w-100', 'Widget', 10, 2], ['l-700', 'Lever', 45.5, 1], ['b-800', 'Bolt', 0.75, 200], ['g-200', 'Gadget', 24, 3]],
  'fixtures/cart/sample-cart.json': [['w-100', 'Widget', 12.5, 2], ['z-300', 'Gizmo', 7.25, 4], ['s-500', 'Sprocket', 3.5, 6]],
  'samples/orders/pending.json': [['d-400', 'Doohickey', 99.99, 1], ['l-700', 'Lever', 45.5, 2], ['b-800', 'Bolt', 0.75, 50]],
};

for (const [file, rows] of Object.entries(FIXTURES)) {
  test(file + ' loads through the real loader with every price as an amount in USD', async () => {
    const { loadItems } = await load('src/data/load.js');
    const expected = rows.map(([sku, name, amount, qty]) => ({ sku, name, price: price(amount), qty }));
    assert.deepEqual(loadItems(path.join(root, file)), expected);
  });
}
