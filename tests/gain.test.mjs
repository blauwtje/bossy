import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { test } from 'node:test';
import { REPOSITORY_ROOT, tempDir } from './harness.mjs';

const GAIN = path.join(REPOSITORY_ROOT, 'scripts/gain.mjs');
const LEDGER_HEADER = 'key,session,kind,mtime_ms,size,date,model,turns,input,cache_write,cache_read,output,cost,ttl_breaks,ttl_rewrite_tokens,ttl_net_usd,last_output';

function makeSetup(extraEnv = {}) {
  const root = tempDir('gain-');
  const config = path.join(root, 'config');
  const project = path.join(root, 'project');
  fs.mkdirSync(project, { recursive: true });
  const files = { ledger: path.join(root, 'bossy/ledger.csv'), telemetry: path.join(root, 'telemetry.jsonl'), outcomes: path.join(root, 'outcomes.jsonl') };
  const env = { ...process.env, CLAUDE_CONFIG_DIR: config, BOSSY_HOME: path.join(root, 'home'), BOSSY_LEDGER_PATH: files.ledger, BOSSY_FINDING_PATH: path.join(root, 'bossy/audit-finding.json'), BOSSY_TELEMETRY: files.telemetry, BOSSY_ROUTE_MEMORY: files.outcomes, CLAUDE_CODE_EFFORT_LEVEL: '', ...extraEnv };
  return { root, config, project, env, ...files };
}

function gain(setup) {
  const result = spawnSync(process.execPath, [GAIN], { cwd: setup.project, env: setup.env, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');
  assert.doesNotMatch(result.stdout, /saved|savings/i);
  return result.stdout;
}

function writeLines(file, lines) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, lines.join('\n') + '\n');
}

test('with nothing measured it says so and invents no number', () => {
  const output = gain(makeSetup());
  assert.match(output, /^No sessions measured yet\.$/m);
  assert.match(output, /^Subagent runs: none logged\.$/m);
  assert.doesNotMatch(output, /\$/);
});

test('with no ledger yet it scans the transcripts live', () => {
  const setup = makeSetup();
  const usage = { input_tokens: 1000, cache_creation_input_tokens: 2000, cache_read_input_tokens: 6000, output_tokens: 1000 };
  writeLines(path.join(setup.config, 'projects/proj/live.jsonl'), [JSON.stringify({ type: 'assistant', timestamp: '2026-12-01T10:00:00Z', message: { id: 'm1', model: 'claude-sonnet-5-5', usage } })]);
  const output = gain(setup);
  assert.match(output, /^Sessions: 1 main, 0 subagent transcripts/m);
  assert.match(output, /^Tokens: cache write 2,000 \(20%\), cache read 6,000 \(60%\), input 1,000 \(10%\), output 1,000 \(10%\)$/m);
  assert.ok(fs.existsSync(setup.ledger));
});

test('a ledger, telemetry and route outcomes give spend, token split, subagent and routing lines and setup fixes', () => {
  const setup = makeSetup({ CLAUDE_CODE_EFFORT_LEVEL: 'high' });
  writeLines(setup.ledger, [
    LEDGER_HEADER,
    'k1,s1,main,1,1,2026-12-01,sonnet,10,1000,30000,60000,9000,1.25,0,0,0,500',
    'k2,s2,main,1,1,2026-12-09,opus,5,0,10000,0,0,0.75,0,0,0,100',
    'k3,a1,subagent,1,1,2026-12-05,haiku,3,0,0,0,1000,0.5,0,0,0,3000',
    'broken,row'
  ]);
  writeLines(setup.telemetry, [
    JSON.stringify({ agent: 'bossy:builder', max_reply_tokens: 3000 }),
    JSON.stringify({ agent: 'bossy:checker', max_reply_tokens: 800 }),
    'not json'
  ]);
  writeLines(setup.outcomes, [JSON.stringify({ outcome: 'pass' }), JSON.stringify({ outcome: 'pass' }), JSON.stringify({ outcome: 'model-fail' }), '{']);
  const output = gain(setup);
  assert.match(output, /^Sessions: 2 main, 1 subagent transcripts, 2026-12-01 to 2026-12-09$/m);
  assert.match(output, /^Spend at API list prices: \$2\.50$/m);
  assert.match(output, /^Tokens: cache write 40,000 \(36%\), cache read 60,000 \(54%\), input 1,000 \(1%\), output 10,000 \(9%\)$/m);
  assert.match(output, /^Subagent runs: 2 logged, largest single reply 3,000 tokens$/m);
  assert.match(output, /^Routed tasks: 3 \(2 pass, 1 model-fail\)$/m);
  assert.match(output, /^1\. .*CLAUDE_CODE_EFFORT_LEVEL=high/m);
});

test('up to 3 fixes are listed', () => {
  const setup = makeSetup({ CLAUDE_CODE_EFFORT_LEVEL: 'high' });
  fs.writeFileSync(path.join(setup.project, 'CLAUDE.md'), 'x\n'.repeat(300));
  writeLines(setup.ledger, [
    LEDGER_HEADER,
    'k1,s1,main,1,1,2026-12-01,sonnet,10,0,0,0,0,1,4,80000,0.5,10',
    'k2,a1,subagent,1,1,2026-12-01,sonnet,10,0,0,0,0,1,0,0,0,20000'
  ]);
  const output = gain(setup);
  assert.match(output, /^1\. .*promptCacheTtl/m);
  assert.match(output, /^2\. .*CLAUDE_CODE_EFFORT_LEVEL/m);
  assert.match(output, /^3\. .*300 lines/m);
  assert.doesNotMatch(output, /^4\. /m);
});

test('it prints a context weight block for the project files and the skill catalogue', () => {
  const setup = makeSetup();
  fs.writeFileSync(path.join(setup.project, 'CLAUDE.md'), 'x'.repeat(400));
  const skillFile = path.join(setup.root, 'home/.claude/skills/demo/SKILL.md');
  writeLines(skillFile, ['---', 'name: demo', 'description: Shows a demo.', '---', 'Body.']);
  const output = gain(setup);
  assert.match(output, /^Context weight \(est\. tokens, chars \/ 4\):$/m);
  assert.match(output, /^1\. CLAUDE\.md: 100 est\. tokens$/m);
  assert.match(output, /^Total: 105 est\. tokens \(1 files, 1 skills\)$/m);
  assert.match(output, /^MCP tool schemas cannot be measured offline\./m);
});
