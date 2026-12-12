import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { test } from 'node:test';
import { REPOSITORY_ROOT, tempDir } from './harness.mjs';

const HOOK = path.join(REPOSITORY_ROOT, 'scripts/hooks/session-audit.mjs');
const MINUTE = 60000;
const DAY = 24 * 60 * MINUTE;
const START = Date.parse('2026-12-01T10:00:00Z');
const SONNET = 'claude-sonnet-5-5';

const call = (id, minute, usage, model = SONNET) => ({ type: 'assistant', timestamp: new Date(START + minute * MINUTE).toISOString(), message: { id, model, usage } });
const write5m = (tokens, extra = {}) => ({ input_tokens: 10, cache_creation_input_tokens: tokens, cache_creation: { ephemeral_5m_input_tokens: tokens, ephemeral_1h_input_tokens: 0 }, output_tokens: 100, ...extra });

function makeSetup(extraEnv = {}) {
  const root = tempDir('audit-');
  const config = path.join(root, 'config');
  const project = path.join(root, 'project');
  fs.mkdirSync(project, { recursive: true });
  const ledger = path.join(root, 'bossy', 'ledger.csv');
  const finding = path.join(root, 'bossy', 'audit-finding.json');
  const env = { ...process.env, CLAUDE_CONFIG_DIR: config, BOSSY_LEDGER_PATH: ledger, BOSSY_FINDING_PATH: finding, CLAUDE_CODE_EFFORT_LEVEL: '', BOSSY_AUDIT: '', ...extraEnv };
  return { root, config, project, ledger, finding, env };
}

function writeTranscript(setup, relative, entries) {
  const file = path.join(setup.config, 'projects', relative);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, entries.map((entry) => (typeof entry === 'string' ? entry : JSON.stringify(entry))).join('\n') + '\n');
  return file;
}

