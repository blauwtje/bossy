import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { contextSummary, contextWeightLines } from '../scripts/lib/context-weight.mjs';
import { tempDir } from './harness.mjs';

const SHARED = 'Never put personal names in files, pull requests or web requests; use placeholders instead.';
const SCOPED_ONLY = 'This paragraph only lives in a rule that is scoped to paths and so is never always loaded.';

function write(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
}

const skill = (name, description) => '---\nname: ' + name + '\ndescription: ' + description + '\n---\nBody that is not counted.\n';

function makeFixture() {
  const root = tempDir('context-weight-');
  const home = path.join(root, 'home');
  const cwd = path.join(root, 'project');
  const plugin = path.join(root, 'plugin');
  write(path.join(home, '.claude/CLAUDE.md'), '# Global\n\n' + SHARED + '\n');
  write(path.join(home, '.claude/rules/always.md'), 'Rule text.\n\n' + SHARED.replace(/ /g, '  ') + '\n');
  write(path.join(home, '.claude/rules/scoped.md'), '---\npaths:\n  - "src/**"\n---\n' + SHARED + '\n\n' + SCOPED_ONLY.repeat(20) + '\n');
  write(path.join(cwd, 'CLAUDE.md'), 'Project notes.\n');
  write(path.join(home, '.claude/skills/shared/SKILL.md'), skill('shared', 'Does one thing.'));
  write(path.join(home, '.claude/skills/other/SKILL.md'), skill('other', 'Does one thing.'));
  write(path.join(plugin, 'skills/shared/SKILL.md'), skill('shared', 'Something else entirely.'));
  write(path.join(home, '.claude/plugins/installed_plugins.json'), JSON.stringify({ version: 2, plugins: { 'p@m': [{ scope: 'user', installPath: plugin }, { scope: 'user', installPath: path.join(root, 'missing') }] } }));
  return { home, cwd };
}

test('lists weight, duplicates and shadowed skills, and leaves out a rule scoped by paths', () => {
  const lines = contextWeightLines(makeFixture());
  const text = lines.join('\n');
  assert.equal(lines[0], 'Context weight (est. tokens, chars / 4):');
  assert.match(text, /^dup: Never put personal names in files, pull requests or web requ… in ~\/\.claude\/CLAUDE\.md, ~\/\.claude\/rules\/always\.md$/m);
  assert.doesNotMatch(text, /scoped\.md/);
  assert.match(text, /^dup: skill "shared" in ~\/\.claude\/skills\/shared\/SKILL\.md, .*plugin\/skills\/shared\/SKILL\.md$/m);
  assert.match(text, /^dup: skill description "Does one thing\." in .*skills\/other\/SKILL\.md, .*skills\/shared\/SKILL\.md$/m);
  assert.match(text, /^Total: \d+ est\. tokens \(\d+ files, 3 skills\)$/m);
  assert.match(text, /^MCP tool schemas cannot be measured offline\.$/m);
  assert.ok(lines.filter((line) => /^\d+\. /.test(line)).length <= 5);
});

test('an empty home and project give a zero total and no duplicates', () => {
  const root = tempDir('context-weight-empty-');
  const text = contextWeightLines({ home: path.join(root, 'home'), cwd: path.join(root, 'project') }).join('\n');
  assert.match(text, /^Total: 0 est\. tokens \(0 files, 0 skills\)$/m);
  assert.doesNotMatch(text, /^dup:/m);
});

const padded = (name) => skill(name, 'x'.repeat(8 - name.length));

test('the summary counts only skills from active plugin entries, each install once', () => {
  const root = tempDir('context-weight-summary-');
  const home = path.join(root, 'home');
  const cwd = path.join(root, 'project');
  const userPlugin = path.join(root, 'user-plugin');
  const localPlugin = path.join(root, 'local-plugin');
  const otherPlugin = path.join(root, 'other-plugin');
  write(path.join(cwd, 'CLAUDE.md'), 'x'.repeat(32360));
  write(path.join(home, '.claude/skills/alpha/SKILL.md'), padded('alpha'));
  for (const name of ['alpha', 'beta', 'solo']) write(path.join(userPlugin, 'skills', name, 'SKILL.md'), padded(name));
  write(path.join(localPlugin, 'skills/beta/SKILL.md'), padded('beta'));
  for (const name of ['solo', 'ghost']) write(path.join(otherPlugin, 'skills', name, 'SKILL.md'), padded(name));
  const plugins = {
    'a@m': [{ scope: 'user', installPath: userPlugin }, { scope: 'user', installPath: userPlugin }],
    'b@m': [{ scope: 'local', projectPath: cwd, installPath: localPlugin }],
    'c@m': [{ scope: 'local', projectPath: path.join(root, 'elsewhere'), installPath: otherPlugin }]
  };
  write(path.join(home, '.claude/plugins/installed_plugins.json'), JSON.stringify({ version: 2, plugins }));
  assert.equal(contextSummary({ home, cwd }), '~8.1K tokens always loaded · 2 skills double');
  assert.match(contextWeightLines({ home, cwd }).join('\n'), /\(1 files, 5 skills\)$/m);
});

test('the summary has no double clause when nothing doubles', () => {
  const root = tempDir('context-weight-summary-empty-');
  assert.equal(contextSummary({ home: path.join(root, 'home'), cwd: path.join(root, 'project') }), '~0 tokens always loaded');
});
