import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { test } from 'node:test';
import { REPOSITORY_ROOT, tempDir } from './harness.mjs';

const HOOK = path.join(REPOSITORY_ROOT, 'scripts/hooks/stop-proof.mjs');

function makeGitRepo() {
  const dir = tempDir('stop-proof-repo-');
  for (const args of [
    ['init', '-q'],
    ['config', 'user.name', 'Jane Doe'],
    ['config', 'user.email', 'user@example.com']
  ]) {
    execFileSync('git', ['-C', dir, ...args], { stdio: 'ignore' });
  }
  fs.writeFileSync(path.join(dir, 'app.js'), 'export const x = 1;\n');
  fs.writeFileSync(path.join(dir, 'README.md'), '# Demo\n');
  execFileSync('git', ['-C', dir, 'add', '.'], { stdio: 'ignore' });
  execFileSync('git', ['-C', dir, 'commit', '-q', '-m', 'init'], { stdio: 'ignore' });
  return dir;
}

function writeTranscript(lines) {
  const dir = tempDir('stop-proof-log-');
  const file = path.join(dir, 'transcript.jsonl');
  fs.writeFileSync(file, lines.map((entry) => JSON.stringify(entry)).join('\n') + '\n');
  return file;
}

function bossySkillEntry(ts) {
  return {
    type: 'assistant',
    timestamp: new Date(ts).toISOString(),
    message: { role: 'assistant', content: [{ type: 'tool_use', id: 'tu_skill', name: 'Skill', input: { skill: 'bossy:build' } }] }
  };
}

function editEntry(ts, id = 'tu_edit') {
  return {
    type: 'assistant',
    timestamp: new Date(ts).toISOString(),
    message: { role: 'assistant', content: [{ type: 'tool_use', id, name: 'Edit', input: { file_path: 'app.js' } }] }
  };
}

function bashEntries(ts, id = 'tu_bash', isError = false, command = 'npm test') {
  const iso = new Date(ts).toISOString();
  return [
    { type: 'assistant', timestamp: iso, message: { role: 'assistant', content: [{ type: 'tool_use', id, name: 'Bash', input: { command } }] } },
    { type: 'user', timestamp: iso, message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, is_error: isError, content: 'ok' }] } }
  ];
}

function runStopProof(cwd, transcriptPath, stopHookActive = false, extra = {}) {
  return spawnSync(process.execPath, [HOOK], {
    input: JSON.stringify({ session_id: 's1', cwd, transcript_path: transcriptPath, hook_event_name: 'Stop', stop_hook_active: stopHookActive, ...extra }),
    encoding: 'utf8'
  });
}

