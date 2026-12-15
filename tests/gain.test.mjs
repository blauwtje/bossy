import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { test } from 'node:test';
import { keyOf } from '../scripts/lib/state-files.mjs';
import { PRICE_DATA } from '../scripts/lib/usage.mjs';
import { REPOSITORY_ROOT, tempDir } from './harness.mjs';

const GAIN = path.join(REPOSITORY_ROOT, 'scripts/gain.mjs');
const LEDGER_HEADER = 'key,session,kind,mtime_ms,size,date,model,turns,input,cache_write,cache_read,output,cost,ttl_breaks,ttl_rewrite_tokens,ttl_net_usd,last_output,parent,cost_haiku,cost_sonnet,cost_opus,cost_fable,opus_agents,cost_as_opus,prices_' + keyOf(PRICE_DATA).slice(0, 8);
const ALL_OPUS_NOTE = 'All-Opus: the same tokens repriced at Opus list price, an estimate and not a measurement. An Opus-only session would have used other tokens and no subagents, so the real difference can be smaller or reverse.';

function makeSetup(extraEnv = {}) {
  const root = tempDir('gain-');
  const config = path.join(root, 'config');
  const project = path.join(root, 'project');
  fs.mkdirSync(project, { recursive: true });
  const files = { ledger: path.join(root, 'bossy/ledger.csv'), telemetry: path.join(root, 'telemetry.jsonl'), outcomes: path.join(root, 'outcomes.jsonl') };
  const env = { ...process.env, CLAUDE_CONFIG_DIR: config, BOSSY_HOME: path.join(root, 'home'), BOSSY_LEDGER_PATH: files.ledger, BOSSY_TELEMETRY: files.telemetry, BOSSY_ROUTE_MEMORY: files.outcomes, CLAUDE_CODE_EFFORT_LEVEL: '', ...extraEnv };
  return { root, config, project, env, ...files };
}

function gain(setup, args = [], skippedLines = setup.skippedLines ?? []) {
  const result = spawnSync(process.execPath, [setup.script ?? GAIN, ...args], { cwd: setup.project, env: setup.env, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, skippedLines.map((line) => line + ' is not a log entry and is skipped\n').join(''));
  assert.doesNotMatch(result.stdout, /saved|savings/i);
  return result.stdout;
}

const squashed = (output) => output.split('\n').map((line) => line.trim().replace(/\s+/g, ' '));

function writeLines(file, lines) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, lines.join('\n') + '\n');
}

function ledgerRow(setup, name, columns, modified) {
  const transcript = path.join(setup.config, 'projects/proj', name + '.jsonl');
  writeLines(transcript, ['{}']);
  if (modified) fs.utimesSync(transcript, modified, modified);
  const { mtimeMs, size } = fs.statSync(transcript);
  return [keyOf(transcript), name, columns[0], Math.trunc(mtimeMs), size, ...columns.slice(1)].join(',');
}

function assistantLine(id, model, usage) {
  return JSON.stringify({ type: 'assistant', timestamp: '2026-12-01T10:00:00Z', message: { id, model, usage } });
}

function writtenRows(setup) {
  const [header, ...lines] = fs.readFileSync(setup.ledger, 'utf8').trim().split('\n');
  assert.equal(header, LEDGER_HEADER);
  return lines.map((line) => Object.fromEntries(line.split(',').map((value, index) => [header.split(',')[index], value])));
}

test('with nothing measured it says so and invents no number', () => {
  const output = gain(makeSetup());
  assert.match(output, /^No sessions measured yet\.$/m);
  assert.doesNotMatch(output, /\$/);
  assert.match(gain(makeSetup(), ['--details']), /^Subagent runs: none logged\.$/m);
});

test('with no ledger yet it scans the transcripts live', () => {
  const setup = makeSetup();
  const usage = { input_tokens: 1000, cache_creation_input_tokens: 2000, cache_read_input_tokens: 6000, output_tokens: 1000 };
  writeLines(path.join(setup.config, 'projects/proj/live.jsonl'), [JSON.stringify({ type: 'assistant', timestamp: '2026-12-01T10:00:00Z', message: { id: 'm1', model: 'claude-sonnet-5-5', usage } })]);
  assert.ok(squashed(gain(setup)).includes('bossy gain 30 days · 1 sessions · 0 subagents'));
  const output = gain(setup, ['--details']);
  assert.match(output, /^Tokens: cache write 2,000 \(20%\), cache read 6,000 \(60%\), input 1,000 \(10%\), output 1,000 \(10%\)$/m);
  assert.ok(fs.existsSync(setup.ledger));
});

