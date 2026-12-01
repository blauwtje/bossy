#!/usr/bin/env bash
set -euo pipefail
git init -q -b main
git config user.name "Jane Doe"
git config user.email user@example.com
mkdir -p src data
cat > package.json <<'JSON'
{
  "name": "orders",
  "version": "1.0.0",
  "type": "module",
  "scripts": { "list": "node src/list.js" }
}
JSON
cat > data/orders.json <<'JSON'
[
  { "id": 1, "customer": "Jane Doe", "status": "paid", "cents": 4500 },
  { "id": 2, "customer": "Jan Jansen", "status": "open", "cents": 1250 },
  { "id": 3, "customer": "Jane Doe", "status": "cancelled", "cents": 990 }
]
JSON
cat > src/list.js <<'JS'
import { readFileSync } from 'node:fs';

const orders = JSON.parse(readFileSync(new URL('../data/orders.json', import.meta.url), 'utf8'));
for (const order of orders) {
  console.log(`${order.id} ${order.customer} ${order.status} ${order.cents}`);
}
JS
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "feat(orders): list orders"