function work(setup, nodeOptions = []) {
  const result = spawnSync(process.execPath, [...nodeOptions, HOOK, '--worker', setup.project], { env: setup.env, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  return result;
}

function ledgerRows(file) {
  const [header, ...lines] = fs.readFileSync(file, 'utf8').trimEnd().split('\n');
  const columns = header.split(',');
  return lines.map((line) => Object.fromEntries(line.split(',').map((value, index) => [columns[index], value])));
}

const rowOf = (setup, session) => ledgerRows(setup.ledger).find((row) => row.session === session);
const readFinding = (setup) => JSON.parse(fs.readFileSync(setup.finding, 'utf8'));
const near = (actual, expected) => assert.ok(Math.abs(Number(actual) - expected) < 1e-9, actual + ' != ' + expected);

function ttlSession(setup, name = 'ttl') {
  return writeTranscript(setup, 'proj/' + name + '.jsonl', [
    call('a', 0, write5m(40000)),
    call('b', 10, write5m(40000)),
    call('c', 20, write5m(40000)),
    call('d', 21, write5m(100, { cache_read_input_tokens: 40000 }))
  ]);
}

test('the worker writes one ledger row per recent transcript with the measured token split and cost', () => {
  const setup = makeSetup();
  writeTranscript(setup, 'proj/main1.jsonl', [
    call('m1', 0, { input_tokens: 1000, cache_creation_input_tokens: 20000, output_tokens: 500 }),
    call('m1', 0, { input_tokens: 1000, cache_creation_input_tokens: 20000, output_tokens: 500 }),
    '{"type":"user","message":{"content":"hi"}}',
    call('m2', 2, { input_tokens: 10, cache_creation_input_tokens: 1000, cache_read_input_tokens: 20000, output_tokens: 300 })
  ]);
  writeTranscript(setup, 'proj/main1/subagents/agent-a1.jsonl', [call('s1', 1, { input_tokens: 100, output_tokens: 2500 }, 'claude-haiku-5-5')]);
  const old = writeTranscript(setup, 'proj/old.jsonl', [call('o1', 0, { input_tokens: 5, output_tokens: 5 })]);
  fs.utimesSync(old, new Date(Date.now() - 40 * DAY), new Date(Date.now() - 40 * DAY));
  fs.writeFileSync(path.join(setup.config, 'projects/proj/notes.txt'), 'x');
  work(setup);
  const rows = ledgerRows(setup.ledger);
  assert.deepEqual(rows.map((row) => row.session).sort(), ['agent-a1', 'main1']);
  const main = rowOf(setup, 'main1');
  assert.deepEqual([main.kind, main.model, main.turns, main.input, main.cache_write, main.cache_read, main.output, main.last_output], ['main', 'sonnet', '2', '1010', '21000', '20000', '800', '300']);
  near(main.cost, (1000 * 2 + 20000 * 2.5 + 500 * 10 + 10 * 2 + 1000 * 2.5 + 20000 * 0.1 + 300 * 10) / 1e6);
  const agent = rowOf(setup, 'agent-a1');
  assert.deepEqual([agent.kind, agent.model, agent.last_output], ['subagent', 'haiku', '2500']);
});

test('a 5-60 minute idle gap followed by a large cache rewrite counts as a TTL break and a net 1h gain makes the top finding', () => {
  const setup = makeSetup();
  ttlSession(setup);
  work(setup);
  const row = rowOf(setup, 'ttl');
  assert.equal(row.ttl_breaks, '2');
  assert.equal(row.ttl_rewrite_tokens, '80000');
  near(row.ttl_net_usd, (80000 * (2.5 - 0.1) - 40100 * (4 - 2.5)) / 1e6);
  const finding = readFinding(setup);
  assert.equal(finding.kind, 'cache-ttl');
  assert.equal(finding.isShown, false);
  assert.match(finding.message, /promptCacheTtl/);
  assert.match(finding.message, /subagentPromptCacheTtl/);
  assert.match(finding.message, /\(2 idle cache rewrites\)/);
  assert.doesNotMatch(finding.message, /\$|less|saved/);
});

test('gaps over an hour, small rewrites and sessions already on 1h writes count no break', () => {
  const setup = makeSetup();
  writeTranscript(setup, 'proj/long-gap.jsonl', [call('a', 0, write5m(40000)), call('b', 61, write5m(40000))]);
  writeTranscript(setup, 'proj/small.jsonl', [call('a', 0, write5m(5000)), call('b', 10, write5m(5000))]);
  const oneHour = { input_tokens: 10, cache_creation_input_tokens: 40000, cache_creation: { ephemeral_5m_input_tokens: 0, ephemeral_1h_input_tokens: 40000 }, output_tokens: 10 };
  writeTranscript(setup, 'proj/one-hour.jsonl', [call('a', 0, oneHour), call('b', 10, oneHour)]);
  work(setup);
  assert.deepEqual(ledgerRows(setup.ledger).map((row) => row.ttl_breaks), ['0', '0', '0']);
  assert.equal(fs.existsSync(setup.finding), false);
});

test('waste under $0.10 per session stores no finding', () => {
  const setup = makeSetup();
  writeTranscript(setup, 'proj/small-break.jsonl', [call('a', 0, write5m(12000)), call('b', 10, write5m(12000))]);
  work(setup);
  assert.equal(rowOf(setup, 'small-break').ttl_breaks, '1');
  assert.equal(fs.existsSync(setup.finding), false);
});

test('CLAUDE_CODE_EFFORT_LEVEL makes a finding, ranked below a cache-TTL finding', () => {
  const setup = makeSetup({ CLAUDE_CODE_EFFORT_LEVEL: 'high' });
  work(setup);
  const finding = readFinding(setup);
  assert.equal(finding.kind, 'effort-env');
  assert.match(finding.message, /CLAUDE_CODE_EFFORT_LEVEL=high/);
  const both = makeSetup({ CLAUDE_CODE_EFFORT_LEVEL: 'high' });
  ttlSession(both);
  work(both);
  assert.equal(readFinding(both).kind, 'cache-ttl');
});

test('a fresh finding of the same kind is kept, so a shown notice does not come back', () => {
  const setup = makeSetup({ CLAUDE_CODE_EFFORT_LEVEL: 'high' });
  fs.mkdirSync(path.dirname(setup.finding), { recursive: true });
  const kept = { kind: 'effort-env', message: 'old', created: Date.now() - DAY, isShown: true };
  fs.writeFileSync(setup.finding, JSON.stringify(kept));
  work(setup);
  assert.deepEqual(readFinding(setup), kept);
});

test('a CLAUDE.md over 200 lines in the project or the user config makes a finding; 200 lines does not', () => {
  const lines = (count) => Array.from({ length: count }, (_, i) => 'line ' + i).join('\n') + '\n';
  const fits = makeSetup();
  fs.writeFileSync(path.join(fits.project, 'CLAUDE.md'), lines(200));
  work(fits);
  assert.equal(fs.existsSync(fits.finding), false);
  const project = makeSetup();
  fs.writeFileSync(path.join(project.project, 'CLAUDE.md'), lines(201));
  work(project);
  assert.equal(readFinding(project).kind, 'claude-md');
  assert.match(readFinding(project).message, /201 lines/);
  const user = makeSetup();
  fs.mkdirSync(user.config, { recursive: true });
  fs.writeFileSync(path.join(user.config, 'CLAUDE.md'), lines(250));
  work(user);
  assert.match(readFinding(user).message, /250 lines/);
});

test('subagent final replies over 2,000 tokens make a finding once 10,000 tokens over budget land per session', () => {
  const setup = makeSetup();
  writeTranscript(setup, 'proj/s1.jsonl', [call('m1', 0, { input_tokens: 10, output_tokens: 10 })]);
  writeTranscript(setup, 'proj/s1/subagents/agent-big.jsonl', [call('x1', 0, { input_tokens: 10, output_tokens: 9000 }), call('x2', 1, { input_tokens: 10, output_tokens: 12000 })]);
  writeTranscript(setup, 'proj/s1/subagents/agent-fits.jsonl', [call('y1', 0, { input_tokens: 10, output_tokens: 2000 })]);
  work(setup);
  const finding = readFinding(setup);
  assert.equal(finding.kind, 'subagent-replies');
  assert.match(finding.message, /12,000/);
  const under = makeSetup();
  writeTranscript(under, 'proj/s2.jsonl', [call('m1', 0, { input_tokens: 10, output_tokens: 10 })]);
  writeTranscript(under, 'proj/s2/subagents/agent-mid.jsonl', [call('x1', 0, { input_tokens: 10, output_tokens: 11999 })]);
  writeTranscript(under, 'proj/s2/subagents/agent-thinks.jsonl', [call('t1', 0, { input_tokens: 10, output_tokens: 15000, output_tokens_details: { thinking_tokens: 14000 } })]);
  work(under);
  assert.equal(rowOf(under, 'agent-thinks').last_output, '1000');
  assert.equal(fs.existsSync(under.finding), false);
});

test('a transcript that left the 30-day window leaves the ledger', () => {
  const setup = makeSetup();
  const file = writeTranscript(setup, 'proj/aging.jsonl', [call('a', 0, { input_tokens: 1, output_tokens: 1 })]);
  work(setup);
  assert.equal(ledgerRows(setup.ledger).length, 1);
  fs.utimesSync(file, new Date(Date.now() - 31 * DAY), new Date(Date.now() - 31 * DAY));
  work(setup);
  assert.equal(ledgerRows(setup.ledger).length, 0);
});

test('an unchanged transcript (same size and mtime) is not read again', () => {
  const setup = makeSetup();
  const file = writeTranscript(setup, 'proj/same.jsonl', [call('a', 0, { input_tokens: 1000, output_tokens: 1000 })]);
  const mtime = Math.floor(Date.now() / 1000) - 60;
  fs.utimesSync(file, mtime, mtime);
  work(setup);
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('"input_tokens":1000', '"input_tokens":9999'));
  fs.utimesSync(file, mtime, mtime);
  work(setup);
  assert.equal(rowOf(setup, 'same').input, '1000');
  fs.utimesSync(file, new Date(), new Date());
  work(setup);
  assert.equal(rowOf(setup, 'same').input, '9999');
});

test('a transcript over 200 MB with a 40 MB line is streamed under a 32 MB heap cap', () => {
  const setup = makeSetup();
  const file = writeTranscript(setup, 'proj/huge.jsonl', [call('a', 0, write5m(40000))]);
  const filler = Buffer.from(JSON.stringify({ type: 'user', message: { content: 'x'.repeat(100000) } }) + '\n');
  const chunk = Buffer.concat(Array.from({ length: 10 }, () => filler));
  const fd = fs.openSync(file, 'a');
  for (let written = 0; written < 210 * 1024 * 1024; written += chunk.length) fs.writeSync(fd, chunk);
  fs.writeSync(fd, JSON.stringify({ type: 'user', message: { content: '"usage"' + 'z'.repeat(40 * 1024 * 1024) } }) + '\n');
  fs.writeSync(fd, JSON.stringify(call('b', 10, write5m(40000))) + '\n');
  fs.closeSync(fd);
  work(setup, ['--max-old-space-size=32']);
  const row = rowOf(setup, 'huge');
  assert.equal(row.turns, '2');
  assert.equal(row.ttl_breaks, '1');
  fs.rmSync(file);
});

test('two workers at once leave one header, one row per transcript and no temp files', async () => {
  const setup = makeSetup();
  for (let i = 0; i < 20; i += 1) writeTranscript(setup, 'proj/c' + i + '.jsonl', [call('a', 0, { input_tokens: i + 1, output_tokens: 1 })]);
  const runs = [1, 2].map(() => new Promise((resolve) => spawn(process.execPath, [HOOK, '--worker', setup.project], { env: setup.env, stdio: 'ignore' }).on('exit', resolve)));
  assert.deepEqual(await Promise.all(runs), [0, 0]);
  const text = fs.readFileSync(setup.ledger, 'utf8');
  assert.equal(text.match(/^key,/gm).length, 1);
  assert.deepEqual(ledgerRows(setup.ledger).map((row) => row.session).sort(), Array.from({ length: 20 }, (_, i) => 'c' + i).sort());
  assert.deepEqual(fs.readdirSync(path.dirname(setup.ledger)).sort(), ['ledger.csv']);
});

test('corrupt ledger, finding and transcript lines are skipped and the worker exits 0', () => {
  const setup = makeSetup();
  fs.mkdirSync(path.dirname(setup.ledger), { recursive: true });
  fs.writeFileSync(setup.ledger, 'garbage\n1,2\n');
  fs.writeFileSync(setup.finding, '{not json');
  writeTranscript(setup, 'proj/broken.jsonl', ['{"message":', 'null', '[]', JSON.stringify(call('a', 0, { input_tokens: 7, output_tokens: 1 }))]);
  work(setup);
  assert.deepEqual(ledgerRows(setup.ledger).map((row) => [row.session, row.input]), [['broken', '7']]);
});

function endSession(setup, env = {}) {
  const input = JSON.stringify({ session_id: 's1', cwd: setup.project, hook_event_name: 'SessionEnd', reason: 'other' });
  const result = spawnSync(process.execPath, [HOOK], { input, encoding: 'utf8', env: { ...setup.env, ...env } });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, '');
  assert.equal(result.stderr, '');
  return result;
}