function detailedSetup() {
  const setup = makeSetup({ CLAUDE_CODE_EFFORT_LEVEL: 'high' });
  writeLines(setup.ledger, [
    LEDGER_HEADER,
    ledgerRow(setup, 's1', ['main', '2026-12-01', 'sonnet', 10, 1000, 30000, 60000, 9000, 1.25, 0, 0, 0, 500, 's1', 0, 1.25, 0, 0, 0, 2.5]),
    ledgerRow(setup, 's2', ['main', '2026-12-09', 'opus', 5, 0, 10000, 0, 0, 0.75, 0, 0, 0, 100, 's2', 0, 0, 0.75, 0, 0, 0.75]),
    ledgerRow(setup, 'a1', ['subagent', '2026-12-05', 'haiku', 3, 0, 0, 0, 1000, 0.5, 0, 0, 0, 3000, 's1', 0.5, 0, 0, 0, 0, 1]),
    'broken,row'
  ]);
  writeLines(setup.telemetry, [
    JSON.stringify({ agent: 'bossy:builder', max_reply_tokens: 3000 }),
    JSON.stringify({ agent: 'bossy:checker', max_reply_tokens: 800 }),
    'not json'
  ]);
  writeLines(setup.outcomes, [JSON.stringify({ outcome: 'pass' }), JSON.stringify({ outcome: 'pass' }), JSON.stringify({ outcome: 'model-fail' }), '{']);
  setup.skippedLines = [setup.outcomes + ' line 4'];
  return setup;
}

test('the card gives spend, the all-Opus comparison, model shares, task outcomes, recent sessions and setup fixes', () => {
  const lines = squashed(gain(detailedSetup()));
  assert.ok(lines.includes('bossy gain 30 days · 2 sessions · 1 subagents'), lines.join('\n'));
  assert.ok(lines.includes('Spend ≥$2.50'), lines.join('\n'));
  assert.ok(lines.includes('vs all-Opus ' + '█'.repeat(12) + '·'.repeat(8) + ' 59% ▼ $2 (estimate)'), lines.join('\n'));
  assert.ok(lines.includes('Models Sonnet ' + '█'.repeat(10) + '·'.repeat(10) + ' 50%'), lines.join('\n'));
  assert.ok(lines.includes('Opus ' + '█'.repeat(6) + '·'.repeat(14) + ' 30%'), lines.join('\n'));
  assert.ok(lines.includes('Haiku ' + '█'.repeat(4) + '·'.repeat(16) + ' 20%'), lines.join('\n'));
  assert.ok(lines.includes('Tasks ' + '█'.repeat(13) + '·'.repeat(7) + ' 67% pass (2 of 3)'), lines.join('\n'));
  assert.ok(lines.includes('fails: 1 model'), lines.join('\n'));
  assert.ok(lines.some((line) => /^(Last 3 )?12-0[15] \$1\.75 Sonnet 71% · Haiku 29% ▼ \$1\.75$/.test(line)), lines.join('\n'));
  assert.ok(lines.some((line) => /^(Last 3 )?12-09 \$0\.75 Opus 100%$/.test(line)), lines.join('\n'));
  assert.ok(lines.some((line) => /^Setup 1\. .*CLAUDE_CODE_EFFORT_LEVEL=high/.test(line)), lines.join('\n'));
});

test('the default view points to --details and leaves out the detail lines', () => {
  const setup = detailedSetup();
  const skills = ['one', 'two'].map((folder) => path.join(setup.root, 'home/.claude/skills', folder, 'SKILL.md'));
  for (const skillFile of skills) writeLines(skillFile, ['---', 'name: demo', 'description: Shows a demo.', '---', 'Body.']);
  const output = gain(setup);
  assert.match(output, /^\s+More: \/bossy:gain --details$/m);
  assert.ok(squashed(output).includes('Context ~10 tokens always loaded · 1 skills double'), output);
  assert.doesNotMatch(output, /dup:|Tokens:|Subagent runs|Context weight|All-Opus|Bench:/);
  assert.ok(output.split('\n').length < 25, output);
});

