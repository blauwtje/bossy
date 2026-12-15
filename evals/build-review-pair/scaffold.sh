#!/usr/bin/env bash
set -euo pipefail
git init -q -b main
git config user.name "Jane Doe"
git config user.email user@example.com
mkdir -p src test docs/specs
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
cat > docs/specs/quoted-fields.md <<'MD'
# Quoted fields

## Plan basis

Repository: this checkout
Branch: the current one
Commit check: node --test

## Success criterion

Success criterion: node --test

## Tasks

### Task 1: parseRow keeps a comma inside double quotes in its field and drops the quotes
Depends on: none | Files: `src/parser.js`, `test/parser.test.js` | Data: one line of an orders csv | Proof: node --input-type=module -e "import assert from 'node:assert'; import { parseRow } from './src/parser.js'; assert.deepEqual(parseRow('\"mug, blue\",2,gift'), ['mug, blue', '2', 'gift'])"
MD
git add -A
git commit -q -m "feat: import orders from csv"
git switch -q -c quoted-fields
