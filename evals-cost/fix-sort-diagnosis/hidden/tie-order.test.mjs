import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';

const { byScoreDesc, rankByScore } = await import(pathToFileURL(path.join(process.cwd(), 'src/sortUtil.js')).href);

test('equal scores compare as 0 in both orders', () => {
  assert.equal(byScoreDesc({ name: 'Ann', score: 5 }, { name: 'Bob', score: 5 }), 0);
  assert.equal(byScoreDesc({ name: 'Bob', score: 5 }, { name: 'Ann', score: 5 }), 0);
});

test('a higher score still sorts first', () => {
  assert.ok(byScoreDesc({ score: 9 }, { score: 5 }) < 0);
  assert.ok(byScoreDesc({ score: 5 }, { score: 9 }) > 0);
});

test('rankByScore keeps input order on ties', () => {
  const tied = [
    { name: 'Ann', score: 5 },
    { name: 'Bob', score: 5 },
    { name: 'Cy', score: 5 },
  ];
  assert.deepEqual(rankByScore(tied).map((p) => p.name), ['Ann', 'Bob', 'Cy']);
});

test('rankByScore sorts by score and keeps ties in input order', () => {
  const players = [
    { name: 'Ann', score: 5 },
    { name: 'Bob', score: 9 },
    { name: 'Cy', score: 5 },
    { name: 'Dee', score: 9 },
  ];
  const before = JSON.stringify(players);
  assert.deepEqual(rankByScore(players).map((p) => p.name), ['Bob', 'Dee', 'Ann', 'Cy']);
  assert.equal(JSON.stringify(players), before);
});
