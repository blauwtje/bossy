import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { test } from 'node:test';
import { saveProofTree, worktreeTree } from '../scripts/lib/proof-tree.mjs';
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
  assert.match(result.stderr, /do not repeat your earlier report/);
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
  const stdin = BOM + JSON.stringify({ session_id: 's2', cwd: repo, transcript_path: transcript, hook_event_name: 'Stop' });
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

const RUN_PROOF = path.join(REPOSITORY_ROOT, 'scripts/run-proof.mjs');
const blockText = (file) => `stop-proof: ${file} changed after the last passing test, check or build run.\nRun the task's proof or test command now and read its output before reporting.\nThen reply with only the proof result and any correction; do not repeat your earlier report.\nIf this hook does not count your check, run it as node "${RUN_PROOF}" -- <command>.\n`;
const billed = (entry, n) => ({ ...entry, message: { ...entry.message, id: `m${n}`, model: 'claude-sonnet-5-5', usage: { input_tokens: 10, output_tokens: 1 } } });
const telemetryLog = () => path.join(tempDir('stop-proof-telemetry-'), 'telemetry.jsonl');
const readLog = (log) => (fs.existsSync(log) ? fs.readFileSync(log, 'utf8').trimEnd().split('\n').map((line) => JSON.parse(line)) : []);
const subagentStop = (agentType, agentTranscript, log) => ({ hook_event_name: 'SubagentStop', agent_type: agentType, agent_transcript_path: agentTranscript, env: { BOSSY_TELEMETRY: log } });

test('a bossy:builder stop with an unproven edit blocks with the same text and appends no telemetry line', () => {
  const repo = makeGitRepo();
  touch(path.join(repo, 'app.js'), BASE + 2000);
  const log = telemetryLog();
  const builder = writeTranscript([start(), billed(edit(BASE + 2000), 1)]);
  const result = runStopProof(repo, writeTranscript([start()]), subagentStop('bossy:builder', builder, log));
  assert.equal(result.status, 2);
  assert.equal(result.stderr, blockText('app.js'));
  assert.deepEqual(readLog(log), []);
});

test('a blocked bossy:builder stop and its stop_hook_active re-stop append one telemetry line', () => {
  const repo = makeGitRepo();
  touch(path.join(repo, 'app.js'), BASE + 2000);
  const log = telemetryLog();
  const lead = writeTranscript([start()]);
  const builder = writeTranscript([start(), billed(edit(BASE + 2000), 1)]);
  assert.equal(runStopProof(repo, lead, subagentStop('bossy:builder', builder, log)).status, 2);
  assertPasses(runStopProof(repo, lead, { ...subagentStop('bossy:builder', builder, log), stop_hook_active: true }));
  const lines = readLog(log);
  assert.equal(lines.length, 1);
  assert.equal(lines[0].agent, 'bossy:builder');
  assert.equal(lines[0].model, 'sonnet');
});

test('a failing telemetry write changes neither a pass nor a block', () => {
  const repo = makeGitRepo();
  touch(path.join(repo, 'app.js'), BASE + 2000);
  const parent = path.join(tempDir('stop-proof-telemetry-'), 'a-file');
  fs.writeFileSync(parent, 'x');
  const log = path.join(parent, 'telemetry.jsonl');
  const lead = writeTranscript([start()]);
  const proven = writeTranscript([start(), billed(edit(BASE + 2000), 1), ...bash(BASE + 6000, 'npm test')]);
  assertPasses(runStopProof(repo, lead, subagentStop('bossy:builder', proven, log)));
  const unproven = runStopProof(repo, lead, subagentStop('bossy:builder', writeTranscript([start(), billed(edit(BASE + 2000), 1)]), log));
  assert.equal(unproven.status, 2);
  assert.equal(unproven.stderr, blockText('app.js'));
});

test('another bossy agent gets a telemetry line and no block, and a non-bossy agent gets neither', () => {
  const repo = makeGitRepo();
  touch(path.join(repo, 'app.js'), BASE + 2000);
  const lead = writeTranscript([start()]);
  const agent = writeTranscript([start(), billed(edit(BASE + 2000), 1)]);
  const researcherLog = telemetryLog();
  assertPasses(runStopProof(repo, lead, subagentStop('bossy:researcher', agent, researcherLog)));
  assert.equal(readLog(researcherLog).length, 1);
  const exploreLog = telemetryLog();
  assertPasses(runStopProof(repo, lead, subagentStop('Explore', agent, exploreLog)));
  assert.deepEqual(readLog(exploreLog), []);
});

