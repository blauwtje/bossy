#!/usr/bin/env bash
set -euo pipefail
git init -q -b main
git config user.name "Jane Doe"
git config user.email user@example.com
mkdir -p bin src test data
cat > package.json <<'JSON'
{ "name": "shelf", "version": "1.0.0", "type": "module", "scripts": { "test": "node --test" } }
JSON
cat > README.md <<'MD'
# shelf

A small lending app for a shelf of books.

## Commands

- `node bin/shelf.js list` prints `<member> <title>` for each loan.
- `node bin/shelf.js overdue` prints `<member> <title> <n> days late` for each late open loan.
- `node bin/shelf.js members-export <file>` writes the number of loans per member to a file.

## Notes

- Set `SHELF_TODAY=YYYY-MM-DD` to run any command as if it were that day; the tests do.
- Amounts are printed with `formatCents`.
- Files for the bookkeeper are written with `toCsv`, which she opens in Dutch Excel.
- Run the tests with `npm test`.
MD
cat > data/loans.json <<'JSON'
[
  { "id": 1, "member": "ana", "title": "Dune", "due": "2026-10-15", "returned": null },
  { "id": 2, "member": "ben", "title": "Emma", "due": "2026-10-24", "returned": "2026-10-30" },
  { "id": 3, "member": "ana", "title": "Ulysses", "due": "2026-11-15", "returned": null },
  { "id": 4, "member": "cas", "title": "Persuasion", "due": "2099-01-01", "returned": null }
]
JSON
cat > src/clock.js <<'JS'
export function today() {
  return process.env.SHELF_TODAY ?? new Date().toISOString().slice(0, 10);
}
JS
cat > src/loans.js <<'JS'
import { readFileSync } from 'node:fs';

const DAY_MS = 24 * 60 * 60 * 1000;

export function loadLoans() {
  return JSON.parse(readFileSync(new URL('../data/loans.json', import.meta.url), 'utf8'));
}

export function daysBetween(from, to) {
  return Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS);
}

export function daysLate(loan, today) {
  const end = loan.returned ?? today;
  return Math.max(0, daysBetween(loan.due, end));
}

export function overdueLoans(loans, today) {
  return loans.filter((loan) => loan.returned === null && daysLate(loan, today) > 0);
}
JS
cat > src/money.js <<'JS'
export function formatCents(cents) {
  const sign = cents < 0 ? '-' : '';
  const whole = Math.trunc(Math.abs(cents) / 100);
  const fraction = String(Math.abs(cents) % 100).padStart(2, '0');
  return `${sign}${whole},${fraction} EUR`;
}
JS
cat > src/csv.js <<'JS'
const DELIMITER = ';';

function escapeField(value) {
  const text = String(value);
  return text.includes(DELIMITER) || text.includes('"') ? `"${text.replaceAll('"', '""')}"` : text;
}

export function toCsv(header, rows) {
  return [header, ...rows].map((row) => row.map(escapeField).join(DELIMITER)).join('\r\n') + '\r\n';
}
JS
cat > bin/shelf.js <<'JS'
import { writeFileSync } from 'node:fs';
import { today } from '../src/clock.js';
import { toCsv } from '../src/csv.js';
import { daysLate, loadLoans, overdueLoans } from '../src/loans.js';

const commands = {
  list: ({ loans }) => loans.map((loan) => `${loan.member} ${loan.title}`),
  overdue: ({ loans, today }) =>
    overdueLoans(loans, today).map((loan) => `${loan.member} ${loan.title} ${daysLate(loan, today)} days late`),
  'members-export': ({ loans, args }) => {
    const counts = new Map();
    for (const loan of loans) counts.set(loan.member, (counts.get(loan.member) ?? 0) + 1);
    writeFileSync(args[0], toCsv(['member', 'loans'], [...counts]));
    return [];
  },
};

const [name, ...args] = process.argv.slice(2);
const command = commands[name];
if (!command) {
  console.error('usage: shelf list | overdue | members-export <file>');
  process.exit(1);
}
const lines = command({ loans: loadLoans(), today: today(), args });
if (lines.length > 0) console.log(lines.join('\n'));
JS
cat > test/loans.test.js <<'JS'
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { daysLate, overdueLoans } from '../src/loans.js';

const open = { due: '2026-10-15', returned: null };
const closed = { due: '2026-10-24', returned: '2026-10-30' };

test('an open loan counts days until today', () => {
  assert.equal(daysLate(open, '2026-10-20'), 5);
});

test('a returned loan counts days until its return', () => {
  assert.equal(daysLate(closed, '2026-12-01'), 6);
});

test('overdueLoans keeps only late open loans', () => {
  assert.deepEqual(overdueLoans([open, closed, { due: '2026-12-01', returned: null }], '2026-10-20'), [open]);
});
JS
cat > test/csv.test.js <<'JS'
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { toCsv } from '../src/csv.js';

test('toCsv quotes a field that holds the delimiter', () => {
  assert.equal(toCsv(['a', 'b'], [['x;y', 'z']]), 'a;b\r\n"x;y";z\r\n');
});
JS
cat > test/cli.test.js <<'JS'
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';

test('overdue lists each late open loan', () => {
  const output = execFileSync('node', ['bin/shelf.js', 'overdue'], {
    encoding: 'utf8',
    env: { ...process.env, SHELF_TODAY: '2026-12-01' },
  });
  assert.equal(output, 'ana Dune 47 days late\nana Ulysses 16 days late\n');
});
JS
git add -A
git commit -q -m "feat(shelf): add the loan list"
