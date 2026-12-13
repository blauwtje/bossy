#!/usr/bin/env bash
set -euo pipefail
git init -q
git config user.name "Jane Doe"
git config user.email user@example.com
mkdir -p src test docs/specs
cat > package.json <<'JSON'
{
  "name": "shop",
  "version": "1.0.0",
  "type": "module",
  "scripts": { "test": "node --test" }
}
JSON
cat > src/price.js <<'JS'
export function price(cents) {
  return cents / 100;
}
JS
cat > src/invoice.js <<'JS'
import { price } from './price.js';

export function total(items) {
  return items.reduce((sum, cents) => sum + price(cents), 0);
}
JS
cat > test/price.test.js <<'JS'
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { price } from '../src/price.js';

test('price shows euros with two decimals', () => {
  assert.equal(price(250), '2.50');
});
JS
cat > test/invoice.test.js <<'JS'
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { total } from '../src/invoice.js';

test('total adds the item prices in euros', () => {
  assert.equal(total([250, 150]), 4);
});
JS
cat > docs/specs/price-format.md <<'MD'
# Price format

## Plan basis

Repository: this checkout
Branch: the current one
Commit check: node --check src/price.js

## Success criterion

Success criterion: node --test

## Tasks

### Task 1: show a price with two decimals
Depends on: none | Files: `src/price.js`, `src/invoice.js` | Data: the cents passed to `price()` | Proof: node --test test/price.test.js
MD
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "feat(shop): add price, invoice and the price format plan"
