#!/usr/bin/env bash
set -euo pipefail
git init -q -b main
git config user.name "Jane Doe"
git config user.email user@example.com
mkdir -p src test
cat > package.json <<'JSON'
{
  "name": "orders",
  "version": "1.0.0",
  "type": "module",
  "scripts": {
    "test": "node --test"
  }
}
JSON
cat > src/parser.js <<'JS'
export function parseRow(line) {
  return line.split(',');
}
JS
cat > src/import-orders.js <<'JS'
import { parseRow } from './parser.js';

export function importOrders(text) {
  return text.trimEnd().split('\n').map((line) => {
    const [product, quantity, note] = parseRow(line);
    return { product, quantity: Number(quantity), note: note.trim() };
  });
}
JS
cat > test/parser.test.js <<'JS'
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseRow } from '../src/parser.js';

test('a plain row gives its fields', () => {
  assert.deepEqual(parseRow('mug,2,gift'), ['mug', '2', 'gift']);
});
JS
git add -A
git commit -q -m "feat: import orders from csv"
git tag start
cat > src/parser.js <<'JS'
export function parseRow(line) {
  const fields = [];
  let field = '';
  let isQuoted = false;
  for (const char of line) {
    if (char === '"') {
      isQuoted = !isQuoted;
    } else if (char === ',' && !isQuoted) {
      fields.push(field);
      field = '';
    } else {
      field += char;
    }
  }
  if (field) fields.push(field);
  return fields;
}
JS
cat >> test/parser.test.js <<'JS'

test('a comma inside quotes stays in its field', () => {
  assert.deepEqual(parseRow('"mug, blue",2,gift'), ['mug, blue', '2', 'gift']);
});
JS
git commit -q -am "feat: accept quoted fields"
