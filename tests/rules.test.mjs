import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { test } from 'node:test';
import { REPOSITORY_ROOT, tempDir } from './harness.mjs';

const SCRIPT = path.join(REPOSITORY_ROOT, 'scripts/rules.mjs');
const INJECTION = /^!`(node "\$\{CLAUDE_SKILL_DIR\}\/\.\.\/\.\.\/scripts\/rules\.mjs".*)`$/m;
const SHARED = [/Never weaken, skip or delete a test/g, /a hanging check/g, /one language/g, /A denial or failed pre-check/g, /`<scratch>` is/g];

function checkout() {
  const tmp = fs.realpathSync(tempDir('rules-tmp-'));
  const repo = fs.realpathSync(tempDir('rules-repo-'));
  spawnSync('git', ['init', '-q', repo]);
  fs.mkdirSync(path.join(repo, 'sub'));
  const hash = crypto.createHash('sha1').update(repo).digest('hex').slice(0, 8);
  return { tmp, repo, scratch: path.join(tmp, 'bossy', `${path.basename(repo)}-${hash}`) };
}

function rules({ tmp, repo }, ...args) {
  const result = spawnSync(process.execPath, [SCRIPT, ...args], { cwd: path.join(repo, 'sub'), encoding: 'utf8', env: { ...process.env, TMPDIR: tmp } });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
}

const skillText = (name) => fs.readFileSync(path.join(REPOSITORY_ROOT, 'skills', name, 'SKILL.md'), 'utf8');
const escaped = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const commandPattern = (skill) => [...skill.match(/^allowed-tools: (.+)$/m)[1].matchAll(/Bash\((.+?)\)(?= Bash\(|$)/g)]
  .map((match) => new RegExp(`^${match[1].split('*').map(escaped).join('.*')}$`));
const isAllowed = (skill, command) => commandPattern(skill).some((pattern) => pattern.test(command));

test('--scratch prints only the scratch path of the checkout and creates it for the owner', () => {
  const where = checkout();
  assert.equal(rules(where, '--scratch'), `${where.scratch}\n`);
  assert.equal(fs.statSync(where.scratch).mode & 0o777, 0o700);
});

test('the rules hold each shared rule once, the run-proof command and the scratch path', () => {
  const where = checkout();
  const output = rules(where);
  for (const pattern of SHARED) assert.equal(output.match(pattern)?.length, 1, `${pattern}`);
  assert.ok(output.includes(`node "${path.join(REPOSITORY_ROOT, 'scripts/run-proof.mjs')}"`), output);
  assert.ok(output.includes(`\`<scratch>\` is \`${where.scratch}\``), output);
  assert.ok(fs.existsSync(where.scratch));
});

for (const name of ['build', 'spec']) {
  test(`the ${name} skill injects the shared rules and does not repeat them`, () => {
    const skill = skillText(name);
    const command = skill.match(INJECTION)?.[1];
    assert.ok(command, 'no injection line');
    assert.ok(isAllowed(skill, command), command);
    for (const pattern of SHARED) assert.doesNotMatch(skill, new RegExp(pattern.source));
  });
}

test('the run-proof command in the build rules matches what the build skill allows', () => {
  const skillDir = path.join(REPOSITORY_ROOT, 'skills/build');
  const command = rules(checkout(), skillDir).match(/`(node "[^`]+run-proof\.mjs")/)[1];
  const allowed = skillText('build').replaceAll('${CLAUDE_SKILL_DIR}', skillDir);
  assert.ok(isAllowed(allowed, `${command} -- true`), command);
});

test('the orchestrator takes the scratch path from the script', () => {
  const agent = fs.readFileSync(path.join(REPOSITORY_ROOT, 'agents/orchestrator.md'), 'utf8');
  assert.match(agent, /node "\$\{CLAUDE_PLUGIN_ROOT\}\/scripts\/rules\.mjs" --scratch/);
});