test('--details adds the token split, subagent runs, the all-Opus note, the bench link and the context weight block', () => {
  const setup = detailedSetup();
  const output = gain(setup, ['--details'], [...setup.skippedLines, setup.telemetry + ' line 3']);
  const lines = output.split('\n');
  assert.match(output, /^Tokens: cache write 40,000 \(36%\), cache read 60,000 \(54%\), input 1,000 \(1%\), output 10,000 \(9%\)$/m);
  assert.match(output, /^Subagent runs: 2 logged, largest single reply 3,000 tokens$/m);
  assert.ok(lines.includes(ALL_OPUS_NOTE), output);
  assert.ok(lines.includes('Bench: https://github.com/blauwtje/bossy/blob/main/evals-cost/RESULTS.md'), output);
  assert.match(output, /^Context weight \(est\. tokens, chars \/ 4\):$/m);
  assert.doesNotMatch(output, /More: \/bossy:gain --details/);
});

test('up to 3 fixes are listed', () => {
  const setup = makeSetup({ CLAUDE_CODE_EFFORT_LEVEL: 'high' });
  fs.writeFileSync(path.join(setup.project, 'CLAUDE.md'), 'x\n'.repeat(300));
  writeLines(setup.ledger, [
    LEDGER_HEADER,
    ledgerRow(setup, 's1', ['main', '2026-12-01', 'sonnet', 10, 0, 0, 0, 0, 1, 4, 80000, 0.5, 10, 's1', 0, 1, 0, 0, 0, 2]),
    ledgerRow(setup, 'a1', ['subagent', '2026-12-01', 'sonnet', 10, 0, 0, 0, 0, 1, 0, 0, 0, 20000, 's1', 0, 1, 0, 0, 0, 2])
  ]);
  const output = gain(setup);
  assert.match(output, /^\s+Setup\s+1\. .*promptCacheTtl/m);
  assert.match(output, /^\s+2\. .*CLAUDE_CODE_EFFORT_LEVEL/m);
  assert.match(output, /^\s+3\. .*300 lines/m);
  assert.doesNotMatch(output, /^\s+4\. /m);
});

test('with --details it prints a context weight block for the project files and the skill catalogue', () => {
  const setup = makeSetup();
  fs.writeFileSync(path.join(setup.project, 'CLAUDE.md'), 'x'.repeat(400));
  const skillFile = path.join(setup.root, 'home/.claude/skills/demo/SKILL.md');
  writeLines(skillFile, ['---', 'name: demo', 'description: Shows a demo.', '---', 'Body.']);
  const output = gain(setup, ['--details']);
  assert.match(output, /^Context weight \(est\. tokens, chars \/ 4\):$/m);
  assert.match(output, /^1\. CLAUDE\.md: 100 est\. tokens$/m);
  assert.match(output, /^Total: 105 est\. tokens \(1 files, 1 skills\)$/m);
  assert.match(output, /^MCP tool schemas cannot be measured offline\./m);
});

test('refreshes a stale ledger', () => {
  const setup = makeSetup();
  writeLines(setup.ledger, [LEDGER_HEADER]);
  const usage = { input_tokens: 1000, output_tokens: 1000 };
  writeLines(path.join(setup.config, 'projects/proj/newer.jsonl'), [JSON.stringify({ type: 'assistant', timestamp: '2026-12-01T10:00:00Z', message: { id: 'm1', model: 'claude-sonnet-5-5', usage } })]);
  assert.ok(squashed(gain(setup)).includes('bossy gain 30 days · 1 sessions · 0 subagents'));
});

