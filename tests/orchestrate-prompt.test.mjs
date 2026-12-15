import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { test } from 'node:test';
import { REPOSITORY_ROOT, tempDir } from './harness.mjs';

const SCRIPT = 'scripts/orchestrate-prompt.mjs';
const DELEGATE = 'You are the lead from here on: route work only to bossy:builder, bossy:researcher and bossy:checker, and send each Agent call with run_in_background: false.';
const ROUTE_MEMORY = /node "([^"]+\/scripts\/route-memory\.mjs)"\s+(?:pick|record|next)/g;

function prompt(root = REPOSITORY_ROOT, args = [], env = process.env) {
  const result = spawnSync(process.execPath, [path.join(root, SCRIPT), ...args], { encoding: 'utf8', env });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
}

test('the prompt holds the orchestrator body without frontmatter', () => {
  const output = prompt();
  assert.doesNotMatch(output, /^---/);
  assert.doesNotMatch(output, /^name: orchestrator$/m);
  assert.match(output, /^# Orchestrator$/m);
});

test('the default prompt is only the intro and direct work, ending with the delegate line', () => {
  const output = prompt();
  assert.match(output, /^## Work yourself$/m);
  assert.match(output, /~300 lines or 3 unknown files/);
  assert.match(output, /bossy:researcher` with `model: haiku`, `effort: low`/);
  for (const absent of ['route-memory', 'diff-scope', 'rules.mjs', '## Report', '## Route', '## Escalate', '## Memory', '## Loop']) assert.ok(!output.includes(absent), absent);
  const scripts = [...output.matchAll(/"([^"]*\/scripts\/[^"]*)"( --delegate)?/g)];
  assert.equal(scripts.length, 1, output);
  assert.equal(scripts[0][1], path.join(fs.realpathSync(REPOSITORY_ROOT), SCRIPT));
  assert.equal(scripts[0][2], ' --delegate');
  assert.equal(output.match(/scripts\//g).length, 1);
});

test('the default prompt holds the reuse ladder and the judgment rule below Opus in under 2100 characters', () => {
  const output = prompt();
  assert.match(output, /check in order whether the repo, the standard library or an existing dependency already has it/);
  assert.match(output, /Below Opus, design, review, critique, architecture, planning and other work judged on quality is band 2 or more, even when nothing changes\./);
  assert.ok(!output.includes('yourself: send it to a worker'));
  assert.match(output, /- Open the code behind a logged error before answering, even a quick question\./);
  const measured = output.replaceAll(fs.realpathSync(REPOSITORY_ROOT), '');
  assert.ok(measured.length < 2100, `${measured.length} characters; 2100 is our own budget for the always-loaded prompt, not a Claude Code limit`);
});

test('the default prompt hands direct work that failed its proof twice to an opus builder', () => {
  const output = prompt();
  assert.match(output, /Red first: write the bug test, see it fail, then fix; if it passes, count unknown solution and no automated proof\./);
  assert.match(output, /second failure/);
  assert.match(output, /fresh `bossy:builder` with `model: opus`, `effort: medium`/);
  assert.match(output, /failure lines/);
  assert.match(output, /Escalate/);
  assert.match(output, /as kind `Build a task, or write a skill, agent or doc`/);
  assert.match(output, /count toward neither `--fails` nor `--model-fails`/);
  assert.match(output, /Until handed off, direct work skips workers, checker/);
});

test('the default prompt keeps direct work output to counts, failures and what was proven', () => {
  const output = prompt();
  assert.match(output, /after your last edit, printing only count and failures/);
  assert.match(output, /3 unknown files; never dump `git ls-files`/);
  assert.match(output, /report `Proven` only if nothing failed or was skipped;\s+otherwise also show each failed or skipped line\./);
});

test('--delegate prints the delegation sections and no direct-work text', () => {
  const output = prompt(REPOSITORY_ROOT, ['--delegate']);
  for (const heading of ['## Route', '## Escalate', '## Memory', '## Loop', '## Report']) assert.match(output, new RegExp(`^${heading}$`, 'm'));
  assert.doesNotMatch(output, /^## Work yourself$/m);
  assert.doesNotMatch(output, /^# Orchestrator$/m);
});

test('the delegate prompt resolves the plugin root to an existing route-memory script', () => {
  const output = prompt(REPOSITORY_ROOT, ['--delegate']);
  assert.ok(!output.includes('${CLAUDE_PLUGIN_ROOT}'), 'CLAUDE_PLUGIN_ROOT is left in the prompt');
  const paths = [...output.matchAll(ROUTE_MEMORY)].map((match) => match[1]);
  assert.ok(paths.length >= 3, `found ${paths.length} route-memory calls`);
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
  for (const file of [SCRIPT, 'scripts/lib/root.mjs', 'scripts/lib/mode.mjs', 'scripts/lib/state-files.mjs', 'scripts/route-memory.mjs', 'agents/orchestrator.md']) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.copyFileSync(path.join(REPOSITORY_ROOT, file), path.join(root, file));
  }
  const paths = [...prompt(root, ['--delegate']).matchAll(ROUTE_MEMORY)].map((match) => match[1]);
  assert.ok(paths.length >= 2);
  for (const file of paths) assert.equal(file, path.join(fs.realpathSync(root), 'scripts/route-memory.mjs'));
});

test('a session id marks that session and no other state', () => {
  const home = tempDir('orchestrate-prompt-mark-');
  const env = { ...process.env, HOME: home, USERPROFILE: home };
  assert.equal(prompt(REPOSITORY_ROOT, ['session-1'], env), prompt(REPOSITORY_ROOT, [], env));
  assert.deepEqual(fs.readdirSync(path.join(home, '.claude/bossy')), ['sessions']);
  assert.deepEqual(fs.readdirSync(path.join(home, '.claude/bossy/sessions')), ['session-1']);
});

test('a session that cannot be marked warns on stderr and still prints the prompt', () => {
  const home = path.join(tempDir('orchestrate-prompt-file-home-'), 'home');
  fs.writeFileSync(home, 'not a directory\n');
  const env = { ...process.env, HOME: home, USERPROFILE: home };
  const result = spawnSync(process.execPath, [path.join(REPOSITORY_ROOT, SCRIPT), 'session-1'], { encoding: 'utf8', env });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, prompt());
  assert.match(result.stderr, /session-1/);
});

test('the skill passes the session id in a command its allowed-tools match', () => {
  const skill = fs.readFileSync(path.join(REPOSITORY_ROOT, 'skills/orchestrate/SKILL.md'), 'utf8');
  const command = skill.match(/^!`(.+)`$/m)[1];
  const allowed = skill.match(/^allowed-tools: Bash\((.+)\)$/m)[1];
  assert.ok(command.includes('${CLAUDE_SESSION_ID}'), command);
  const pattern = allowed.split('*').map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*');
  assert.match(command, new RegExp(`^${pattern}$`));
});
