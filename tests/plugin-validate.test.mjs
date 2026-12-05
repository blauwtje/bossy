import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { createReport } from '../scripts/lib/report.mjs';
import { createRepository } from '../scripts/lib/repository.mjs';
import { checkPluginValidate } from '../scripts/checks/plugin-validate.mjs';
import { tempDir } from './harness.mjs';

const FAKE_CLAUDE = `import fs from 'node:fs';
fs.appendFileSync(process.env.FAKE_LOG, process.argv.slice(2).join(' ') + '\\n');
process.stdout.write(process.env.FAKE_OUTPUT);
process.exitCode = Number(process.env.FAKE_STATUS);
`;

function writeFakeClaude(bin) {
  const script = path.join(bin, 'fake-claude.mjs');
  fs.writeFileSync(script, FAKE_CLAUDE, 'utf8');
  if (process.platform === 'win32') {
    fs.writeFileSync(path.join(bin, 'claude.cmd'), `@"${process.execPath}" "${script}" %*\r\n`, 'utf8');
    return;
  }
  fs.writeFileSync(path.join(bin, 'claude'), `#!/bin/sh\nexec "${process.execPath}" "${script}" "$@"\n`, { mode: 0o755 });
}

const entry = (file, errors = [], warnings = []) => ({ file, errors, warnings, notes: ['ignored'] });

const REFUSED = JSON.stringify({
  success: false,
  manifest: entry('/ROOT/.claude-plugin/plugin.json', [], ['name: unusual']),
  contents: [
    entry('/ROOT/agents/builder.md', ['tools: unknown tool']),
    entry('/ROOT/CLAUDE.md', [], ['root: not loaded as project context'])
  ]
});

const PASSED = JSON.stringify({ success: true, manifest: entry('/ROOT/.claude-plugin/plugin.json'), contents: [entry('/ROOT/agents/builder.md')] });

function sandbox({ cli = true, manifest = true, status = 0, output = PASSED } = {}) {
  const base = fs.realpathSync(tempDir('bossy-plugin-validate-'));
  const bin = path.join(base, 'bin');
  const root = path.join(base, 'plugin');
  fs.mkdirSync(bin);
  fs.mkdirSync(path.join(root, 'skills'), { recursive: true });
  if (manifest) {
    fs.mkdirSync(path.join(root, '.claude-plugin'));
    fs.writeFileSync(path.join(root, '.claude-plugin', 'plugin.json'), '{"name":"fixture"}\n', 'utf8');
  }
  if (cli) writeFakeClaude(bin);
  const log = path.join(base, 'calls.log');
  const env = { PATH: bin, FAKE_LOG: log, FAKE_OUTPUT: output.replaceAll('/ROOT', JSON.stringify(root).slice(1, -1)), FAKE_STATUS: String(status) };
  return { root, env, calls: () => (fs.existsSync(log) ? fs.readFileSync(log, 'utf8').trim().split('\n') : []) };
}

function verdict(box) {
  const report = createReport();
  const printed = [];
  const log = console.log;
  console.log = (line) => printed.push(String(line));
  try {
    checkPluginValidate(report, createRepository(box.root), { env: box.env });
  } finally {
    console.log = log;
  }
  return { counts: report.counts(), detail: printed.join('\n') };
}

test('a plugin with no finding passes and runs strict JSON mode', () => {
  const box = sandbox();
  const { counts, detail } = verdict(box);
  assert.deepEqual(counts, { PASS: 1, FAIL: 0, WARN: 0, UNRUN: 0 }, detail);
  assert.deepEqual(box.calls(), [`plugin validate --strict --json ${box.root}`]);
});

test('each error and warning is one FAIL detail with its relative file', () => {
  const box = sandbox({ status: 1, output: REFUSED });
  const { counts, detail } = verdict(box);
  assert.equal(counts.FAIL, 3, detail);
  assert.match(detail, /^\[FAIL\] plugin validate: \.claude-plugin\/plugin\.json: name: unusual$/m);
  assert.match(detail, /^\[FAIL\] plugin validate: agents\/builder\.md: tools: unknown tool$/m);
  assert.match(detail, /^\[FAIL\] plugin validate: CLAUDE\.md: root: not loaded as project context$/m);
  assert.doesNotMatch(detail, /ignored/);
});

const LOCAL_ONLY = JSON.stringify({
  success: false,
  manifest: entry('/ROOT/.claude-plugin/plugin.json'),
  contents: [entry('/ROOT/CLAUDE.local.md', [], ['root: not loaded as project context'])]
});

const LOCAL_AND_TRACKED = JSON.stringify({
  success: false,
  manifest: entry('/ROOT/.claude-plugin/plugin.json'),
  contents: [entry('/ROOT/CLAUDE.local.md', [], ['root: not loaded as project context']), entry('/ROOT/CLAUDE.md', [], ['root: not loaded as project context'])]
});

function gitIgnoring(box, pattern) {
  execFileSync('git', ['-C', box.root, 'init', '-q']);
  fs.writeFileSync(path.join(box.root, '.gitignore'), `${pattern}\n`, 'utf8');
  return box;
}

test('a finding in a git-ignored file alone is PASS', () => {
  const box = gitIgnoring(sandbox({ status: 1, output: LOCAL_ONLY }), 'CLAUDE.local.md');
  const { counts, detail } = verdict(box);
  assert.deepEqual(counts, { PASS: 1, FAIL: 0, WARN: 0, UNRUN: 0 }, detail);
});

test('only the findings in tracked files fail when others are git-ignored', () => {
  const box = gitIgnoring(sandbox({ status: 1, output: LOCAL_AND_TRACKED }), 'CLAUDE.local.md');
  const { counts, detail } = verdict(box);
  assert.equal(counts.FAIL, 1, detail);
  assert.match(detail, /^\[FAIL\] plugin validate: CLAUDE\.md: root: not loaded as project context$/m);
  assert.doesNotMatch(detail, /CLAUDE\.local\.md/);
});

test('output that is not JSON is UNRUN', () => {
  const box = sandbox({ status: 1, output: 'boom' });
  const { counts, detail } = verdict(box);
  assert.deepEqual(counts, { PASS: 0, FAIL: 0, WARN: 0, UNRUN: 1 }, detail);
});

test('an exit other than 0 or 1 is UNRUN', () => {
  const box = sandbox({ status: 2, output: PASSED });
  const { counts, detail } = verdict(box);
  assert.deepEqual(counts, { PASS: 0, FAIL: 0, WARN: 0, UNRUN: 1 }, detail);
});

test('without claude on PATH the check is UNRUN', () => {
  const box = sandbox({ cli: false });
  const { counts, detail } = verdict(box);
  assert.deepEqual(counts, { PASS: 0, FAIL: 0, WARN: 0, UNRUN: 1 }, detail);
  assert.match(detail, /claude is not on PATH/);
});

test('a root without a plugin manifest is UNRUN and calls no claude', () => {
  const box = sandbox({ manifest: false });
  const { counts, detail } = verdict(box);
  assert.equal(counts.UNRUN, 1, detail);
  assert.deepEqual(box.calls(), []);
});
