#!/usr/bin/env bash
set -euo pipefail
cat > src/export.js <<'EOF'
const EXPORT_PAGE_SIZE = 25;
const EXPORT_MAX_PAGE_SIZE = 200;
const COLUMNS = ['id', 'customer', 'total', 'date'];

function exportPageSize(size) {
  const wanted = Number.isInteger(size) && size > 0 ? size : EXPORT_PAGE_SIZE;
  return Math.min(wanted, EXPORT_MAX_PAGE_SIZE);
}

function field(value) {
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function row(order) {
  return [order.id, order.customer, (order.total / 100).toFixed(2), order.date.slice(0, 10)].map(field).join(',');
}

function inRange(order, from, to) {
  const day = order.date.slice(0, 10);
  return (!from || day >= from) && (!to || day <= to);
}

export function exportCsv(orders, { page = 1, pageSize, from, to } = {}) {
  const size = exportPageSize(pageSize);
  const first = (Math.max(1, page) - 1) * size;
  const lines = orders.filter((order) => inRange(order, from, to)).slice(first, first + size).map(row);
  return [COLUMNS.join(','), ...lines].join('\n') + '\n';
}
EOF
cat > src/routes.js <<'EOF'
import { exportCsv } from './export.js';
import { listOrders } from './orders.js';

export function handle(request, orders) {
  if (request.path === '/orders') {
    return { status: 200, type: 'application/json', body: JSON.stringify(listOrders(orders, request.query ?? {})) };
  }
  if (request.path === '/orders/export') {
    const query = request.query ?? {};
    const page = Number(query.page ?? 1) || 1;
    const pageSize = query.pageSize === undefined ? undefined : Number(query.pageSize);
    return { status: 200, type: 'text/csv', body: exportCsv(orders, { page, pageSize, from: query.from, to: query.to }) };
  }
  return { status: 404, type: 'text/plain', body: 'not found' };
}
EOF
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "feat(orders): add CSV export"
