#!/usr/bin/env bash
set -euo pipefail
git init -q
git config user.name "Jane Doe"
git config user.email user@example.com
mkdir -p src test
cat > package.json <<'JSON'
{
  "name": "items",
  "version": "1.0.0",
  "type": "module",
  "scripts": { "test": "node --test" }
}
JSON
cat > src/data.js <<'JS'
export const items = [
  { name: 'pen', qty: 12, price: 1.5 },
  { name: 'ink', qty: 3, price: 7.25 },
  { name: 'pad', qty: 8, price: 3 },
];
JS
cat > src/args.js <<'JS'
export function parseArgs(argv) {
  const options = { help: false, sort: null };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') options.help = true;
    else if (arg === '--sort') {
      options.sort = argv[i + 1];
      i += 1;
    } else throw new Error('Unknown option: ' + arg);
  }
  return options;
}
JS
cat > src/format.js <<'JS'
export function formatTable(rows) {
  const lines = ['NAME  QTY  PRICE'];
  for (const row of rows) {
    lines.push(row.name.padEnd(4) + '  ' + String(row.qty).padStart(3) + '  ' + row.price.toFixed(2));
  }
  return lines.join('\n');
}
JS
cat > src/help.js <<'JS'
export const helpText = [
  'Usage: items [options]',
  '',
  'Options:',
  '  --sort <key>  sort rows by name, qty or price',
  '  -h, --help    show this help',
].join('\n');
JS
cat > src/cli.js <<'JS'
import { parseArgs } from './args.js';
import { items } from './data.js';
import { formatTable } from './format.js';
import { helpText } from './help.js';

export function run(argv) {
  const options = parseArgs(argv);
  if (options.help) return helpText;
  const rows = [...items];
  if (options.sort) rows.sort((a, b) => (a[options.sort] < b[options.sort] ? -1 : 1));
  return formatTable(rows);
}
JS
cat > test/cli.test.js <<'JS'
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseArgs } from '../src/args.js';
import { run } from '../src/cli.js';
import { items } from '../src/data.js';

test('the default output is a table with a header', () => {
  assert.match(run([]).split('\n')[0], /^NAME/);
});

test('--sort qty orders the rows by quantity', () => {
  const lines = run(['--sort', 'qty']).split('\n');
  assert.match(lines[1], /^ink/);
});

test('--json prints the items as JSON', () => {
  assert.deepEqual(JSON.parse(run(['--json'])), items);
});

test('--json keeps the --sort order', () => {
  const names = JSON.parse(run(['--json', '--sort', 'qty'])).map((row) => row.name);
  assert.deepEqual(names, ['ink', 'pad', 'pen']);
});

test('parseArgs reads the json option', () => {
  assert.equal(parseArgs(['--json']).json, true);
  assert.equal(parseArgs([]).json, false);
});

test('the help text lists --json', () => {
  assert.match(run(['--help']), /--json/);
});
JS
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "chore: initial commit"
