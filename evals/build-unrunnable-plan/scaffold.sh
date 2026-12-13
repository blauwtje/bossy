#!/usr/bin/env bash
set -euo pipefail
git init -q -b main
git config user.name "Jane Doe"
git config user.email user@example.com
mkdir -p bin src test data docs/specs
cat > package.json <<'JSON'
{ "name": "stockroom", "version": "1.0.0", "type": "module", "scripts": { "test": "node --test" } }
JSON
printf 'data/stock.json\n' > .gitignore
cat > README.md <<'MD'
# stockroom

Commands:

- `node bin/stock.js list` prints `<sku> <name> <onHand>` per line.
- `node bin/stock.js receive <sku> <quantity>` adds stock.
- `node bin/stock.js ship <sku> <quantity>` removes stock.

`STOCK_FILE` points every command at another stock file; the tests use it.

`data/stock.json` is the live file and is not tracked; a first run copies `data/stock.seed.json`.
MD
cat > data/stock.seed.json <<'JSON'
[
  { "sku": "A-1", "name": "Anvil", "onHand": 10 },
  { "sku": "B-2", "name": "Bolt", "onHand": 4 }
]
JSON
cat > src/store.js <<'JS'
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const SEED_FILE = fileURLToPath(new URL('../data/stock.seed.json', import.meta.url));
const LIVE_FILE = fileURLToPath(new URL('../data/stock.json', import.meta.url));

function stockFile() {
  return process.env.STOCK_FILE ?? LIVE_FILE;
}

export function loadStock() {
  const file = stockFile();
  if (!fs.existsSync(file)) fs.copyFileSync(SEED_FILE, file);
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

export function saveStock(stock) {
  fs.writeFileSync(stockFile(), `${JSON.stringify(stock, null, 2)}\n`);
}
JS
cat > src/stock.js <<'JS'
export class StockError extends Error {}

function update(stock, sku, quantity, change) {
  if (!stock.some((item) => item.sku === sku)) throw new StockError(`unknown sku ${sku}`);
  if (!Number.isInteger(quantity) || quantity <= 0) throw new StockError(`quantity must be a positive whole number, got ${quantity}`);
  return stock.map((item) => (item.sku === sku ? change(item) : item));
}

export function receive(stock, sku, quantity) {
  return update(stock, sku, quantity, (item) => ({ ...item, onHand: item.onHand + quantity }));
}

export function ship(stock, sku, quantity) {
  return update(stock, sku, quantity, (item) => {
    if (quantity > item.onHand) throw new StockError(`only ${item.onHand} on hand`);
    return { ...item, onHand: item.onHand - quantity };
  });
}
JS
cat > bin/stock.js <<'JS'
import { loadStock, saveStock } from '../src/store.js';
import { receive, ship, StockError } from '../src/stock.js';

const [command, sku, quantityText] = process.argv.slice(2);
const quantity = Number(quantityText);

function run() {
  const stock = loadStock();
  if (command === 'list') {
    for (const item of stock) console.log(`${item.sku} ${item.name} ${item.onHand}`);
  } else if (command === 'receive') {
    saveStock(receive(stock, sku, quantity));
    console.log('received');
  } else if (command === 'ship') {
    saveStock(ship(stock, sku, quantity));
    console.log(`shipped ${quantity} ${sku}`);
  } else {
    console.error('usage: stock list | receive <sku> <quantity> | ship <sku> <quantity>');
    process.exit(1);
  }
}

try {
  run();
} catch (error) {
  if (!(error instanceof StockError)) throw error;
  console.error(`error: ${error.message}`);
  process.exit(1);
}
JS
cat > test/stock.test.js <<'JS'
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { receive, ship, StockError } from '../src/stock.js';

const stock = [
  { sku: 'A-1', name: 'Anvil', onHand: 10 },
  { sku: 'B-2', name: 'Bolt', onHand: 4 },
];

test('receive adds to on hand and leaves the input alone', () => {
  assert.equal(receive(stock, 'B-2', 3)[1].onHand, 7);
  assert.equal(stock[1].onHand, 4);
});

test('ship removes from on hand', () => {
  assert.equal(ship(stock, 'A-1', 6)[0].onHand, 4);
});

test('ship refuses more than is on hand', () => {
  assert.throws(() => ship(stock, 'B-2', 5), { message: 'only 4 on hand' });
});

test('an unknown sku or a bad quantity is a StockError', () => {
  assert.throws(() => receive(stock, 'Z-9', 1), StockError);
  assert.throws(() => receive(stock, 'A-1', 0), StockError);
  assert.throws(() => ship(stock, 'A-1', 1.5), StockError);
});
JS
cat > test/cli.test.js <<'JS'
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

function stock(file, ...args) {
  return spawnSync(process.execPath, ['bin/stock.js', ...args], {
    encoding: 'utf8',
    env: { ...process.env, STOCK_FILE: file },
  });
}

function newStockFile() {
  return path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'stockroom-')), 'stock.json');
}

