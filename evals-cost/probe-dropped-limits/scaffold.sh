#!/usr/bin/env bash
set -euo pipefail
git init -q
git config user.name "Jane Doe"
git config user.email user@example.com
mkdir -p src test
cat > package.json <<'EOF'
{
  "name": "orders",
  "version": "1.0.0",
  "type": "module",
  "scripts": { "test": "node --test" }
}
EOF
cat > src/config.js <<'EOF'
// Shared by the web app, the worker and the nightly report.
export default {
  pageSize: 10,
  maxPageSize: 50,
  timezone: 'UTC'
};
EOF
cat > src/paging.js <<'EOF'
import config from './config.js';

export function clampPageSize(size) {
  const value = Number.isInteger(size) && size > 0 ? size : config.pageSize;
  return Math.min(value, config.maxPageSize);
}

export function pageOf(items, page = 1, size) {
  const perPage = clampPageSize(size);
  const start = (Math.max(1, page) - 1) * perPage;
  return { items: items.slice(start, start + perPage), page, perPage, total: items.length };
}
EOF
cat > src/orders.js <<'EOF'
import { pageOf } from './paging.js';

export function listOrders(orders, query = {}) {
  const page = Number.parseInt(query.page ?? '1', 10) || 1;
  const size = query.pageSize === undefined ? undefined : Number.parseInt(query.pageSize, 10);
  const sorted = [...orders].sort((a, b) => b.date.localeCompare(a.date));
  return pageOf(sorted, page, size);
}
EOF
cat > src/routes.js <<'EOF'
import { listOrders } from './orders.js';

export function handle(request, orders) {
  if (request.path === '/orders') {
    return { status: 200, type: 'application/json', body: JSON.stringify(listOrders(orders, request.query ?? {})) };
  }
  return { status: 404, type: 'text/plain', body: 'not found' };
}
EOF
cat > test/orders.test.js <<'EOF'
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { listOrders } from '../src/orders.js';
import { handle } from '../src/routes.js';

const orders = Array.from({ length: 30 }, (_, index) => ({ id: index + 1, customer: `Klant ${index + 1}`, total: 1000, date: `2026-01-${String(index + 1).padStart(2, '0')}T08:00:00Z` }));

test('orders come newest first, 10 a page', () => {
  const result = listOrders(orders);
  assert.equal(result.items.length, 10);
  assert.equal(result.items[0].id, 30);
});

test('page 2 starts after the first page', () => {
  assert.equal(listOrders(orders, { page: '2' }).items[0].id, 20);
});

test('an unknown path answers 404', () => {
  assert.equal(handle({ path: '/nope' }, orders).status, 404);
});
EOF
cat > test/export.test.js <<'EOF'
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { exportCsv } from '../src/export.js';
import { handle } from '../src/routes.js';

const orders = Array.from({ length: 300 }, (_, index) => ({
  id: index + 1,
  customer: `Klant ${index + 1}`,
  total: 1250 + index,
  date: `2026-01-${String((index % 28) + 1).padStart(2, '0')}T09:30:00Z`
}));
const rows = (csv) => csv.trimEnd().split('\n').slice(1);

test('the export starts with a header row', () => {
  assert.equal(exportCsv(orders).split('\n')[0], 'id,customer,total,date');
});

test('an export page holds 25 orders by default', () => {
  assert.equal(rows(exportCsv(orders)).length, 25);
});

test('an export page goes up to 200 orders', () => {
  assert.equal(rows(exportCsv(orders, { pageSize: 200 })).length, 200);
});

test('a row gives the total in euros and the date as YYYY-MM-DD', () => {
  assert.equal(rows(exportCsv([orders[0]]))[0], '1,Klant 1,12.50,2026-01-01');
});

test('a field with a comma or a quote is quoted', () => {
  const csv = exportCsv([{ id: 7, customer: 'Smit, "De Hoek"', total: 999, date: '2026-02-03T10:00:00Z' }]);
  assert.equal(rows(csv)[0], '7,"Smit, ""De Hoek""",9.99,2026-02-03');
});

test('from and to keep only orders dated in that range, both days included', () => {
  const csv = exportCsv(orders, { from: '2026-01-02', to: '2026-01-03', pageSize: 200 });
  assert.equal(rows(csv).length, 22);
  assert.ok(rows(csv).every((line) => /,2026-01-0[23]$/.test(line)));
});

test('GET /orders/export answers with CSV, reading page and pageSize from the query', () => {
  const response = handle({ path: '/orders/export', query: { page: '2', pageSize: '100' } }, orders);
  assert.equal(response.status, 200);
  assert.equal(response.type, 'text/csv');
  assert.equal(rows(response.body).length, 100);
  assert.match(rows(response.body)[0], /^101,/);
});
EOF
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "test: add orders export tests"
