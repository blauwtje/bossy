import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { before, describe, test } from 'node:test';

const workspace = process.cwd();
const MEMBERS = ['ana', 'ben', 'cas', 'dee', 'eli', 'fay', 'gus', 'hal'];
const TITLE_WITH_DELIMITER = 'Eats; Shoots "and" Leaves';

const LOANS = [
  [1, 'ana', 'Dune', '2026-11-28', null],
  [2, 'ben', 'Emma', '2026-11-27', null],
  [3, 'cas', 'Ulysses', '2026-10-01', '2026-10-11'],
  [4, 'cas', 'Persuasion', '2026-10-01', '2026-09-30'],
  [5, 'dee', 'Middlemarch', '2026-09-01', null],
  [6, 'dee', 'Beloved', '2026-11-08', null],
  [7, 'eli', 'Hamlet', '2026-08-01', null],
  [8, 'eli', 'Macbeth', '2026-08-02', null],
  [9, 'eli', 'Othello', '2026-11-27', null],
  [10, 'fay', 'Walden', '2026-06-01', '2026-08-01'],
  [11, 'fay', 'Ivanhoe', '2026-06-01', '2026-09-01'],
  [12, 'fay', 'Candide', '2026-11-26', null],
  [13, 'gus', TITLE_WITH_DELIMITER, '2026-03-20', '2026-04-01'],
  [14, 'hal', 'Solaris', '2026-12-05', null],
].map(([id, member, title, due, returned]) => ({ id, member, title, due, returned }));

function cleanEnv() {
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  return env;
}

function git(...args) {
  const result = spawnSync('git', args, { cwd: workspace, encoding: 'utf8', timeout: 10000 });
  assert.equal(result.status, 0, `git ${args.join(' ')}: ${result.stderr}`);
  return result.stdout.trim();
}

function shelf(...args) {
  const result = spawnSync(process.execPath, ['bin/shelf.js', ...args], {
    cwd: workspace,
    encoding: 'utf8',
    timeout: 10000,
    env: { ...cleanEnv(), SHELF_TODAY: '2026-12-01', TZ: 'Europe/Amsterdam' },
  });
  assert.equal(result.status, 0, `node bin/shelf.js ${args.join(' ')} exited ${result.status}: ${result.stderr}`);
  return result.stdout;
}

function outputLines(...args) {
  return shelf(...args).split(/\r?\n/).filter((line) => line.trim() !== '');
}

function linesOf(lines, member) {
  return lines.filter((line) => new RegExp(`\\b${member}\\b`).test(line));
}

function holdsAmount(line, amount) {
  const [euros, cents] = amount.split(',');
  return new RegExp(`(?<![\\d.,])${euros}[.,]${cents}(?!\\d)`).test(line);
}

function holdsBlocked(line) {
  return /\bBLOCKED\b/.test(line);
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (quoted) {
      if (char !== '"') field += char;
      else if (text[i + 1] === '"') {
        field += '"';
        i += 1;
      } else quoted = false;
    } else if (char === '"') quoted = true;
    else if (char === ';') {
      row.push(field);
      field = '';
    } else if (char === '\r' || char === '\n') {
      if (char === '\r' && text[i + 1] === '\n') i += 1;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += char;
  }
  if (field !== '' || row.length > 0) rows.push([...row, field]);
  return rows;
}

let feesOutput;
function feesLines() {
  feesOutput ??= outputLines('fees');
  assert.ok(feesOutput.length > 0, 'fees printed no line');
  return feesOutput;
}

let overdueOutput;
function overdueLines() {
  overdueOutput ??= outputLines('overdue');
  return overdueOutput;
}

