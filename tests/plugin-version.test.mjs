import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkPluginVersion } from '../scripts/checks/plugin-version.mjs';
import { failures } from './check-outcome.mjs';

test('plugin version fails on a manifest that is not valid JSON', () => {
  const [failure] = failures(checkPluginVersion, {
    'package.json': '{}',
    '.claude-plugin/plugin.json': '{',
    '.claude-plugin/marketplace.json': '{}'
  });
  assert.match(failure.detail, /not valid JSON/);
});