test('hooks.json runs exactly one SubagentStop command, the proof gate', () => {
  const config = JSON.parse(fs.readFileSync(path.join(REPOSITORY_ROOT, 'hooks/hooks.json'), 'utf8'));
  const commands = config.hooks.SubagentStop.flatMap((group) => group.hooks.filter((hook) => hook.type === 'command'));
  assert.equal(commands.length, 1);
  assert.deepEqual(commands[0].args, ['${CLAUDE_PLUGIN_ROOT}/scripts/hooks/stop-proof.mjs']);
});

test('a BOM-prefixed transcript whose first line is an Edit is blocked', () => {
  const repo = makeGitRepo();
  touch(path.join(repo, 'app.js'), BASE + 2000);
  const file = path.join(tempDir('stop-proof-log-'), 'transcript.jsonl');
  fs.writeFileSync(file, BOM + JSON.stringify(edit(BASE + 2000)) + '\n');
  assertBlocks(runStopProof(repo, file));
});

const textLine = (ms, text) => ({ type: 'assistant', timestamp: iso(ms), message: { role: 'assistant', content: [{ type: 'text', text }] } });
const readResult = (ms, id, content) => ({ type: 'user', timestamp: iso(ms), message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, content }] } });

test('an Edit quoted inside a text block or a Read result is no edit', () => {
  const repo = makeGitRepo();
  touch(path.join(repo, 'app.js'), BASE + 2000);
  const quoted = JSON.stringify(edit(BASE + 2000));
  const entries = [start(), textLine(BASE + 1000, quoted), toolUse(BASE + 1500, 'rd1', 'Read', { file_path: 'notes.txt' }), readResult(BASE + 1600, 'rd1', quoted)];
  assertPasses(runStopProof(repo, writeTranscript(entries)));
});

test('a large text line and a Read result leave the verdict as it was', () => {
  const repo = makeGitRepo();
  touch(path.join(repo, 'app.js'), BASE + 2000);
  const big = 'x'.repeat(2_000_000);
  const noise = [textLine(BASE + 3000, big), toolUse(BASE + 3500, 'rd1', 'Read', { file_path: 'app.js' }), readResult(BASE + 3600, 'rd1', big)];
  assertBlocks(runStopProof(repo, writeTranscript([start(), edit(BASE + 2000), ...noise])));
  assertPasses(runStopProof(repo, writeTranscript([start(), edit(BASE + 2000), ...noise, ...bash(BASE + 6000, 'npm test')])));
});

test('a passing Bash proof counts when its result shares a line with other results', () => {
  const repo = makeGitRepo();
  touch(path.join(repo, 'app.js'), BASE + 2000);
  const calls = { type: 'assistant', timestamp: iso(BASE + 6000), message: { role: 'assistant', content: [
    { type: 'tool_use', id: 'rd1', name: 'Read', input: { file_path: 'app.js' } },
    { type: 'tool_use', id: 'b1', name: 'Bash', input: { command: 'npm test' } }
  ] } };
  const results = { type: 'user', timestamp: iso(BASE + 6500), message: { role: 'user', content: [
    { type: 'tool_result', tool_use_id: 'rd1', content: 'file text' },
    { type: 'tool_result', tool_use_id: 'b1', is_error: false, content: 'ok' }
  ] } };
  assertPasses(runStopProof(repo, writeTranscript([start(), edit(BASE + 2000), calls, results])));
});

function fakeGitPath() {
  const realGit = process.env.PATH.split(path.delimiter).map((dir) => path.join(dir, 'git')).find((file) => fs.existsSync(file));
  const dir = tempDir('stop-proof-fake-git-');
  const log = path.join(dir, 'calls.log');
  fs.writeFileSync(path.join(dir, 'git'), `#!/bin/sh\necho "$*" >> "${log}"\nexec "${realGit}" "$@"\n`, { mode: 0o755 });
  return { env: { PATH: dir + path.delimiter + process.env.PATH }, log };
}

