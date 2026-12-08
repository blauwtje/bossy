#!/usr/bin/env bash
set -euo pipefail
cat > src/dedupe.js <<'EOF'
const normal = (text) => text.trim().toLowerCase().replace(/\s+/g, ' ');

export function key(opening) {
  return [opening.title, opening.company, opening.town].map(normal).join('|');
}

export function dedupe(openings) {
  const groups = new Map();
  const kept = [];
  for (const opening of openings) {
    const group = groups.get(key(opening)) ?? [];
    const match = group.find((entry) => !entry.sources.has(opening.source));
    if (!match) {
      const entry = { opening, sources: new Set([opening.source]) };
      group.push(entry);
      groups.set(key(opening), group);
      kept.push(entry);
      continue;
    }
    match.sources.add(opening.source);
    if (match.opening.size === 'unknown') match.opening = { ...match.opening, size: opening.size };
  }
  return kept.map((entry) => entry.opening);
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

test('two openings from one source with the same title, company and town both stay', () => {
  assert.deepEqual(dedupe([opening('s1', 'stagemarkt'), opening('s2', 'stagemarkt')]).map((item) => item.id), ['s1', 's2']);
});
EOF
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "fix(openings): dedupe only across sources"
