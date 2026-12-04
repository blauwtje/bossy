#!/usr/bin/env bash
set -euo pipefail
git init -q
git config user.name "Jane Doe"
git config user.email user@example.com
mkdir -p src test
cat > package.json <<'JSON'
{
  "name": "importer",
  "version": "1.0.0",
  "type": "module",
  "scripts": { "test": "node --test" }
}
JSON
cat > src/importer.js <<'JS'
export function importRows(text) {
  const [headerLine, ...lines] = text.trim().split('\n');
  const headers = headerLine.split(',');
  return lines.map((line) => {
    const cells = line.split(',');
    return Object.fromEntries(headers.map((name, i) => [name, cells[i] ?? '']));
  });
}
JS
cat > test/importer.test.js <<'JS'
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { importRows } from '../src/importer.js';

test('importRows maps each line to an object keyed by header', () => {
  const rows = importRows('id,name\n1,Ann\n2,Bo');
  assert.deepEqual(rows, [{ id: '1', name: 'Ann' }, { id: '2', name: 'Bo' }]);
});

test('importRows keeps a row that has an id', () => {
  assert.equal(importRows('id,name\n7,Cy').length, 1);
});
JS
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "chore(importer): add CSV importer"