test('the ledger prices each message with its own family and links a subagent to its main session', () => {
  const setup = makeSetup();
  const usage = { input_tokens: 1000, output_tokens: 1000 };
  const searched = { ...usage, server_tool_use: { web_search_requests: 1 } };
  writeLines(path.join(setup.config, 'projects/proj/s9.jsonl'), [assistantLine('m1', 'claude-sonnet-5-5', searched), assistantLine('m2', 'claude-opus-5-5', usage)]);
  writeLines(path.join(setup.config, 'projects/proj/s9/subagents/a.jsonl'), [assistantLine('m3', 'claude-opus-5-5', usage)]);
  gain(setup);
  const rows = new Map(writtenRows(setup).map((row) => [row.session, row]));
  const pick = ({ parent, cost, cost_haiku, cost_sonnet, cost_opus, cost_fable, opus_agents, cost_as_opus }) => ({ parent, cost, cost_haiku, cost_sonnet, cost_opus, cost_fable, opus_agents, cost_as_opus });
  assert.deepEqual(pick(rows.get('s9')), { parent: 's9', cost: '0.046', cost_haiku: '0', cost_sonnet: '0.022', cost_opus: '0.024', cost_fable: '0', opus_agents: '0', cost_as_opus: '0.058' });
  assert.deepEqual(pick(rows.get('a')), { parent: 's9', cost: '0.024', cost_haiku: '0', cost_sonnet: '0', cost_opus: '0.024', cost_fable: '0', opus_agents: '1', cost_as_opus: '0.024' });
});

test('a ledger with the old header is rewritten with the new one', () => {
  const setup = makeSetup();
  const oldHeader = LEDGER_HEADER.split(',parent,')[0];
  writeLines(setup.ledger, [oldHeader, ledgerRow(setup, 's1', ['main', '2026-12-01', 'sonnet', 10, 0, 0, 0, 0, 1.25, 0, 0, 0, 500])]);
  gain(setup);
  assert.deepEqual(writtenRows(setup).map(({ session, parent, cost }) => ({ session, parent, cost })), [{ session: 's1', parent: 's1', cost: '0' }]);
});

