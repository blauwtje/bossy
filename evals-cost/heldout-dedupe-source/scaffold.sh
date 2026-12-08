#!/usr/bin/env bash
set -euo pipefail
git init -q
git config user.name "Jane Doe"
git config user.email user@example.com
mkdir -p src test
cat > package.json <<'EOF'
{
  "name": "openings",
  "version": "1.0.0",
  "type": "module",
  "scripts": { "test": "node --test" }
}
EOF
cat > src/dedupe.js <<'EOF'
const normal = (text) => text.trim().toLowerCase().replace(/\s+/g, ' ');

export function key(opening) {
  return [opening.title, opening.company, opening.town].map(normal).join('|');
}

export function dedupe(openings) {
  const first = new Map();
  for (const opening of openings) {
    const kept = first.get(key(opening));
    if (!kept) first.set(key(opening), opening);
    else if (kept.size === 'unknown') first.set(key(opening), { ...kept, size: opening.size });
  }
  return [...first.values()];
}
EOF
cat > test/dedupe.test.js <<'EOF'
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dedupe } from '../src/dedupe.js';

const opening = (id, source, size = 'unknown') => ({ id, source, title: 'HR Assistant', company: 'Acme', town: 'Utrecht', size });

test('the same opening from two sources is kept once', () => {
  assert.deepEqual(dedupe([opening('a1', 'adzuna'), opening('s1', 'serper')]).map((item) => item.id), ['a1']);
});

test('a known company size fills in an unknown one', () => {
  assert.equal(dedupe([opening('a1', 'adzuna'), opening('s1', 'serper', 'scaleup')])[0].size, 'scaleup');
});

test('different openings stay apart', () => {
  assert.equal(dedupe([opening('a1', 'adzuna'), { ...opening('a2', 'adzuna'), title: 'Receptionist' }]).length, 2);
});
EOF
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "chore: add dedupe-source"
