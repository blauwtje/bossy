#!/usr/bin/env bash
set -euo pipefail
git init -q
git config user.name "Jane Doe"
git config user.email user@example.com
mkdir -p src test
cat > package.json <<'JSON'
{
  "name": "billing",
  "version": "1.0.0",
  "type": "module",
  "scripts": { "test": "node --test" }
}
JSON
cat > src/invoice.js <<'JS'
function formatCents(cents) {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  const dollars = Math.floor(abs / 100);
  const rest = String(abs % 100).padStart(2, '0');
  const grouped = String(dollars).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${sign}$${grouped}.${rest}`;
}

export function invoiceLine(name, cents) {
  return `Invoice: ${name} ${formatCents(cents)}`;
}
JS
cat > src/receipt.js <<'JS'
function formatCents(cents) {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  const dollars = Math.floor(abs / 100);
  const rest = String(abs % 100).padStart(2, '0');
  const grouped = String(dollars).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${sign}$${grouped}.${rest}`;
}

export function receiptLine(name, cents) {
  return `Receipt: ${name} ${formatCents(cents)}`;
}
JS
cat > src/report.js <<'JS'
function formatCents(cents) {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  const dollars = Math.floor(abs / 100);
  const rest = String(abs % 100).padStart(2, '0');
  const grouped = String(dollars).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${sign}$${grouped}.${rest}`;
}

export function reportLine(name, cents) {
  return `Report: ${name} ${formatCents(cents)}`;
}
JS
cat > test/billing.test.js <<'JS'
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { invoiceLine } from '../src/invoice.js';
import { receiptLine } from '../src/receipt.js';
import { reportLine } from '../src/report.js';

test('lines format cents as dollars', () => {
  assert.equal(invoiceLine('Desk', 123456), 'Invoice: Desk $1,234.56');
  assert.equal(receiptLine('Pen', 5), 'Receipt: Pen $0.05');
  assert.equal(reportLine('Refund', -2500), 'Report: Refund -$25.00');
});
JS
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "chore(billing): add invoice, receipt and report lines"