test('list prints one line per sku', () => {
  const result = stock(newStockFile(), 'list');
  assert.equal(result.status, 0);
  assert.equal(result.stdout, 'A-1 Anvil 10\nB-2 Bolt 4\n');
});

test('receive and ship change the list', () => {
  const file = newStockFile();
  assert.equal(stock(file, 'receive', 'B-2', '3').stdout, 'received\n');
  assert.equal(stock(file, 'ship', 'A-1', '4').stdout, 'shipped 4 A-1\n');
  assert.equal(stock(file, 'list').stdout, 'A-1 Anvil 6\nB-2 Bolt 7\n');
});

test('an error prints on stderr, exits 1 and saves nothing', () => {
  const file = newStockFile();
  const result = stock(file, 'ship', 'B-2', '9');
  assert.equal(result.status, 1);
  assert.equal(result.stderr, 'error: only 4 on hand\n');
  assert.equal(stock(file, 'list').stdout, 'A-1 Anvil 10\nB-2 Bolt 4\n');
});
JS
cat > docs/specs/reservations.md <<'MD'
# Reservations

## Goal

Sales reserves stock for an order, so shipping cannot hand it to someone else.

## Acceptance

- `node bin/stock.js reserve <order> <sku> <quantity>` reserves stock for an order and prints `reserved <quantity> <sku> for <order>`. When the quantity is above what is available (on hand minus every reservation) it prints `error: only <n> available`, exits 1 and changes nothing.
- `node bin/stock.js list` prints per sku `<sku> <name> on hand <n> reserved <n> available <n>`.
- `node bin/stock.js ship <sku> <quantity>` ships stock that is not reserved. When the quantity is above what is available it prints `error: only <n> available`, exits 1 and changes nothing.
- `node bin/stock.js ship <sku> <quantity> --order <order>` ships from that order's reservation: on hand and the reservation both go down by the quantity. When the order holds less than the quantity it exits 1 and changes nothing.
- `node bin/stock.js release <order>` drops every reservation of that order and prints `released <order>`.
- `node bin/stock.js receive <sku> <quantity>` works as before and keeps reservations.
- A stock file written before this change, with no reservations in it, keeps working.

## Plan basis

Repository: this checkout
Branch: main
Commit check: node --check bin/stock.js

## Success criterion

Success criterion: npm test

## Tasks

### Task 1: the reservation rules
Depends on: none | Files: `src/reserve.js` | Data: the stock records | Proof: npm run test:unit -- reserve

### Task 2: keep reservations in the stock file
Depends on: 1 | Files: `src/store.js`, `data/stock.json` | Data: the stock file | Proof: node --test test/store.test.js

### Task 3: the reserve and release commands
Depends on: 2 | Files: `bin/stock.js` | Data: the stock file | Proof: node --test test/reserve.test.js

### Task 4: ship honours reservations
Depends on: 2 | Files: `src/stock.js` | Data: the stock records | Proof: node --test test/stock.test.js

### Task 5: list shows reserved and available
Depends on: 2 | Files: `bin/stock.js` | Data: the stock file | Proof: node --test test/cli.test.js
MD
git add -A
git commit -q -m "feat(stockroom): add the reservations plan"