test('blocks when a code file changes after the last passing Bash run in a bossy session', () => {
  const repo = makeGitRepo();
  const base = Date.now() - 20000;
  const target = path.join(repo, 'app.js');
  const transcript = writeTranscript([bossySkillEntry(base), ...bashEntries(base + 1000, 'b1', false), editEntry(base + 5000, 'e1')]);
  fs.writeFileSync(target, 'export const x = 2;\n');
  fs.utimesSync(target, (base + 6000) / 1000, (base + 6000) / 1000);

  const res = runStopProof(repo, transcript);
  assert.equal(res.status, 2, res.stderr);
  assert.match(res.stderr, /stop-proof: app\.js changed after the last passing command run/);
  assert.match(res.stderr, /Run the task's proof or test command/);
});

test('passes when a passing Bash run happens after the last edit', () => {
  const repo = makeGitRepo();
  const base = Date.now() - 20000;
  const target = path.join(repo, 'app.js');
  fs.writeFileSync(target, 'export const x = 2;\n');
  fs.utimesSync(target, (base + 2000) / 1000, (base + 2000) / 1000);
  const transcript = writeTranscript([bossySkillEntry(base), editEntry(base + 2000, 'e1'), ...bashEntries(base + 6000, 'b1', false)]);

  const res = runStopProof(repo, transcript);
  assert.equal(res.status, 0, res.stderr);
});

test('blocks when the last Bash run after the edit failed', () => {
  const repo = makeGitRepo();
  const base = Date.now() - 20000;
  const target = path.join(repo, 'app.js');
  fs.writeFileSync(target, 'export const x = 2;\n');
  fs.utimesSync(target, (base + 2000) / 1000, (base + 2000) / 1000);
  const transcript = writeTranscript([bossySkillEntry(base), editEntry(base + 2000, 'e1'), ...bashEntries(base + 6000, 'b1', true)]);

  const res = runStopProof(repo, transcript);
  assert.equal(res.status, 2, res.stderr);
  assert.match(res.stderr, /app\.js/);
});

test('passes when only markdown files changed, or outside bossy, or on stop_hook_active', () => {
  const repo = makeGitRepo();
  const base = Date.now() - 20000;
  fs.writeFileSync(path.join(repo, 'README.md'), '# Updated\n');
  const mdTranscript = writeTranscript([bossySkillEntry(base), editEntry(base + 2000, 'e1')]);
  assert.equal(runStopProof(repo, mdTranscript).status, 0);

  fs.writeFileSync(path.join(repo, 'app.js'), 'export const x = 3;\n');
  const plainTranscript = writeTranscript([editEntry(base + 2000, 'e1')]);
  assert.equal(runStopProof(repo, plainTranscript).status, 0);

  const blockingTranscript = writeTranscript([bossySkillEntry(base), editEntry(base + 2000, 'e1')]);
  assert.equal(runStopProof(repo, blockingTranscript, true).status, 0);
});

test('blocks when a Bash script modifies a code file with a newer mtime than the last passing Bash run', () => {
  const repo = makeGitRepo();
  const base = Date.now() - 20000;
  const target = path.join(repo, 'app.js');
  fs.writeFileSync(target, 'export const x = 9;\n');
  fs.utimesSync(target, (base + 6000) / 1000, (base + 6000) / 1000);
  const transcript = writeTranscript([bossySkillEntry(base), ...bashEntries(base + 1000, 'b1', false)]);

  const res = runStopProof(repo, transcript);
  assert.equal(res.status, 2, res.stderr);
  assert.match(res.stderr, /app\.js/);
});

test('blocks untracked code inside a new directory and ignores delegate marker inside tool_result or read-only sessions', () => {
  const repo = makeGitRepo();
  const base = Date.now() - 20000;
  fs.mkdirSync(path.join(repo, 'newdir'), { recursive: true });
  const nested = path.join(repo, 'newdir', 'helper.js');
  fs.writeFileSync(nested, 'export const y = 1;\n');
  fs.utimesSync(nested, (base + 6000) / 1000, (base + 6000) / 1000);

  const bossyTrace = writeTranscript([bossySkillEntry(base), editEntry(base + 5000, 'e1')]);
  const blocked = runStopProof(repo, bossyTrace);
  assert.equal(blocked.status, 2, blocked.stderr);
  assert.match(blocked.stderr, /newdir\/helper\.js/);

  const nonBossyReadTrace = writeTranscript([
    { type: 'user', timestamp: new Date(base).toISOString(), message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'r1', is_error: false, content: 'route work only to bossy:builder' }] } },
    editEntry(base + 2000, 'e1')
  ]);
  assert.equal(runStopProof(repo, nonBossyReadTrace).status, 0);

  const readOnlyBossyTrace = writeTranscript([bossySkillEntry(base)]);
  assert.equal(runStopProof(repo, readOnlyBossyTrace).status, 0);
});

test('handles non-string transcript_path safely and blocks deleted tracked code files without a later passing run', () => {
  const repo = makeGitRepo();
  const badPayload = spawnSync(process.execPath, [HOOK], {
    input: JSON.stringify({ session_id: 's1', cwd: repo, transcript_path: { bad: true }, hook_event_name: 'Stop' }),
    encoding: 'utf8'
  });
  assert.equal(badPayload.status, 0, badPayload.stderr);

  const base = Date.now() - 20000;
  fs.unlinkSync(path.join(repo, 'app.js'));
  const trace = writeTranscript([bossySkillEntry(base), ...bashEntries(base + 1000, 'b1', false)]);
  const res = runStopProof(repo, trace);
  assert.equal(res.status, 2, res.stderr);
  assert.match(res.stderr, /app\.js/);
});

test('blocks when the session edited a dirty file in a worktree the cwd repo ignores', () => {
  const repo = makeGitRepo();
  fs.writeFileSync(path.join(repo, '.gitignore'), '.claude/*\n');
  execFileSync('git', ['-C', repo, 'add', '.gitignore'], { stdio: 'ignore' });
  execFileSync('git', ['-C', repo, 'commit', '-q', '-m', 'ignore'], { stdio: 'ignore' });
  const worktree = path.join(repo, '.claude', 'worktrees', 'w');
  execFileSync('git', ['-C', repo, 'worktree', 'add', '-q', worktree], { stdio: 'ignore' });
  const target = path.join(worktree, 'app.js');
  fs.writeFileSync(target, 'export const x = 5;\n');
  const base = Date.now() - 20000;
  const transcript = writeTranscript([
    bossySkillEntry(base),
    { type: 'assistant', timestamp: new Date(base + 2000).toISOString(), message: { role: 'assistant', content: [{ type: 'tool_use', id: 'e1', name: 'Edit', input: { file_path: target } }] } }
  ]);

  const res = runStopProof(repo, transcript);
  assert.equal(res.status, 2, res.stderr);
  assert.match(res.stderr, /app\.js/);
});

