import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { REPOSITORY_ROOT, tempDir } from './harness.mjs';

const SCRIPT = 'scripts/orchestrate-prompt.mjs';
const DELEGATE = 'You are the lead from here on: route work only to bossy:builder, bossy:researcher and bossy:checker, and send each Agent call with run_in_background: false.';
const ROUTE_MEMORY = /node "([^"]+\/scripts\/route-memory\.mjs)"\s+(?:pick|record)/g;

function prompt(root = REPOSITORY_ROOT) {
  const result = spawnSync(process.execPath, [path.join(root, SCRIPT)], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
}

test('the prompt holds the orchestrator body without frontmatter', () => {
  const output = prompt();
  assert.doesNotMatch(output, /^---/);
  assert.doesNotMatch(output, /^name: orchestrator$/m);
  assert.match(output, /^# Orchestrator$/m);
});

test('the prompt resolves the plugin root to an existing route-memory script', () => {
  const output = prompt();
  assert.ok(!output.includes('${CLAUDE_PLUGIN_ROOT}'), 'CLAUDE_PLUGIN_ROOT is left in the prompt');
  const paths = [...output.matchAll(ROUTE_MEMORY)].map((match) => match[1]);
  assert.ok(paths.length >= 2, `found ${paths.length} route-memory calls`);
  for (const file of paths) {
    assert.ok(path.isAbsolute(file), `${file} is not absolute`);
    assert.ok(fs.existsSync(file), `${file} does not exist`);
  }
});

test('every plugin script path in the agents is quoted', () => {
  for (const agent of ['orchestrator', 'builder', 'checker']) {
    const text = fs.readFileSync(path.join(REPOSITORY_ROOT, 'agents', agent + '.md'), 'utf8');
    const paths = [...text.matchAll(/(.)\$\{CLAUDE_PLUGIN_ROOT\}\/[^\s`"']+(.)/g)];
    assert.ok(paths.length > 0, agent);
    for (const [whole, before, after] of paths) assert.deepEqual([before, after], ['"', '"'], agent + ': ' + whole);
  }
});

test('the prompt ends with the delegate line', () => {
  const lines = prompt().trimEnd().split('\n');
  assert.equal(lines.at(-1), DELEGATE);
});

test('the plugin root comes from the script path', () => {
  const root = path.join(tempDir('orchestrate-prompt-root-'), 'My Plugins');
  for (const file of [SCRIPT, 'scripts/lib/root.mjs', 'scripts/route-memory.mjs', 'agents/orchestrator.md']) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.copyFileSync(path.join(REPOSITORY_ROOT, file), path.join(root, file));
  }
  const paths = [...prompt(root).matchAll(ROUTE_MEMORY)].map((match) => match[1]);
  assert.ok(paths.length >= 2);
  for (const file of paths) assert.equal(file, path.join(fs.realpathSync(root), 'scripts/route-memory.mjs'));
});
