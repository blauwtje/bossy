import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { test } from 'node:test';
import { REPOSITORY_ROOT, tempDir } from './harness.mjs';

const HOOK = path.join(REPOSITORY_ROOT, 'scripts/hooks/stop-proof.mjs');
const BASE = Date.now() - 60000;
const BOM = String.fromCharCode(0xfeff);
const iso = (ms) => new Date(ms).toISOString();

const git = (dir, ...args) => execFileSync('git', ['-C', dir, ...args], { stdio: 'ignore' });

function makeGitRepo() {
  const dir = tempDir('stop-proof-repo-');
  git(dir, 'init', '-q');
  git(dir, 'config', 'user.name', 'Jane Doe');
  git(dir, 'config', 'user.email', 'user@example.com');
  fs.writeFileSync(path.join(dir, 'app.js'), 'export const x = 1;\n');
  fs.writeFileSync(path.join(dir, 'README.md'), '# Demo\n');
  git(dir, 'add', '.');
  git(dir, 'commit', '-q', '-m', 'init');
  return dir;
}

function touch(file, ms, text = 'export const x = 2;\n') {
  fs.writeFileSync(file, text);
  fs.utimesSync(file, ms / 1000, ms / 1000);
}

function writeTranscript(entries, newline = '\n') {
  const file = path.join(tempDir('stop-proof-log-'), 'transcript.jsonl');
  fs.writeFileSync(file, entries.map((entry) => JSON.stringify(entry)).join(newline) + newline);
  return file;
}

const toolUse = (ms, id, name, input) => ({ type: 'assistant', timestamp: iso(ms), message: { role: 'assistant', content: [{ type: 'tool_use', id, name, input }] } });
const toolResult = (ms, id, isError = false) => ({ type: 'user', timestamp: iso(ms), message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, is_error: isError, content: 'ok' }] } });
const start = (ms = BASE) => ({ type: 'user', timestamp: iso(ms), message: { role: 'user', content: 'please change app.js' } });
const bossySkill = (ms = BASE) => toolUse(ms, 'skill', 'Skill', { skill: 'bossy:build' });
const edit = (ms, file = 'app.js', id = `e${ms}`) => toolUse(ms, id, 'Edit', { file_path: file });
const bash = (ms, command, { isError = false, id = `b${ms}`, ...input } = {}) => [toolUse(ms, id, 'Bash', { command, ...input }), toolResult(ms, id, isError)];
const repl = (ms, code, isError = false) => [toolUse(ms, `r${ms}`, 'REPL', { code }), toolResult(ms, `r${ms}`, isError)];

function runStopProof(cwd, transcriptPath, { env = {}, stdin, ...extra } = {}) {
  const input = stdin ?? JSON.stringify({ session_id: 's1', cwd, transcript_path: transcriptPath, hook_event_name: 'Stop', stop_hook_active: false, ...extra });
  return spawnSync(process.execPath, [HOOK], { input, encoding: 'utf8', env: { ...process.env, BOSSY_ALWAYS_ON: '', ...env } });
}

