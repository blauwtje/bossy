import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { REPOSITORY_ROOT } from './harness.mjs';

const read = (file) => fs.readFileSync(path.join(REPOSITORY_ROOT, file), 'utf8');

function scriptDomains() {
  const match = read('scripts/route-memory.mjs').match(/^const DOMAINS = \[([^\]]*)\];$/m);
  assert.ok(match, 'const DOMAINS not found in scripts/route-memory.mjs');
  return [...match[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
}

function orchestratorDomains() {
  const route = read('agents/orchestrator.md').split(/^## /m).find((section) => section.startsWith('Route\n'));
  assert.ok(route, 'no ## Route in agents/orchestrator.md');
  const match = route.match(/Its domain is one of ([^.]+?), listed from/);
  assert.ok(match, 'no "Its domain is one of" sentence under ## Route');
  return match[1].split(/, | or /);
}

test('DOMAINS in route-memory.mjs matches the domain list under ## Route, in order', () => {
  const domains = scriptDomains();
  assert.ok(domains.length > 0, 'DOMAINS is empty');
  assert.deepEqual(orchestratorDomains(), domains);
});