test('a transcript whose proof follows every edit runs no git, and an unproven edit still does', () => {
  const repo = makeGitRepo();
  touch(path.join(repo, 'app.js'), BASE + 2000);
  const proven = fakeGitPath();
  assertPasses(runStopProof(repo, writeTranscript([start(), edit(BASE + 2000), ...bash(BASE + 6000, 'npm test')]), { env: proven.env }));
  assert.equal(fs.existsSync(proven.log), false);
  const unproven = fakeGitPath();
  assertBlocks(runStopProof(repo, writeTranscript([start(), edit(BASE + 2000)]), { env: unproven.env }));
  assert.ok(fs.readFileSync(unproven.log, 'utf8').length > 0);
});

const commitAs = (dir, email, ...args) => execFileSync('git', ['-C', dir, 'commit', '-q', ...args], { stdio: 'ignore', env: { ...process.env, GIT_COMMITTER_NAME: 'Release Bot', GIT_COMMITTER_EMAIL: email } });

function repoBeforeSession() {
  const dir = makeGitRepo();
  execFileSync('git', ['-C', dir, 'commit', '-q', '--amend', '--no-edit'], { stdio: 'ignore', env: { ...process.env, GIT_COMMITTER_DATE: iso(BASE - 3_600_000) } });
  return dir;
}

const IDENTITY_NOTE = /stop-proof: the reflog could not be read, so only the committer tells local commits from pulled ones; a pull or merge of your own commits can still be blamed here\./;
const pullWindow = () => writeTranscript([start(), ...bash(BASE + 1000, 'npm test'), ...bash(BASE + 3000, 'git pull && npm ci')]);
const intoPullWindow = (dir, ...files) => files.forEach((file) => fs.utimesSync(path.join(dir, file), (BASE + 3200) / 1000, (BASE + 3200) / 1000));

function cloneOf(upstream) {
  const local = tempDir('stop-proof-clone-');
  git(local, 'clone', '-q', upstream, '.');
  git(local, 'config', 'user.name', 'Jane Doe');
  git(local, 'config', 'user.email', 'me@example.com');
  return local;
}

function pulledRepo(email) {
  const upstream = repoBeforeSession();
  const local = cloneOf(upstream);
  fs.writeFileSync(path.join(upstream, 'app.js'), 'export const x = 2;\n');
  commitAs(upstream, email, '-am', 'chore(release): 3.1.2');
  git(local, 'pull', '-q', '--ff-only');
  intoPullWindow(local, 'app.js');
  return local;
}

test('a commit made here in a shell window is blamed, whoever its committer is', () => {
  const session = writeTranscript([start(), ...bash(BASE + 1000, 'npm test'), ...repl(BASE + 3000, 'await $`git commit -am fix`')]);
  for (const email of ['bot@example.com', 'user@example.com']) {
    const repo = repoBeforeSession();
    touch(path.join(repo, 'app.js'), BASE + 3200);
    commitAs(repo, email, '-am', 'fix: app');
    assertBlocks(runStopProof(repo, session));
  }
});

const commitBeforeSession = (dir, message) => execFileSync('git', ['-C', dir, 'commit', '-qam', message], { stdio: 'ignore', env: { ...process.env, GIT_COMMITTER_DATE: iso(BASE - 3_600_000) } });

test('a commit a conflicted rebase rewrites here is blamed', () => {
  const repo = repoBeforeSession();
  git(repo, 'checkout', '-q', '-b', 'side');
  fs.writeFileSync(path.join(repo, 'app.js'), 'export const x = 3;\n');
  commitBeforeSession(repo, 'fix: side');
  git(repo, 'checkout', '-q', '-');
  fs.writeFileSync(path.join(repo, 'app.js'), 'export const x = 4;\n');
  commitBeforeSession(repo, 'fix: main');
  git(repo, 'checkout', '-q', 'side');
  spawnSync('git', ['-C', repo, 'rebase', '-q', '-'], { stdio: 'ignore' });
  touch(path.join(repo, 'app.js'), BASE + 3200, 'export const x = 5;\n');
  git(repo, 'add', 'app.js');
  execFileSync('git', ['-C', repo, 'rebase', '--continue'], { stdio: 'ignore', env: { ...process.env, GIT_EDITOR: 'true' } });
  intoPullWindow(repo, 'app.js');
  assertBlocks(runStopProof(repo, writeTranscript([start(), ...bash(BASE + 1000, 'npm test'), ...repl(BASE + 3000, 'await $`git rebase --continue`')])));
});