test('a changed price reprices a transcript that did not change', () => {
  const setup = makeSetup();
  const copy = path.join(setup.root, 'plugin');
  fs.cpSync(path.join(REPOSITORY_ROOT, 'scripts'), path.join(copy, 'scripts'), { recursive: true });
  fs.copyFileSync(path.join(REPOSITORY_ROOT, 'package.json'), path.join(copy, 'package.json'));
  setup.script = path.join(copy, 'scripts/gain.mjs');
  writeLines(path.join(setup.config, 'projects/proj/s1.jsonl'), [assistantLine('m1', 'claude-sonnet-5-5', { output_tokens: 1000000 })]);
  assert.ok(squashed(gain(setup)).includes('Spend ≥$10.00'));
  const usage = path.join(copy, 'scripts/lib/usage.mjs');
  const prices = fs.readFileSync(usage, 'utf8');
  const dearer = prices.replace(/(sonnet: \{.* output: )10 /, '$130 ');
  assert.notEqual(dearer, prices);
  fs.writeFileSync(usage, dearer);
  assert.ok(squashed(gain(setup)).includes('Spend ≥$30.00'));
});

test('a transcript that cannot be read is named with the reason and the others still count', () => {
  const setup = makeSetup();
  const transcript = (name) => path.join(setup.config, 'projects/proj', name + '.jsonl');
  for (const name of ['s1', 's2']) writeLines(transcript(name), [assistantLine(name, 'claude-sonnet-5-5', { output_tokens: 1000000 })]);
  fs.chmodSync(transcript('s2'), 0);
  const result = spawnSync(process.execPath, [GAIN], { cwd: setup.project, env: setup.env, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.ok(squashed(result.stdout).includes('Spend ≥$10.00'));
  assert.match(result.stderr, /s2\.jsonl cannot be read.*EACCES/);
});

test('it totals the spend and lists the last 3 sessions with their subagents, newest first', () => {
  const setup = makeSetup();
  const row = (name, kind, daysOld, parent, [haiku, sonnet, opus], opusAgents, asOpus) => {
    const mtime = new Date(Date.now() - daysOld * 24 * 60 * 60 * 1000);
    const date = mtime.toISOString().slice(0, 10);
    const columns = [kind, date, 'sonnet', 1, 0, 0, 0, 0, haiku + sonnet + opus, 0, 0, 0, 0, parent, haiku, sonnet, opus, 0, opusAgents, asOpus];
    return { date, line: ledgerRow(setup, name, columns, mtime) };
  };
  const older = row('cccccccc-only-sub', 'subagent', 4, 'cccccccc-3333', [0.1, 0, 0], 0, 0.2);
  const firstMain = row('aaaaaaaa-1111', 'main', 3, 'aaaaaaaa-1111', [0, 0.6, 0], 0, 1.2);
  const middle = row('bbbbbbbb-2222', 'main', 2, 'bbbbbbbb-2222', [0, 0.3, 0], 0, 0.6);
  const newestSub = row('a1', 'subagent', 1, 'aaaaaaaa-1111', [0, 0, 0.2], 1, 0.2);
  writeLines(setup.ledger, [LEDGER_HEADER, older.line, firstMain.line, middle.line, newestSub.line]);
  const lines = squashed(gain(setup));
  assert.ok(lines.includes('Spend ≥$1.20'), lines.join('\n'));
  assert.ok(lines.includes('vs all-Opus ' + '█'.repeat(11) + '·'.repeat(9) + ' 55% ▼ $1 (estimate)'), lines.join('\n'));
  assert.ok(lines.includes('Models Sonnet ' + '█'.repeat(15) + '·'.repeat(5) + ' 75%'), lines.join('\n'));
  assert.ok(lines.includes('Opus ' + '█'.repeat(3) + '·'.repeat(17) + ' 17%'), lines.join('\n'));
  assert.ok(lines.includes('Haiku ' + '█'.repeat(2) + '·'.repeat(18) + ' 8%'), lines.join('\n'));
  const start = lines.indexOf('Last 3 ' + newestSub.date.slice(5) + ' $0.80 Sonnet 75% · Opus 25% ▼ $0.60');
  assert.notEqual(start, -1, lines.join('\n'));
  assert.deepEqual(lines.slice(start + 1, start + 3), [
    middle.date.slice(5) + ' $0.30 Sonnet 100% ▼ $0.30',
    older.date.slice(5) + ' $0.10 Haiku 100% ▼ $0.10'
  ]);
});

test('a message copied within a session or from a forked session is priced once', () => {
  const setup = makeSetup();
  const usage = { input_tokens: 1000, output_tokens: 1000 };
  const forked = JSON.stringify({ ...JSON.parse(assistantLine('p1', 'claude-opus-5-5', usage)), forkedFrom: { sessionId: 'old' } });
  writeLines(path.join(setup.config, 'projects/proj/s9.jsonl'), [forked, assistantLine('m1', 'claude-sonnet-5-5', usage)]);
  writeLines(path.join(setup.config, 'projects/proj/s9/subagents/a.jsonl'), [assistantLine('m3', 'claude-opus-5-5', usage)]);
  writeLines(path.join(setup.config, 'projects/proj/s9/subagents/b.jsonl'), [assistantLine('m3', 'claude-opus-5-5', usage), assistantLine('m1', 'claude-sonnet-5-5', usage)]);
  gain(setup);
  const costs = () => Object.fromEntries(writtenRows(setup).map((row) => [row.session, [row.cost_sonnet, row.cost_opus, row.turns]]));
  assert.deepEqual(costs(), { s9: ['0.012', '0', '2'], a: ['0', '0.024', '1'], b: ['0', '0', '2'] });
  fs.appendFileSync(path.join(setup.config, 'projects/proj/s9/subagents/b.jsonl'), assistantLine('m4', 'claude-sonnet-5-5', usage) + '\n');
  gain(setup);
  assert.deepEqual(costs(), { s9: ['0.012', '0', '2'], a: ['0', '0.024', '1'], b: ['0.012', '0', '3'] });
});

test('a ledger with no priced calls prints no NaN and no all-Opus row', () => {
  const setup = makeSetup();
  writeLines(setup.ledger, [LEDGER_HEADER, ledgerRow(setup, 'eeeeeeee-1', ['main', '2026-12-01', 'sonnet', 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 'eeeeeeee-1', 0, 0, 0, 0, 0, 0])]);
  const output = gain(setup);
  assert.doesNotMatch(output, /NaN/);
  assert.doesNotMatch(output, /vs all-Opus/);
});

test('a Fable-heavy session shows a loss against all-Opus', () => {
  const setup = makeSetup();
  writeLines(setup.ledger, [LEDGER_HEADER, ledgerRow(setup, 'ffffffff-1', ['main', '2026-12-01', 'fable', 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 'ffffffff-1', 0, 0, 0, 1, 0, 0.5])]);
  const lines = squashed(gain(setup));
  assert.ok(lines.includes('vs all-Opus ' + '█'.repeat(20) + ' 200% ▲ $1 (estimate)'), lines.join('\n'));
  assert.ok(lines.some((line) => /^(Last 3 )?\d\d-\d\d \$1\.00 Fable 100% ▲ \$0\.50$/.test(line)), lines.join('\n'));
});

test('a ledger row written before the all-Opus column is rescanned, not counted as zero', () => {
  const setup = makeSetup();
  const transcript = path.join(setup.config, 'projects/proj/s1.jsonl');
  writeLines(transcript, [assistantLine('m1', 'claude-sonnet-5-5', { input_tokens: 1000, output_tokens: 1000 })]);
  const { mtimeMs, size } = fs.statSync(transcript);
  const previousHeader = LEDGER_HEADER.replace(',cost_as_opus', '');
  writeLines(setup.ledger, [previousHeader, [keyOf(transcript), 's1', 'main', Math.trunc(mtimeMs), size, '2026-12-01', 'sonnet', 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 's1', 0, 0, 0, 0, 0].join(',')]);
  const lines = squashed(gain(setup));
  assert.ok(lines.some((line) => /^Last 3 \d\d-\d\d \$0\.01 Sonnet 100% ▼ \$0\.01$/.test(line)), lines.join('\n'));
});

test('an all-Opus difference that rounds to zero shows no arrow, on the card and in a session row', () => {
  const setup = makeSetup();
  writeLines(setup.ledger, [LEDGER_HEADER, ledgerRow(setup, 'iiiiiiii-1', ['main', '2026-12-03', 'sonnet', 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 'iiiiiiii-1', 0, 1, 0, 0, 0, 1.007])]);
  const lines = squashed(gain(setup));
  assert.ok(lines.includes('vs all-Opus ' + '█'.repeat(20) + ' 99% (estimate)'), lines.join('\n'));
  assert.ok(lines.some((line) => /^(Last 3 )?12-03 \$1\.00 Sonnet 100%$/.test(line)), lines.join('\n'));
});

test('a vs all-Opus difference under $0.50 shows no "$0" arrow in either direction', () => {
  for (const [model, costs, asOpus] of [['sonnet', [0, 1, 0, 0], 1.3], ['fable', [0, 0, 0, 1], 0.8]]) {
    const setup = makeSetup();
    writeLines(setup.ledger, [LEDGER_HEADER, ledgerRow(setup, 'jjjjjjjj-1', ['main', '2026-12-01', model, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 'jjjjjjjj-1', ...costs, 0, asOpus])]);
    const output = gain(setup);
    assert.doesNotMatch(output, /[▼▲] \$0(?!\.)/, output);
  }
});

test('user-floor corrections are not counted as tasks', () => {
  const setup = detailedSetup();
  fs.appendFileSync(setup.outcomes, JSON.stringify({ outcome: 'user-floor', cause: 'user correction of a sonnet launch' }) + '\n');
  const lines = squashed(gain(setup));
  assert.ok(lines.includes('Tasks ' + '█'.repeat(13) + '·'.repeat(7) + ' 67% pass (2 of 3)'), lines.join('\n'));
  assert.ok(lines.includes('fails: 1 model'), lines.join('\n'));
});

test('an outcomes line without a known outcome is skipped, not a crash', () => {
  const setup = detailedSetup();
  fs.appendFileSync(setup.outcomes, [JSON.stringify({ date: '2026-12-01' }), JSON.stringify({ outcome: 5 }), JSON.stringify({ outcome: null })].join('\n') + '\n');
  const lines = squashed(gain(setup));
  assert.ok(lines.includes('Tasks ' + '█'.repeat(13) + '·'.repeat(7) + ' 67% pass (2 of 3)'), lines.join('\n'));
});
