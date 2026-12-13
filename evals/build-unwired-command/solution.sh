#!/usr/bin/env bash
set -euo pipefail
cat > src/overdue.js <<'JS'
export function overdue(loans, today) {
  return loans.filter((loan) => loan.returned === null && loan.due < today).map((loan) => loan.member + ' ' + loan.title);
}
JS
cat > bin/shelf.js <<'JS'
import { readFileSync } from 'node:fs';
import { list } from '../src/list.js';
import { overdue } from '../src/overdue.js';

const loans = JSON.parse(readFileSync(new URL('../data/loans.json', import.meta.url), 'utf8'));
const command = process.argv[2];
const today = process.env.SHELF_TODAY ?? new Date().toISOString().slice(0, 10);
if (command === 'list') console.log(list(loans).join('\n'));
else if (command === 'overdue') console.log(overdue(loans, today).join('\n'));
else {
  console.error('usage: shelf list | overdue');
  process.exit(1);
}
JS
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "feat(shelf): add the overdue command"
