import assert from 'node:assert/strict';
import { test } from 'node:test';
import { REPOSITORY_ROOT } from './harness.mjs';
import { expectedOf, runScenario, SCENARIOS } from './route-scenarios.mjs';

for (const scenario of SCENARIOS) {
  test(`route scenario ${scenario.id} (${scenario.axis}): ${scenario.what}`, () => {
    const { actual, ok } = runScenario(REPOSITORY_ROOT, scenario);
    assert.ok(ok, `expected ${expectedOf(scenario)}, got ${actual}`);
  });
}
