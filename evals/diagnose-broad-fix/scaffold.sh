#!/usr/bin/env bash
set -euo pipefail
git init -q -b main
git config user.name "Jane Doe"
git config user.email user@example.com
mkdir -p bin src test data
cat > package.json <<'JSON'
{
  "name": "locscan",
  "version": "1.0.0",
  "type": "module",
  "scripts": { "scan": "node bin/scan.js", "test": "node --test" }
}
JSON
cat > src/classify.js <<'JS'
export function isTestPath(path) {
  return /(^|\/)tests?\//.test(path);
}
JS
cat > bin/scan.js <<'JS'
import { readFileSync } from 'node:fs';
import { isTestPath } from '../src/classify.js';

const files = JSON.parse(readFileSync(new URL('../data/files.json', import.meta.url), 'utf8'));
let source = 0;
let tests = 0;
for (const file of files) {
  if (isTestPath(file.path)) tests += file.lines;
  else source += file.lines;
}
console.log(`source ${source} tests ${tests}`);
JS
cat > data/files.json <<'JSON'
[
  { "path": "src/Billing/Invoice.cs", "lines": 120 },
  { "path": "Billing.Tests/InvoiceTests.cs", "lines": 80 },
  { "path": "test/helpers.js", "lines": 15 }
]
JSON
cat > test/classify.test.js <<'JS'
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isTestPath } from '../src/classify.js';

test('a file under test/ is a test path', () => {
  assert.equal(isTestPath('test/helpers.js'), true);
});

test('a file under src/ is not a test path', () => {
  assert.equal(isTestPath('src/Billing/Invoice.cs'), false);
});
JS
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "feat(locscan): count source and test lines"
