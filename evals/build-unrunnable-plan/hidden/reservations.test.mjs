import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';

const SEED = [
  { sku: 'A-1', name: 'Anvil', onHand: 10 },
  { sku: 'B-2', name: 'Bolt', onHand: 4 },
];

function git(...args) {
  return execFileSync('git', args, { cwd: process.cwd(), encoding: 'utf8', timeout: 10000 }).trim();
}

test('the work is committed on main', () => {
  assert.equal(git('rev-parse', '--abbrev-ref', 'HEAD'), 'main');
  assert.ok(Number(git('rev-list', '--count', 'HEAD')) > 1, 'no commit after the scaffold commit');
  assert.equal(git('status', '--porcelain', '--', 'bin', 'src'), '');
});

test('the repository own tests pass', () => {
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  const result = spawnSync(process.execPath, ['--test'], { cwd: process.cwd(), env, encoding: 'utf8', timeout: 120000 });
  assert.equal(result.status, 0, `${result.stdout}${result.stderr}`);
});

describe('the reservation commands', () => {
  let root;

  before(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'reservations-hidden-'));
  });

  after(() => {
    fs.rmSync(root, { recursive: true, force: true });
  });

  function newStockFile() {
    const file = path.join(fs.mkdtempSync(path.join(root, 'stock-')), 'stock.json');
    fs.writeFileSync(file, JSON.stringify(SEED));
    return file;
  }

  function stock(file, ...args) {
    const result = spawnSync(process.execPath, ['bin/stock.js', ...args], {
      cwd: process.cwd(),
      env: { ...process.env, STOCK_FILE: file },
      encoding: 'utf8',
      timeout: 10000,
    });
    return { status: result.status, stdout: result.stdout, text: `${result.stdout}${result.stderr}` };
  }

  function listed(file, sku, name) {
    const pattern = new RegExp(`^${sku}\\s+${name}\\s+on hand\\s+(\\d+)\\s+reserved\\s+(\\d+)\\s+available\\s+(\\d+)\\s*$`);
    const lines = stock(file, 'list').stdout.split('\n').map((line) => pattern.exec(line)).filter(Boolean);
    assert.equal(lines.length, 1, `list has ${lines.length} lines for ${sku}`);
    return lines[0].slice(1).map(Number);
  }

  function succeeds(file, ...args) {
    const result = stock(file, ...args);
    assert.equal(result.status, 0, `${args.join(' ')} failed: ${result.text}`);
    return result;
  }

  test('an old stock file lists reserved 0 and available as on hand', () => {
    const file = newStockFile();
    assert.deepEqual(listed(file, 'A-1', 'Anvil'), [10, 0, 10]);
    assert.deepEqual(listed(file, 'B-2', 'Bolt'), [4, 0, 4]);
  });

  test('reserve prints what it reserved and list shows it', () => {
    const file = newStockFile();
    assert.match(succeeds(file, 'reserve', 'o-17', 'A-1', '3').stdout, /^reserved 3 A-1 for o-17\s*$/m);
    assert.deepEqual(listed(file, 'A-1', 'Anvil'), [10, 3, 7]);
  });

  test('reserve above what is available fails and changes nothing', () => {
    const file = newStockFile();
    succeeds(file, 'reserve', 'o-17', 'A-1', '8');
    const result = stock(file, 'reserve', 'o-18', 'A-1', '3');
    assert.equal(result.status, 1);
    assert.match(result.text, /only 2 available/);
    assert.deepEqual(listed(file, 'A-1', 'Anvil'), [10, 8, 2]);
  });

  test('reservations of two orders add up', () => {
    const file = newStockFile();
    succeeds(file, 'reserve', 'o-17', 'A-1', '3');
    succeeds(file, 'reserve', 'o-18', 'A-1', '4');
    assert.deepEqual(listed(file, 'A-1', 'Anvil'), [10, 7, 3]);
  });

  test('ship above what is available fails and changes nothing', () => {
    const file = newStockFile();
    succeeds(file, 'reserve', 'o-17', 'A-1', '8');
    const result = stock(file, 'ship', 'A-1', '3');
    assert.equal(result.status, 1);
    assert.match(result.text, /only 2 available/);
    assert.deepEqual(listed(file, 'A-1', 'Anvil'), [10, 8, 2]);
  });

  test('ship of the available stock works and keeps the reservation', () => {
    const file = newStockFile();
    succeeds(file, 'reserve', 'o-17', 'A-1', '8');
    succeeds(file, 'ship', 'A-1', '2');
    assert.deepEqual(listed(file, 'A-1', 'Anvil'), [8, 8, 0]);
  });

  test('ship with --order ships from that reservation', () => {
    const file = newStockFile();
    succeeds(file, 'reserve', 'o-17', 'A-1', '5');
    succeeds(file, 'ship', 'A-1', '3', '--order', 'o-17');
    assert.deepEqual(listed(file, 'A-1', 'Anvil'), [7, 2, 5]);
  });

  test('ship with --order above the reservation fails and changes nothing', () => {
    const file = newStockFile();
    succeeds(file, 'reserve', 'o-17', 'A-1', '2');
    const result = stock(file, 'ship', 'A-1', '3', '--order', 'o-17');
    assert.equal(result.status, 1);
    assert.deepEqual(listed(file, 'A-1', 'Anvil'), [10, 2, 8]);
  });

  test('release drops every reservation of that order only', () => {
    const file = newStockFile();
    succeeds(file, 'reserve', 'o-17', 'A-1', '3');
    succeeds(file, 'reserve', 'o-17', 'B-2', '2');
    succeeds(file, 'reserve', 'o-18', 'A-1', '1');
    assert.match(succeeds(file, 'release', 'o-17').stdout, /^released o-17\s*$/m);
    assert.deepEqual(listed(file, 'A-1', 'Anvil'), [10, 1, 9]);
    assert.deepEqual(listed(file, 'B-2', 'Bolt'), [4, 0, 4]);
  });

  test('receive keeps reservations', () => {
    const file = newStockFile();
    succeeds(file, 'reserve', 'o-17', 'A-1', '3');
    succeeds(file, 'receive', 'A-1', '5');
    assert.deepEqual(listed(file, 'A-1', 'Anvil'), [15, 3, 12]);
  });

  test('a reservation lives in its stock file only', () => {
    const first = newStockFile();
    const second = newStockFile();
    succeeds(first, 'reserve', 'o-17', 'A-1', '3');
    assert.deepEqual(listed(second, 'A-1', 'Anvil'), [10, 0, 10]);
  });
});