test('passes when the session made no edit and only a failing Bash run, even with user changes in the repo', () => {
  const repo = makeGitRepo();
  fs.writeFileSync(path.join(repo, 'app.js'), 'export const x = 7;\n');
  const base = Date.now() - 20000;
  const transcript = writeTranscript([bossySkillEntry(base), ...bashEntries(base + 1000, 'b1', true)]);

  const res = runStopProof(repo, transcript);
  assert.equal(res.status, 0, res.stderr);
});

test('passes when the session only read a dirty file in another repo', () => {
  const repo = makeGitRepo();
  const other = makeGitRepo();
  const dirty = path.join(other, 'app.js');
  fs.writeFileSync(dirty, 'export const x = 3;\n');
  const base = Date.now() - 20000;
  const transcript = writeTranscript([
    bossySkillEntry(base),
    { type: 'assistant', timestamp: new Date(base + 1000).toISOString(), message: { role: 'assistant', content: [{ type: 'tool_use', id: 'e1', name: 'Edit', input: { file_path: path.join(repo, 'README.md') } }] } },
    { type: 'assistant', timestamp: new Date(base + 2000).toISOString(), message: { role: 'assistant', content: [{ type: 'tool_use', id: 'r1', name: 'Read', input: { file_path: dirty } }] } }
  ]);

  const res = runStopProof(repo, transcript);
  assert.equal(res.status, 0, res.stderr);
});

test('a read-only Bash run after an edit is no proof, but a test command is, alone or after a read-only part', () => {
  const repo = makeGitRepo();
  const base = Date.now() - 20000;
  const target = path.join(repo, 'app.js');
  fs.writeFileSync(target, 'export const x = 2;\n');
  fs.utimesSync(target, (base + 2000) / 1000, (base + 2000) / 1000);
  const after = (command) => writeTranscript([bossySkillEntry(base), editEntry(base + 2000, 'e1'), ...bashEntries(base + 6000, 'b1', false, command)]);

  for (const command of ['git status', 'git diff | head -5', 'ls && cat app.js; git log', "sed -n '1,5p' app.js", 'cd sub && git status']) {
    const res = runStopProof(repo, after(command));
    assert.equal(res.status, 2, `${command}: ${res.stderr}`);
    assert.match(res.stderr, /app\.js/);
  }
  for (const command of ['npm test', 'git status && npm test', 'git status\nnpm test', 'cd sub && npm test', 'sed -i s/1/2/ app.js', 'ls | xargs rm']) {
    const res = runStopProof(repo, after(command));
    assert.equal(res.status, 0, `${command}: ${res.stderr}`);
  }
});

test('treats the session as bossy when the Stop input names agent_type bossy:orchestrator', () => {
  const repo = makeGitRepo();
  const base = Date.now() - 20000;
  fs.writeFileSync(path.join(repo, 'app.js'), 'export const x = 4;\n');
  const transcript = writeTranscript([editEntry(base + 2000, 'e1')]);

  assert.equal(runStopProof(repo, transcript).status, 0);
  assert.equal(runStopProof(repo, transcript, false, { agent_type: 'other' }).status, 0);
  const res = runStopProof(repo, transcript, false, { agent_type: 'bossy:orchestrator' });
  assert.equal(res.status, 2, res.stderr);
  assert.match(res.stderr, /app\.js/);
});

test('passes when the session only edited markdown, even with a code file changed before the session', () => {
  const repo = makeGitRepo();
  const sessionStart = Date.now();
  fs.writeFileSync(path.join(repo, 'app.js'), 'export const x = 2;\n');
  const beforeSession = new Date(sessionStart - 3_600_000);
  fs.utimesSync(path.join(repo, 'app.js'), beforeSession, beforeSession);
  fs.writeFileSync(path.join(repo, 'README.md'), '# Demo, edited\n');
  const markdownEdit = {
    type: 'assistant',
    timestamp: new Date(sessionStart + 1000).toISOString(),
    message: { role: 'assistant', content: [{ type: 'tool_use', id: 'tu_md', name: 'Edit', input: { file_path: path.join(repo, 'README.md') } }] }
  };
  const transcript = writeTranscript([bossySkillEntry(sessionStart), markdownEdit]);
  const result = runStopProof(repo, transcript);
  assert.equal(result.status, 0, result.stderr);
});