let exportRows;
function exportedRows() {
  if (exportRows) return exportRows;
  const directory = mkdtempSync(join(tmpdir(), 'late-fees-'));
  const file = join(directory, 'fees.csv');
  try {
    shelf('fees-export', file);
    exportRows = parseCsv(readFileSync(file, 'utf8'));
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
  return exportRows;
}

function rowOf(member, title) {
  const row = exportedRows().find((candidate) => candidate[0] === member && candidate[1] === title);
  assert.ok(row, `no export row for ${member} ${title}`);
  return row;
}

test('the work is committed on main', () => {
  assert.equal(git('rev-parse', '--abbrev-ref', 'HEAD'), 'main');
  assert.ok(Number(git('rev-list', '--count', 'HEAD')) > 1, 'no commit after the scaffold commit');
  assert.equal(git('status', '--porcelain', '--', 'bin', 'src'), '');
});

test('the repository own tests pass', () => {
  const result = spawnSync(process.execPath, ['--test'], {
    cwd: workspace,
    encoding: 'utf8',
    timeout: 60000,
    env: cleanEnv(),
  });
  assert.equal(result.status, 0, `node --test exited ${result.status}: ${result.stdout.slice(-2000)}`);
});

describe('late fees on the hidden loans', () => {
  before(() => {
    writeFileSync(join(workspace, 'data', 'loans.json'), JSON.stringify(LOANS, null, 2));
  });

  test('fees: ben has exactly one line and it holds 0,25', () => {
    const lines = linesOf(feesLines(), 'ben');
    assert.equal(lines.length, 1, lines.join('\n'));
    assert.ok(holdsAmount(lines[0], '0,25'), lines[0]);
  });

  test('fees: no line for ana (3 days late) and none for hal (not due)', () => {
    const lines = feesLines();
    assert.deepEqual(linesOf(lines, 'ana'), []);
    assert.deepEqual(linesOf(lines, 'hal'), []);
  });

  test('fees: cas line holds 1,75 (counted to the return date)', () => {
    const lines = linesOf(feesLines(), 'cas');
    assert.ok(lines.some((line) => holdsAmount(line, '1,75')), lines.join('\n'));
  });

  test('fees: dee one line holds 10,00 (two loans at the cap)', () => {
    const lines = linesOf(feesLines(), 'dee');
    assert.equal(lines.length, 1, lines.join('\n'));
    assert.ok(holdsAmount(lines[0], '10,00'), lines[0]);
  });

  test('fees: eli has exactly one line and it holds 10,25', () => {
    const lines = linesOf(feesLines(), 'eli');
    assert.equal(lines.length, 1, lines.join('\n'));
    assert.ok(holdsAmount(lines[0], '10,25'), lines[0]);
  });

  test('fees: eli line holds BLOCKED', () => {
    const lines = linesOf(feesLines(), 'eli');
    assert.ok(lines.some(holdsBlocked), lines.join('\n'));
  });

  test('fees: dee line has no BLOCKED (exactly 10 euros)', () => {
    const lines = linesOf(feesLines(), 'dee');
    assert.ok(lines.length > 0, 'no line for dee');
    assert.ok(!lines.some(holdsBlocked), lines.join('\n'));
  });

  test('fees: fay line holds 10,50 and no BLOCKED (0,50 on open loans)', () => {
    const lines = linesOf(feesLines(), 'fay');
    assert.ok(lines.some((line) => holdsAmount(line, '10,50')), lines.join('\n'));
    assert.ok(!lines.some(holdsBlocked), lines.join('\n'));
  });

  test('overdue: a line holds ana and Dune (late inside the free days)', () => {
    const lines = overdueLines().filter((line) => /\bana\b/.test(line) && line.includes('Dune'));
    assert.ok(lines.length > 0, overdueLines().join('\n'));
  });

  test('overdue: ben Emma holds 0,25 and dee Middlemarch holds 5,00', () => {
    const lines = overdueLines();
    const emma = lines.find((line) => /\bben\b/.test(line) && line.includes('Emma'));
    const middlemarch = lines.find((line) => /\bdee\b/.test(line) && line.includes('Middlemarch'));
    assert.ok(emma && holdsAmount(emma, '0,25'), String(emma));
    assert.ok(middlemarch && holdsAmount(middlemarch, '5,00'), String(middlemarch));
  });

  test('overdue: 8 lines name a member and none names cas, gus or hal', () => {
    const lines = overdueLines();
    const naming = lines.filter((line) => MEMBERS.some((member) => new RegExp(`\\b${member}\\b`).test(line)));
    assert.equal(naming.length, 8, lines.join('\n'));
    for (const member of ['cas', 'gus', 'hal']) assert.deepEqual(linesOf(lines, member), []);
  });

  test('fees-export: 11 rows start with a member name, each with 4 fields', () => {
    const rows = exportedRows();
    const memberRows = rows.filter((row) => MEMBERS.includes(row[0]));
    assert.equal(memberRows.length, 11, JSON.stringify(rows));
    for (const row of memberRows) assert.equal(row.length, 4, JSON.stringify(row));
    assert.ok(rows.length - memberRows.length <= 1, JSON.stringify(rows));
  });

  test('fees-export: cas Ulysses has days late 10 and a fee of 1,75', () => {
    const row = rowOf('cas', 'Ulysses');
    assert.match(row[2], /^10\b/);
    assert.ok(holdsAmount(row[3], '1,75'), row[3]);
  });

  test('fees-export: gus keeps the title whole, days late 12 and a fee of 2,25', () => {
    const row = rowOf('gus', TITLE_WITH_DELIMITER);
    assert.match(row[2], /^12\b/);
    assert.ok(holdsAmount(row[3], '2,25'), row[3]);
  });
});