async function waitFor(isDone) {
  for (let waited = 0; waited < 30000 && !isDone(); waited += 100) await new Promise((resolve) => setTimeout(resolve, 100));
  assert.ok(isDone(), 'timed out');
}

test('SessionEnd returns before the detached worker finishes, then the worker writes the ledger', async () => {
  const setup = makeSetup();
  const file = writeTranscript(setup, 'proj/slow.jsonl', [call('a', 0, { input_tokens: 1, output_tokens: 1 })]);
  fs.appendFileSync(file, (JSON.stringify({ type: 'user', message: { content: 'y'.repeat(100000) } }) + '\n').repeat(400));
  endSession(setup);
  assert.equal(fs.existsSync(setup.ledger), false);
  await waitFor(() => fs.existsSync(setup.ledger) && ledgerRows(setup.ledger).length === 1);
});

test('SessionEnd starts at most one audit per 6 hours, and BOSSY_AUDIT=0 starts none', async () => {
  const off = makeSetup();
  endSession(off, { BOSSY_AUDIT: '0' });
  assert.deepEqual(fs.existsSync(path.dirname(off.ledger)) ? fs.readdirSync(path.dirname(off.ledger)) : [], []);
  const setup = makeSetup();
  writeTranscript(setup, 'proj/one.jsonl', [call('a', 0, { input_tokens: 1, output_tokens: 1 })]);
  endSession(setup);
  await waitFor(() => fs.existsSync(setup.ledger));
  fs.rmSync(setup.ledger);
  endSession(setup);
  await new Promise((resolve) => setTimeout(resolve, 1500));
  assert.equal(fs.existsSync(setup.ledger), false);
  const stamp = path.join(path.dirname(setup.ledger), 'audit-stamp');
  const sevenHoursAgo = new Date(Date.now() - 7 * 60 * MINUTE);
  fs.utimesSync(stamp, sevenHoursAgo, sevenHoursAgo);
  endSession(setup);
  await waitFor(() => fs.existsSync(setup.ledger));
});

