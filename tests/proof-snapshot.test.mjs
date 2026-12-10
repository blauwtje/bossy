import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { test } from 'node:test';
import { sessionStateFile } from '../scripts/lib/state-files.mjs';
import { worktreeTree } from '../scripts/lib/proof-tree.mjs';
import { REPOSITORY_ROOT, tempDir } from './harness.mjs';

const HOOK = path.join(REPOSITORY_ROOT, 'scripts/hooks/proof-snapshot.mjs');

const git = (root, ...args) => {
  const result = spawnSync('git', ['-C', root, ...args], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim();
};

function repo() {
  const root = fs.realpathSync(tempDir('proof-snapshot-'));
  git(root, 'init', '-q');
  fs.writeFileSync(path.join(root, 'a.js'), 'one\n');
  fs.writeFileSync(path.join(root, 'b.js'), 'two\n');
  git(root, '-c', 'user.name=t', '-c', 'user.email=t@example.com', 'add', '-A');
  git(root, '-c', 'user.name=t', '-c', 'user.email=t@example.com', 'commit', '-qm', 'init');
  return root;
}

function post(root, overrides = {}) {
  const event = { session_id: 's1', cwd: root, hook_event_name: 'PostToolUse', tool_name: 'Bash', tool_use_id: 'u1', tool_input: { command: 'npm test' }, tool_response: { stdout: 'ok' }, ...overrides };
  const result = spawnSync(process.execPath, [HOOK], { input: JSON.stringify(event), encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout + result.stderr, '');
}

function lookup(toolUseId, agentId) {
  const file = sessionStateFile('proof-tree', 's1\n' + (agentId ?? ''));
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8'))[toolUseId] ?? null : null;
}

test('worktreeTree sees edits, untracked and deleted files and leaves the real index alone', () => {
  const root = repo();
  const index = path.join(root, '.git', 'index');
  const before = fs.readFileSync(index);
  const clean = worktreeTree(root);
  assert.equal(clean, git(root, 'rev-parse', 'HEAD^{tree}'));
  fs.writeFileSync(path.join(root, 'a.js'), 'changed\n');
  fs.writeFileSync(path.join(root, 'new.js'), 'new\n');
  fs.rmSync(path.join(root, 'b.js'));
  const tree = worktreeTree(root);
  assert.notEqual(tree, clean);
  assert.equal(git(root, 'ls-tree', '--name-only', tree), 'a.js\nnew.js');
  assert.equal(git(root, 'show', tree + ':a.js'), 'changed');
  assert.deepEqual(fs.readFileSync(index), before);
});

test('a passing proof call stores the tree at the repository root of cwd', () => {
  const root = repo();
  fs.mkdirSync(path.join(root, 'sub'));
  fs.writeFileSync(path.join(root, 'a.js'), 'edited\n');
  post(path.join(root, 'sub'));
  assert.deepEqual(lookup('u1'), { root, tree: worktreeTree(root) });
  assert.equal(lookup('u1', 'agent-1'), null);
});

test('a REPL proof call is stored and a subagent keeps its own map', () => {
  const root = repo();
  post(root, { tool_name: 'REPL', tool_use_id: 'u2', agent_id: 'agent-1', tool_input: { code: 'await $`npm test`' } });
  assert.equal(lookup('u2', 'agent-1').tree, worktreeTree(root));
  assert.equal(lookup('u2'), null);
});

test('a non-proof call, a background call and a failed call store nothing', () => {
  const root = repo();
  post(root, { tool_use_id: 'n1', tool_input: { command: 'ls' } });
  post(root, { tool_use_id: 'n2', tool_input: { command: 'npm test', run_in_background: true } });
  post(root, { tool_use_id: 'n3', tool_response: { is_error: true } });
  for (const id of ['n1', 'n2', 'n3']) assert.equal(lookup(id), null);
});

test('only the last few proof trees are kept', () => {
  const root = repo();
  for (let index = 0; index < 12; index += 1) post(root, { tool_use_id: 'k' + index });
  assert.equal(lookup('k0'), null);
  assert.notEqual(lookup('k11'), null);
});

test('a cwd outside a repository stores nothing and exits 0', () => {
  post(fs.realpathSync(tempDir('proof-snapshot-bare-')), { tool_use_id: 'x1' });
  assert.equal(lookup('x1'), null);
});