function assertBlocks(result, file = 'app.js') {
  assert.equal(result.status, 2, result.stderr);
  assert.match(result.stderr, new RegExp(`stop-proof: ${file.replace('.', '\\.')} changed after the last passing test, check or build run`));
  assert.match(result.stderr, /Run the task's proof or test command/);
  assert.match(result.stderr, /scripts\/run-proof\.mjs" -- <command>/);
}

function assertPasses(result) {
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');
}

test('an ordinary session that edits a code file and runs no proof is blocked', () => {
  const repo = makeGitRepo();
  touch(path.join(repo, 'app.js'), BASE + 2000);
  assertBlocks(runStopProof(repo, writeTranscript([start(), edit(BASE + 2000)])));
});

test('BOSSY_ALWAYS_ON=0 checks only bossy sessions', () => {
  const repo = makeGitRepo();
  touch(path.join(repo, 'app.js'), BASE + 2000);
  const plain = writeTranscript([start(), edit(BASE + 2000)]);
  const off = { env: { BOSSY_ALWAYS_ON: '0' } };
  assertPasses(runStopProof(repo, plain, off));
  assertPasses(runStopProof(repo, plain, { ...off, agent_type: 'other' }));
  assertBlocks(runStopProof(repo, plain, { ...off, agent_type: 'bossy:orchestrator' }));
  assertBlocks(runStopProof(repo, writeTranscript([bossySkill(), edit(BASE + 2000)]), off));
});

test('a passing test run after the last edit lets the session stop', () => {
  const repo = makeGitRepo();
  touch(path.join(repo, 'app.js'), BASE + 2000);
  assertPasses(runStopProof(repo, writeTranscript([start(), edit(BASE + 2000), ...bash(BASE + 6000, 'npm test')])));
});

test('an edit after the last passing test run, or a failing run after the edit, is blocked', () => {
  const repo = makeGitRepo();
  touch(path.join(repo, 'app.js'), BASE + 5000);
  assertBlocks(runStopProof(repo, writeTranscript([start(), ...bash(BASE + 1000, 'npm test'), edit(BASE + 5000)])));
  assertBlocks(runStopProof(repo, writeTranscript([start(), edit(BASE + 5000), ...bash(BASE + 6000, 'npm test', { isError: true })])));
});

test('a passing command that runs no test, check or build is no proof', () => {
  const repo = makeGitRepo();
  touch(path.join(repo, 'app.js'), BASE + 2000);
  const commands = ['true', 'mkdir out', 'sed -i s/1/2/ app.js', 'git commit -am wip', 'git status', "sed -n '1,5p' app.js", 'ls | xargs rm', 'grep -rn jest src', 'git commit -m "fix tsc"', 'echo npm test'];
  for (const command of commands) {
    assertBlocks(runStopProof(repo, writeTranscript([start(), edit(BASE + 2000), ...bash(BASE + 6000, command)])));
  }
  assertBlocks(runStopProof(repo, writeTranscript([start(), edit(BASE + 2000), ...bash(BASE + 6000, 'npm test', { run_in_background: true })])));
});

test('a test, check, build, typecheck or run-proof command is proof, alone or after another part', () => {
  const repo = makeGitRepo();
  touch(path.join(repo, 'app.js'), BASE + 2000);
  const commands = [
    'npm test', 'git status && npm test', 'git status\nnpm test', 'cd sub && pnpm run typecheck', 'npm run check', 'yarn build',
    'node --test tests/a.test.mjs', 'npx vitest run', 'npx tsc --noEmit', 'pytest -q', 'go test ./...', 'cargo test',
    'node "/My Plugins/bossy/scripts/run-proof.mjs" -- npm test', 'node --import ./tests/clean-run-env.mjs --test tests/a.test.mjs',
    'CI=1 npm test', 'deno test', 'bundle exec rspec'
  ];
  for (const command of commands) {
    assertPasses(runStopProof(repo, writeTranscript([start(), edit(BASE + 2000), ...bash(BASE + 6000, command)])));
  }
});

test('a REPL script that runs a test is proof unless it throws', () => {
  const repo = makeGitRepo();
  touch(path.join(repo, 'app.js'), BASE + 2000);
  assertPasses(runStopProof(repo, writeTranscript([start(), edit(BASE + 2000), ...repl(BASE + 6000, 'await $`npm test`')])));
  assertPasses(runStopProof(repo, writeTranscript([start(), edit(BASE + 2000), ...repl(BASE + 6000, "await inW('npm test')")])));
  assertBlocks(runStopProof(repo, writeTranscript([start(), edit(BASE + 2000), ...repl(BASE + 6000, 'await $`npm test`', true)])));
});

test('an edit the session already committed is still blocked without a later proof', () => {
  const repo = makeGitRepo();
  touch(path.join(repo, 'app.js'), BASE + 2000);
  git(repo, 'commit', '-q', '-am', 'change');
  assertBlocks(runStopProof(repo, writeTranscript([start(), ...bash(BASE + 1000, 'npm test'), edit(BASE + 2000), ...bash(BASE + 3000, 'git commit -am change')])));
});

test('a file a Bash command changed is blocked, dirty or committed, even with no Edit call', () => {
  const repo = makeGitRepo();
  touch(path.join(repo, 'app.js'), BASE + 3200);
  assertBlocks(runStopProof(repo, writeTranscript([start(), ...bash(BASE + 1000, 'npm test'), ...bash(BASE + 3000, 'sed -i s/1/2/ app.js')])));
  git(repo, 'commit', '-q', '-am', 'change');
  assertBlocks(runStopProof(repo, writeTranscript([start(), ...bash(BASE + 1000, 'npm test'), ...bash(BASE + 3000, 'sed -i s/1/2/ app.js && git commit -am x')])));
});

test('a file deleted by a Bash command is blocked without a later proof', () => {
  const repo = makeGitRepo();
  fs.unlinkSync(path.join(repo, 'app.js'));
  fs.utimesSync(repo, (BASE + 3200) / 1000, (BASE + 3200) / 1000);
  assertBlocks(runStopProof(repo, writeTranscript([start(), ...bash(BASE + 1000, 'npm test'), ...bash(BASE + 3000, 'rm app.js')])));
});

test('a change no session call made, such as the user editing before or beside the session, is not blamed', () => {
  const repo = makeGitRepo();
  touch(path.join(repo, 'app.js'), BASE - 30000);
  assertPasses(runStopProof(repo, writeTranscript([start(), ...bash(BASE + 1000, 'sed -i s/a/b/ other.txt', { isError: true })])));
  touch(path.join(repo, 'app.js'), BASE + 9000);
  assertPasses(runStopProof(repo, writeTranscript([start(), ...bash(BASE + 1000, 'mkdir out'), ...bash(BASE + 20000, 'git status')])));
});

test('a read-only command that redirects into a file counts as an edit', () => {
  const repo = makeGitRepo();
  touch(path.join(repo, 'app.js'), BASE + 3200);
  for (const command of ['echo "x" > app.js', 'cat > app.js', 'echo y >> app.js']) {
    assertBlocks(runStopProof(repo, writeTranscript([start(), ...bash(BASE + 1000, 'npm test'), ...bash(BASE + 3000, command)])));
  }
  assertPasses(runStopProof(repo, writeTranscript([start(), ...bash(BASE + 1000, 'npm test'), ...bash(BASE + 3000, 'git status 2>&1 > /dev/null')])));
});

test('git commands neither prove nor count as edits, so a merge of proven work passes', () => {
  const repo = makeGitRepo();
  touch(path.join(repo, 'app.js'), BASE + 3200);
  assertPasses(runStopProof(repo, writeTranscript([start(), ...bash(BASE + 3000, 'git merge --squash feature')])));
});

test('a quoted separator in a git command does not make it an edit, so a merge of proven work passes', () => {
  const repo = makeGitRepo();
  touch(path.join(repo, 'app.js'), BASE + 5200);
  const land = 'git commit -qam "fix" -m "Evidence: it failed before; it passes after" && git merge --ff-only fix 2>&1 | tail -1';
  assertPasses(runStopProof(repo, writeTranscript([start(), edit(BASE + 2000), ...bash(BASE + 3000, 'npm test'), ...bash(BASE + 5000, land)])));
});

test('a redirect inside a quoted commit message does not make a git command an edit', () => {
  const repo = makeGitRepo();
  touch(path.join(repo, 'app.js'), BASE + 5200);
  const land = 'git commit -qam "fix" -m "curl -f url > app.js was proof" && git merge --ff-only fix';
  assertPasses(runStopProof(repo, writeTranscript([start(), edit(BASE + 2000), ...bash(BASE + 3000, 'npm test'), ...bash(BASE + 5000, land)])));
});

test('markdown-only changes, a stop_hook_active retry and a non-git directory pass', () => {
  const repo = makeGitRepo();
  touch(path.join(repo, 'README.md'), BASE + 2000, '# New\n');
  assertPasses(runStopProof(repo, writeTranscript([start(), edit(BASE + 2000, 'README.md')])));
  touch(path.join(repo, 'app.js'), BASE + 2000);
  assertPasses(runStopProof(repo, writeTranscript([start(), edit(BASE + 2000)]), { stop_hook_active: true }));
  const plain = tempDir('stop-proof-plain-');
  touch(path.join(plain, 'app.js'), BASE + 2000);
  assertPasses(runStopProof(plain, writeTranscript([start(), edit(BASE + 2000)])));
});

test('a new untracked file in a new directory is named', () => {
  const repo = makeGitRepo();
  fs.mkdirSync(path.join(repo, 'newdir'));
  touch(path.join(repo, 'newdir', 'helper.js'), BASE + 2000);
  const created = toolUse(BASE + 2000, 'w1', 'Write', { file_path: 'newdir/helper.js' });
  assertBlocks(runStopProof(repo, writeTranscript([start(), created])), 'newdir/helper.js');
});

test('a dirty file in a worktree the cwd repo ignores is checked when the session edited it', () => {
  const repo = makeGitRepo();
  fs.writeFileSync(path.join(repo, '.gitignore'), '.claude/*\n');
  git(repo, 'add', '.gitignore');
  git(repo, 'commit', '-q', '-m', 'ignore');
  const worktree = path.join(repo, '.claude', 'worktrees', 'w');
  git(repo, 'worktree', 'add', '-q', worktree);
  const target = path.join(worktree, 'app.js');
  touch(target, BASE + 2000);
  assertBlocks(runStopProof(repo, writeTranscript([start(), edit(BASE + 2000, target)])));
});

test('reading a dirty file in another repo is not blamed', () => {
  const repo = makeGitRepo();
  const other = makeGitRepo();
  const dirty = path.join(other, 'app.js');
  touch(dirty, BASE + 2000);
  const read = toolUse(BASE + 2000, 'r1', 'Read', { file_path: dirty });
  assertPasses(runStopProof(repo, writeTranscript([start(), edit(BASE + 1000, path.join(repo, 'README.md')), read])));
});

test('a CRLF transcript and a BOM-prefixed input are read', () => {
  const repo = makeGitRepo();
  touch(path.join(repo, 'app.js'), BASE + 2000);
  const transcript = writeTranscript([start(), edit(BASE + 2000)], '\r\n');
  assertBlocks(runStopProof(repo, transcript));
  const stdin = BOM + JSON.stringify({ session_id: 's1', cwd: repo, transcript_path: transcript, hook_event_name: 'Stop' });
  assertBlocks(runStopProof(repo, transcript, { stdin }));
});

test('broken input ends quietly with exit 0', () => {
  const repo = makeGitRepo();
  for (const stdin of ['{not json', '', 'null', '[]', JSON.stringify({ cwd: repo, transcript_path: { bad: true } }), JSON.stringify({ cwd: repo, transcript_path: '/no/such/file' })]) {
    const result = runStopProof(repo, '', { stdin });
    assertPasses(result);
    assert.equal(result.stdout, '');
  }
});

test('SubagentStop checks the transcript of a bossy:builder only', () => {
  const repo = makeGitRepo();
  touch(path.join(repo, 'app.js'), BASE + 2000);
  const builder = writeTranscript([start(), edit(BASE + 2000)]);
  const lead = writeTranscript([start()]);
  const subagent = (agentType) => ({ hook_event_name: 'SubagentStop', agent_type: agentType, agent_transcript_path: builder });
  assertBlocks(runStopProof(repo, lead, subagent('bossy:builder')));
  assertPasses(runStopProof(repo, lead, subagent('bossy:researcher')));
});

test('a session that only edited markdown passes, even with a code file changed before the session', () => {
  const repo = makeGitRepo();
  touch(path.join(repo, 'app.js'), BASE - 3_600_000);
  touch(path.join(repo, 'README.md'), BASE + 2000, '# Demo, edited\n');
  assertPasses(runStopProof(repo, writeTranscript([bossySkill(), edit(BASE + 2000, path.join(repo, 'README.md'))])));
});
