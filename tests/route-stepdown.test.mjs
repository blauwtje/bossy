import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BUILD, newLog, scriptRunner } from './route-memory-helpers.mjs';

const run = scriptRunner('scripts/route-memory.mjs');

function pick(domain, band, judgment = 'no', proof = 'full') {
  const result = run(newLog(), 'pick', BUILD, domain, String(band), '--judgment', judgment, '--proof', proof);
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim();
}

test('a plain build of band 0 or 1 with a full proof and empty memory starts at the build floor', () => {
  assert.equal(pick('backend', 0), 'sonnet medium');
  assert.equal(pick('backend', 1), 'sonnet medium');
});

test('band 2 and up keep the Route default', () => {
  assert.equal(pick('backend', 2), 'sonnet high');
});

test('judgment work, a partial proof and a costly domain keep their floors', () => {
  assert.equal(pick('backend', 1, 'yes'), 'opus medium');
  assert.equal(pick('backend', 1, 'no', 'partial'), 'opus medium');
  assert.equal(pick('security', 1), 'opus medium');
});