test('a fast-forward pull is not blamed, whether it brings my own commits or another committer\'s', () => {
  for (const email of ['bot@example.com', 'me@example.com']) assertPasses(runStopProof(pulledRepo(email), pullWindow()));
});

test('a pull that merges my own and another committer\'s commits is not blamed', () => {
  const upstream = repoBeforeSession();
  const local = cloneOf(upstream);
  fs.writeFileSync(path.join(local, 'README.md'), '# Local\n');
  git(local, 'commit', '-qam', 'docs: local');
  fs.writeFileSync(path.join(upstream, 'app.js'), 'export const x = 2;\n');
  commitAs(upstream, 'me@example.com', '-am', 'fix: from my other machine');
  fs.writeFileSync(path.join(upstream, 'lib.js'), 'export const y = 1;\n');
  git(upstream, 'add', 'lib.js');
  commitAs(upstream, 'bot@example.com', '-m', 'feat: from someone else');
  git(local, 'pull', '-q', '--no-rebase', '--no-edit');
  intoPullWindow(local, 'app.js', 'lib.js');
  assertPasses(runStopProof(local, pullWindow()));
});

test('without a readable reflog only the local committer\'s commits are blamed, and the block says a pull of my own commits can be blamed', () => {
  const breakReflog = {
    missing: (dir) => fs.rmSync(path.join(dir, '.git', 'logs'), { recursive: true }),
    unreadable: (dir) => fs.chmodSync(path.join(dir, '.git', 'logs'), 0o000)
  };
  for (const [name, breakIt] of Object.entries(breakReflog)) {
    for (const [email, isBlamed] of [['bot@example.com', false], ['me@example.com', true]]) {
      const local = pulledRepo(email);
      breakIt(local);
      try {
        const result = runStopProof(local, pullWindow());
        if (!isBlamed) assertPasses(result);
        else {
          assertBlocks(result);
          assert.match(result.stderr, IDENTITY_NOTE, name);
        }
      } finally {
        if (name === 'unreadable') fs.chmodSync(path.join(local, '.git', 'logs'), 0o755);
      }
    }
  }
});

