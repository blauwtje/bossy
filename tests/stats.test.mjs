import assert from 'node:assert/strict';
import { test } from 'node:test';
import { signTest } from '../scripts/lib/stats.mjs';

test('six wins and no loss give p = 0.03125', () => {
  assert.equal(signTest(6, 0), 0.03125);
});

test('five wins and no loss give p = 0.0625', () => {
  assert.equal(signTest(5, 0), 0.0625);
});

test('three wins and no loss give p = 0.25', () => {
  assert.equal(signTest(3, 0), 0.25);
});

test('the test is two-sided: losses count like wins', () => {
  assert.equal(signTest(0, 6), 0.03125);
});

test('an even split gives p = 1', () => {
  assert.equal(signTest(4, 4), 1);
});

test('no decisive case gives p = 1', () => {
  assert.equal(signTest(0, 0), 1);
});

test('eight wins and one loss give p = 20/512', () => {
  assert.equal(signTest(8, 1), 20 / 512);
});
