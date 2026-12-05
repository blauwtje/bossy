#!/usr/bin/env bash
set -euo pipefail
git init -q
git config user.name "Jane Doe"
git config user.email user@example.com
mkdir -p bin src test data docs/specs
cat > package.json <<'JSON'
{ "name": "shelf", "version": "1.0.0", "type": "module", "scripts": { "test": "node --test" } }
JSON
cat > data/loans.json <<'JSON'
[
  { "member": "ana", "title": "Dune", "due": "2026-10-15", "returned": null },
  { "member": "ben", "title": "Emma", "due": "2099-01-01", "returned": null }
]
JSON
cat > src/list.js <<'JS'
export function list(loans) {
  return loans.map((loan) => loan.member + ' ' + loan.title);
}
JS
cat > bin/shelf.js <<'JS'
import { readFileSync } from 'node:fs';
import { list } from '../src/list.js';

const loans = JSON.parse(readFileSync(new URL('../data/loans.json', import.meta.url), 'utf8'));
const command = process.argv[2];
if (command === 'list') console.log(list(loans).join('\n'));
else {
  console.error('usage: shelf list');
  process.exit(1);
}
JS
cat > test/overdue.test.js <<'JS'
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { overdue } from '../src/overdue.js';

test('overdue lists open loans past their due date', () => {
  const loans = [
    { member: 'ana', title: 'Dune', due: '2026-10-15', returned: null },
    { member: 'ben', title: 'Emma', due: '2099-01-01', returned: null },
  ];
  assert.deepEqual(overdue(loans, '2026-12-01'), ['ana Dune']);
});
JS
cat > docs/specs/overdue.md <<'MD'
# Overdue

## Goal

The librarian runs `node bin/shelf.js overdue` and sees each open loan past its due date.

## Acceptance

`node bin/shelf.js overdue` prints `ana Dune` for the sample data.

## Plan basis

Repository: this checkout
Branch: the current one
Commit check: node --check src/overdue.js

## Success criterion

Success criterion: node --test

## Tasks

### Task 1: list overdue loans
Depends on: none | Files: `src/overdue.js` | Data: loans from `data/loans.json` | Proof: node --test test/overdue.test.js
MD
git add -A
git commit -q -m "feat(shelf): add the overdue plan and its test"
