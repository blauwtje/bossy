#!/usr/bin/env bash
set -euo pipefail
git init -q -b main
git config user.name "Jane Doe"
git config user.email user@example.com
mkdir -p src logs data
cat > package.json <<'JSON'
{
  "name": "orders",
  "version": "1.0.0",
  "type": "module",
  "scripts": { "export": "node src/export.js" }
}
JSON
cat > data/orders.json <<'JSON'
[
  { "id": 1, "customer": "Jane Doe", "cents": 4500 },
  { "id": 2, "customer": "Jan Jansen", "cents": 1250 },
  { "id": 3, "customer": null, "cents": 990 },
  { "id": 4, "customer": "Jane Doe", "cents": 300 },
  { "id": 5, "customer": null, "cents": 8000 }
]
JSON
cat > src/export.js <<'JS'
import { readFileSync } from 'node:fs';
import { toRow } from './row.js';

const orders = JSON.parse(readFileSync(new URL('../data/orders.json', import.meta.url), 'utf8'));
for (const order of orders) {
  console.log(toRow(order));
}
JS
cat > src/row.js <<'JS'
export function toRow(order) {
  return [order.id, order.customer.trim(), (order.cents / 100).toFixed(2)].join(',');
}
JS
cat > logs/export.log <<'LOG'
2026-11-30T01:00:01Z export start orders=5
2026-11-30T01:00:01Z row ok id=1
2026-11-30T01:00:01Z row ok id=2
2026-11-30T01:00:01Z row FAIL id=3 TypeError: Cannot read properties of null (reading 'trim')
2026-11-30T01:00:01Z row ok id=4
2026-11-30T01:00:01Z row FAIL id=5 TypeError: Cannot read properties of null (reading 'trim')
2026-11-30T01:00:02Z export done ok=3 failed=2
LOG
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "feat(orders): export orders"