test('a fast-forward pull of my own commits is not blamed when the reflog prints more than 1 MiB', () => {
  const local = pulledRepo('me@example.com');
  git(local, 'branch', 'busy');
  const head = execFileSync('git', ['-C', local, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  const entry = `${head} ${head} Jane Doe <me@example.com> 1700000000 +0000\treset: moving to ${'x'.repeat(200)}\n`;
  fs.appendFileSync(path.join(local, '.git', 'logs', 'refs', 'heads', 'busy'), entry.repeat(6000));
  assertPasses(runStopProof(local, pullWindow()));
});

test('a blamed edit with a readable reflog carries no committer note', () => {
  const repo = repoBeforeSession();
  touch(path.join(repo, 'app.js'), BASE + 2000);
  const result = runStopProof(repo, writeTranscript([start(), edit(BASE + 2000)]));
  assertBlocks(result);
  assert.doesNotMatch(result.stderr, IDENTITY_NOTE);
});

function conflictedPullThenReset() {
  const upstream = repoBeforeSession();
  const local = cloneOf(upstream);
  fs.writeFileSync(path.join(local, 'app.js'), 'export const x = 2;\n');
  git(local, 'commit', '-qam', 'fix: proven here');
  saveProofTree({ sessionId: 's1', toolUseId: `b${BASE + 2000}`, root: fs.realpathSync(local), tree: worktreeTree(local) });
  git(upstream, 'pull', '-q', '--ff-only', local, 'HEAD');
  fs.writeFileSync(path.join(local, 'app.js'), 'export const x = 3;\n');
  git(local, 'commit', '-qam', 'wip: local');
  fs.writeFileSync(path.join(upstream, 'app.js'), 'export const x = 4;\n');
  commitAs(upstream, 'bot@example.com', '-am', 'fix: upstream');
  spawnSync('git', ['-C', local, 'pull', '-q', '--no-rebase', '--no-edit'], { stdio: 'ignore' });
  git(local, 'merge', '--abort');
  git(local, 'reset', '-q', '--keep', 'origin/main~1');
  intoPullWindow(local, 'app.js');
  return local;
}

test('a conflicted pull, merge --abort and reset --keep back to proven content is not blamed', () => {
  const local = conflictedPullThenReset();
  const steps = [start(), ...repl(BASE + 1000, 'await $`git commit -qam fix && git push`'), ...bash(BASE + 2000, 'npm test'), ...repl(BASE + 3000, 'await $`git pull; git merge --abort; git reset --keep origin/main~1`')];
  assertPasses(runStopProof(local, writeTranscript(steps)));
});

const tryGit = (dir, ...args) => spawnSync('git', ['-C', dir, ...args], { stdio: 'ignore' });
const setApp = (dir, n) => fs.writeFileSync(path.join(dir, 'app.js'), `export const x = ${n};\n`);

const GIT_VARIANTS = {
  'merge --abort': { run: (dir) => { tryGit(dir, 'merge', 'topic'); tryGit(dir, 'merge', '--abort'); } },
  'reset --hard': { run: (dir) => { setApp(dir, 3); git(dir, 'commit', '-qam', 'wip'); git(dir, 'reset', '-q', '--hard', 'HEAD~1'); } },
  checkout: { run: (dir) => { git(dir, 'checkout', '-q', 'topic'); git(dir, 'checkout', '-q', 'main'); } },
  switch: { run: (dir) => { git(dir, 'switch', '-q', 'topic'); git(dir, 'switch', '-q', 'main'); } },
  'rebase --abort': { run: (dir) => { tryGit(dir, 'rebase', 'topic'); tryGit(dir, 'rebase', '--abort'); } },
  'stash push and pop': { before: (dir) => setApp(dir, 3), run: (dir) => { git(dir, 'stash', 'push', '-q'); git(dir, 'stash', 'pop', '-q'); } },
  'cherry-pick --abort': { run: (dir) => { tryGit(dir, 'cherry-pick', 'topic'); tryGit(dir, 'cherry-pick', '--abort'); } }
};

function repoAfterVariant({ before = () => {}, run }, { isContentChanged }) {
  const dir = repoBeforeSession();
  git(dir, 'switch', '-q', '-c', 'topic');
  setApp(dir, 5);
  git(dir, 'commit', '-qam', 'topic');
  git(dir, 'switch', '-q', 'main');
  setApp(dir, 2);
  git(dir, 'commit', '-qam', 'fix: proven here');
  before(dir);
  saveProofTree({ sessionId: 's1', toolUseId: `b${BASE + 2000}`, root: fs.realpathSync(dir), tree: worktreeTree(dir) });
  run(dir);
  if (isContentChanged) setApp(dir, 9);
  intoPullWindow(dir, 'app.js');
  return dir;
}

test('every git command that ends at proven content is not blamed, and the same with a real change is', () => {
  const session = writeTranscript([start(), ...bash(BASE + 2000, 'npm test'), ...repl(BASE + 3000, 'await $`git churn`')]);
  for (const variant of Object.values(GIT_VARIANTS)) {
    assertPasses(runStopProof(repoAfterVariant(variant, { isContentChanged: false }), session));
    assertBlocks(runStopProof(repoAfterVariant(variant, { isContentChanged: true }), session));
  }
});

test('a second Stop in the same state prints nothing, and a new edit to the same file blocks again', () => {
  const repo = makeGitRepo();
  const session = writeTranscript([start(), edit(BASE + 2000)]);
  const stop = () => runStopProof(repo, session, { session_id: 'dedupe' });
  touch(path.join(repo, 'app.js'), BASE + 2000);
  assertBlocks(stop());
  assertPasses(stop());
  touch(path.join(repo, 'app.js'), BASE + 2000, 'export const x = 7;\n');
  assertBlocks(stop());
});

test('a state blocked before and reached again after a later proof blocks again', () => {
  const repo = makeGitRepo();
  const session = writeTranscript([start(), edit(BASE + 2000)]);
  const stop = () => runStopProof(repo, session, { session_id: 'dedupe-again' });
  touch(path.join(repo, 'app.js'), BASE + 2000);
  assertBlocks(stop());
  const later = [...bash(BASE + 3000, 'npm test'), edit(BASE + 4000), ...bash(BASE + 5000, 'npm test'), edit(BASE + 6000)];
  fs.appendFileSync(session, later.map((entry) => JSON.stringify(entry)).join('\n') + '\n');
  touch(path.join(repo, 'app.js'), BASE + 6000);
  assertBlocks(stop());
});