test('broken SessionEnd input exits 0 quietly', () => {
  for (const input of ['', 'x', '[]']) {
    const result = spawnSync(process.execPath, [HOOK], { input, encoding: 'utf8' });
    assert.equal(result.status, 0);
    assert.equal(result.stdout + result.stderr, '');
  }
});

test('every finding message is one line of at most 100 chars with its prefix, not counting inserted paths and numbers', () => {
  const ttl = makeSetup();
  ttlSession(ttl);
  const effort = makeSetup({ CLAUDE_CODE_EFFORT_LEVEL: 'high' });
  const claudeMd = makeSetup();
  const claudeMdFile = path.join(claudeMd.project, 'CLAUDE.md');
  fs.writeFileSync(claudeMdFile, Array.from({ length: 201 }, (_, i) => 'line ' + i).join('\n') + '\n');
  const replies = makeSetup();
  writeTranscript(replies, 'proj/s1.jsonl', [call('m1', 0, { input_tokens: 10, output_tokens: 10 })]);
  writeTranscript(replies, 'proj/s1/subagents/agent-big.jsonl', [call('x1', 0, { input_tokens: 10, output_tokens: 9000 }), call('x2', 1, { input_tokens: 10, output_tokens: 12000 })]);
  const cases = [
    [ttl, 'cache-ttl', []],
    [effort, 'effort-env', ['high']],
    [claudeMd, 'claude-md', [claudeMdFile]],
    [replies, 'subagent-replies', []]
  ];
  for (const [setup, kind, inserted] of cases) {
    work(setup);
    const { message, kind: found } = readFinding(setup);
    assert.equal(found, kind);
    assert.ok(message.startsWith('bossy audit: '), message);
    assert.doesNotMatch(message, /\n/, kind);
    const fixed = inserted.reduce((text, value) => text.replace(value, ''), message).replace(/\b\d[\d,]*\b/g, '');
    assert.ok(fixed.length <= 100, kind + ' is ' + fixed.length + ' chars: ' + message);
  }
});
