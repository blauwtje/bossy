#!/usr/bin/env bash
set -euo pipefail
git init -q
git config user.name "Jane Doe"
git config user.email user@example.com
mkdir -p src test
cat > package.json <<'JSON'
{
  "name": "scores",
  "version": "1.0.0",
  "type": "module",
  "scripts": { "test": "node --test" }
}
JSON
cat > src/sortUtil.js <<'JS'
export function byScoreDesc(a, b) {
  return a.score < b.score ? 1 : -1;
}

export function rankByScore(players) {
  return [...players].sort(byScoreDesc);
}
JS
cat > src/report.js <<'JS'
import { rankByScore } from './sortUtil.js';

export function leaderboard(players) {
  return rankByScore(players).map((p, i) => (i + 1) + '. ' + p.name + ' (' + p.score + ')');
}
JS
cat > src/summary.js <<'JS'
import { rankByScore } from './sortUtil.js';

export function topThree(players) {
  return rankByScore(players).slice(0, 3).map((p) => p.name);
}
JS
cat > test/report.test.js <<'JS'
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { leaderboard } from '../src/report.js';
import { topThree } from '../src/summary.js';

const players = [
  { name: 'Ann', score: 5 },
  { name: 'Bob', score: 9 },
  { name: 'Cy', score: 7 },
];

test('the leaderboard lists the highest score first', () => {
  assert.equal(leaderboard(players)[0], '1. Bob (9)');
});

test('the summary lists the top players', () => {
  assert.deepEqual(topThree(players), ['Bob', 'Cy', 'Ann']);
});
JS
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "chore: initial commit"
