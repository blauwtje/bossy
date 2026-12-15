import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { REPOSITORY_ROOT } from './harness.mjs';
import { LADDER, routeDefaults, routeDomains, stepDown, stepUp } from '../scripts/lib/route-table.mjs';

const table = JSON.parse(fs.readFileSync(path.join(REPOSITORY_ROOT, 'scripts/lib/routes.json'), 'utf8'));

test('routes.json is one object with ladder, domains, risky, kinds, traits, points and rules (Decision 7)', () => {
  assert.deepEqual(Object.keys(table), ['ladder', 'domains', 'risky', 'kinds', 'traits', 'points', 'rules']);
  assert.equal(table.kinds.length, 9);
});

test('the ladder is the ladder of routes.json (Decision 7)', () => {
  assert.deepEqual(LADDER, table.ladder);
});

test('the domains are the domains of routes.json (Decision 7)', () => {
  assert.deepEqual(routeDomains(), table.domains);
  assert.deepEqual(routeDomains(), ['security', 'data', 'backend', 'infra', 'frontend', 'tests', 'docs', 'other']);
});

test('the defaults are the start pairs of the kinds (Decision 7)', () => {
  const defaults = routeDefaults();
  assert.equal(defaults.size, 9);
  assert.equal(defaults.get('Find a file or a fact'), 'haiku/medium');
  assert.equal(defaults.get('Find security vulnerabilities'), 'opus/high');
});

test('the ladder has 10 pairs with opus/low between sonnet/high and opus/medium (Decision 9)', () => {
  assert.equal(LADDER.length, 10);
  assert.deepEqual(LADDER.slice(5, 8), ['sonnet/high', 'opus/low', 'opus/medium']);
});

test('stepUp is the next pair, restarts at medium after a model change and stops at the top (Decision 10)', () => {
  assert.equal(stepUp('haiku/low'), 'haiku/medium');
  assert.equal(stepUp('haiku/high'), 'sonnet/medium');
  assert.equal(stepUp('sonnet/high'), 'opus/medium');
  assert.equal(stepUp('opus/low'), 'opus/medium');
  assert.equal(stepUp('opus/high'), 'opus/xhigh');
  assert.equal(stepUp('opus/xhigh'), null);
});

test('stepDown is the previous ladder pair and null below haiku/low (Decision 10)', () => {
  assert.equal(stepDown('haiku/low'), null);
  assert.equal(stepDown('sonnet/low'), 'haiku/high');
  assert.equal(stepDown('opus/low'), 'sonnet/high');
  assert.equal(stepDown('opus/medium'), 'opus/low');
});
