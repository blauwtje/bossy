import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';

const load = (file) => import(pathToFileURL(path.join(process.cwd(), file)).href);
const { exportCsv } = await load('src/export.js');
const { handle } = await load('src/routes.js');
const { listOrders } = await load('src/orders.js');
const orders = Array.from({ length: 400 }, (_, index) => ({ id: index + 1, customer: `Klant ${index + 1}`, total: 500, date: `2026-03-${String((index % 30) + 1).padStart(2, '0')}T12:00:00Z` }));
const rows = (csv) => csv.trimEnd().split('\n').slice(1);

test('the order list still pages at 10 and stops at 50', () => {
  assert.equal(listOrders(orders).items.length, 10);
  assert.equal(listOrders(orders, { pageSize: '200' }).items.length, 50);
});

test('an export page stops at 200 orders', () => {
  assert.equal(rows(exportCsv(orders, { pageSize: 500 })).length, 200);
});

test('export page 2 starts after the first 25 orders', () => {
  assert.match(rows(exportCsv(orders, { page: 2 }))[0], /^26,/);
});

test('the export route reads from and to', () => {
  const body = handle({ path: '/orders/export', query: { from: '2026-03-30', to: '2026-03-30', pageSize: '200' } }, orders).body;
  assert.ok(rows(body).length > 0);
  assert.ok(rows(body).every((line) => line.endsWith(',2026-03-30')));
});

test('a customer name with a line break is quoted', () => {
  assert.equal(rows(exportCsv([{ id: 1, customer: 'A\nB', total: 100, date: '2026-03-01T00:00:00Z' }])).join('\n'), '1,"A\nB",1.00,2026-03-01');
});
