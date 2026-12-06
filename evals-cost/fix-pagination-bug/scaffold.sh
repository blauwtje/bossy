#!/usr/bin/env bash
set -euo pipefail
git init -q
git config user.name "Jane Doe"
git config user.email user@example.com
mkdir -p src test
cat > package.json <<'JSON'
{
  "name": "shop",
  "version": "1.0.0",
  "type": "module",
  "scripts": { "test": "node --test" }
}
JSON
cat > src/range.js <<'JS'
export function range(pageNumber, size, total) {
  const start = (pageNumber - 1) * size;
  const end = Math.min(start + size, total - 1);
  return { start, end };
}
JS
cat > src/count.js <<'JS'
export function pageCount(total, size) {
  return Math.ceil(total / size);
}
JS
cat > src/page.js <<'JS'
import { pageCount } from './count.js';
import { range } from './range.js';

export function page(items, pageNumber, size) {
  const { start, end } = range(pageNumber, size, items.length);
  return { items: items.slice(start, end), pageNumber, pages: pageCount(items.length, size) };
}
JS
cat > test/page.test.js <<'JS'
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { page } from '../src/page.js';

const items = [1, 2, 3, 4, 5, 6, 7];

test('the first page holds the first items', () => {
  assert.deepEqual(page(items, 1, 3).items, [1, 2, 3]);
});

test('the last page holds the remaining items', () => {
  assert.deepEqual(page(items, 3, 3).items, [7]);
});

test('the page count rounds up', () => {
  assert.equal(page(items, 1, 3).pages, 3);
});
JS
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "chore(shop): add paging"
