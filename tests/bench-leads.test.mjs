import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { tempDir, writeFiles } from './harness.mjs';
import { SCRIPT, FIXTURES, project, bench, META, run, usage, report, DELEGATE, delegatePrompt, interleavedProject, calls, armOf, interleavedUsage } from './bench-harness.mjs';

test('--help names the interleaved and leads arms', () => {
  assert.match(bench(project(), ['--help']).stderr, /interleaved\|leads\]/);
});

const LEADS_PRICES = 'evals-cost/data/20261212T215222Z-claude-opus-5-5-interleaved.json';

const LEAD_COSTS = { 'bossy claude-opus-5-5 medium': 0.4, 'bossy claude-sonnet-5-5 medium': 0.25, 'claude-opus-5-5 medium': 0.5, 'claude-sonnet-5-5 medium': 0.32 };

function leadsProject() {
  const setup = interleavedProject();
  const priced = DELEGATE.flatMap((name) => [{ case: name, arm: 'bare', costUsd: 0.1 }, { case: `${name}-orchestrate`, arm: 'bossy', costUsd: 0.2 }]);
  writeFiles(setup.root, { [LEADS_PRICES]: JSON.stringify({ meta: { arm: 'interleaved', startModel: 'claude-opus-5-5' }, runs: priced }) });
  return setup;
}

function leadTraces() {
  const lines = (...events) => events.map((event) => JSON.stringify(event)).join('\n');
  const init = { type: 'system', subtype: 'init', model: 'claude-opus-5-5' };
  const says = (model, parent, content = []) => ({ type: 'assistant', message: { model, content }, parent_tool_use_id: parent });
  const result = (modelUsage) => ({ type: 'result', subtype: 'success', modelUsage });
  const root = tempDir('traces-');
  writeFiles(root, {
    'bare.jsonl': lines(init, says('claude-opus-5-5', null), result({ 'claude-opus-5-5': { outputTokens: 900 } })),
    'bossy.jsonl': lines(init, says('claude-sonnet-5-5', null, [{ type: 'tool_use', id: 'a1', name: 'Agent', input: {} }]), says('claude-opus-5-5', 'a1'), result({ 'claude-opus-5-5': { outputTokens: 700 }, 'claude-sonnet-5-5': { outputTokens: 90 } }))
  });
  return root;
}

const leadsEnv = (extra = {}) => ({ FAKE_INTERLEAVED: '1', FAKE_FIXTURES: leadTraces(), FAKE_COSTS: JSON.stringify(LEAD_COSTS), ...extra });

const flagOf = (call, flag) => call.args[call.args.indexOf(flag) + 1];

test('--arm leads --dry-run lists the delegate cases in four arms, the caps and an estimate with its assumptions, and runs nothing', () => {
  const setup = leadsProject();
  const plan = bench(setup, ['run', '--arm', 'leads', '--dry-run']);
  assert.equal(plan.status, 0, plan.stderr);
  assert.match(plan.stdout, /^Cases tagged delegate in evals-cost: fastapi-a, fastapi-b, fastapi-c$/m);
  assert.match(plan.stdout, /^3 tasks x 4 arms x 3 runs = 36 runs: 9 bossy, 9 bossy-sonnet, 9 opus-medium, 9 sonnet-medium$/m);
  assert.match(plan.stdout, /--max-cost-usd 10 /);
  assert.match(plan.stdout, /--max-minutes 30 /);
  assert.match(plan.stdout, /; the arms of each case and run start together$/m);
  assert.doesNotMatch(plan.stdout, /opus-xhigh/);
  assert.match(plan.stdout, /^Assumption: opus-medium, sonnet-medium are priced at the bare cost of the case in \S+-interleaved\.json$/m);
  assert.match(plan.stdout, /estimated \$5\.40 at list prices/);
  assert.equal(fs.existsSync(setup.log), false);
});

test('--arm leads --yes starts the four arms of each case together on their own model and effort, and reports lead and worker models and the cost ratios', () => {
  const setup = leadsProject();
  const result = bench(setup, ['--yes', '--arm', 'leads', '--runs', '2', '--case', 'fastapi-a,fastapi-b'], undefined, 0, leadsEnv({ CLAUDE_CODE_EFFORT_LEVEL: 'max' }));
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const made = calls(setup);
  assert.equal(made.length, 16);
  const bossy = made.filter((call) => armOf(call) === 'bossy');
  assert.equal(bossy.length, 8);
  assert.deepEqual(bossy.map((call) => `${flagOf(call, '--model')} ${call.effort}`).sort(), [...Array(4).fill('claude-opus-5-5 medium'), ...Array(4).fill('claude-sonnet-5-5 medium')]);
  for (const call of bossy) {
    assert.equal(call.args[2], '.');
    assert.equal(flagOf(call, '--eval-dir'), 'evals-cost');
    assert.match(flagOf(call, '--case'), /^fastapi-[ab]-orchestrate$/);
  }
  const bare = made.filter((call) => armOf(call) !== 'bossy');
  assert.deepEqual(bare.map((call) => `${flagOf(call, '--model')} ${call.effort}`).sort(), [...Array(4).fill('claude-opus-5-5 medium'), ...Array(4).fill('claude-sonnet-5-5 medium')]);
  assert.equal(new Set(bare.map((call) => call.args[2])).size, 1);
  for (const call of bare) {
    assert.equal(flagOf(call, '--eval-dir'), 'bare');
    assert.equal(call.prompt, delegatePrompt('cost, bare, delegate'));
  }
  assert.match(result.stdout, /^run 1 fastapi-a: bossy, bossy-sonnet, opus-medium, sonnet-medium$/m);
  assert.match(result.stdout, /^run 1 fastapi-b: bossy-sonnet, opus-medium, sonnet-medium, bossy$/m);
  const usage = interleavedUsage(setup);
  assert.equal(usage.meta.arm, 'leads');
  assert.equal(usage.meta.startModel, undefined);
  assert.match(result.stdout, /^Case\s+Arm\s+Passed\s+Cost\s+Output tokens\s+Time\s+Agent calls\s+Lead models\s+Worker models\s+Hand-off$/m);
  assert.match(result.stdout, /^fastapi-a\s+bossy\s+2 of 2\s+0\.4000\s+790\s+30s\s+2\s+claude-sonnet-5-5\s+claude-opus-5-5\s+0 fails -> none, 0 fails -> none$/m);
  assert.match(result.stdout, /^fastapi-a\s+sonnet-medium\s+2 of 2\s+0\.3200\s+900\s+30s\s+0\s+claude-opus-5-5\s+none\s+0 fails -> none, 0 fails -> none$/m);
  assert.match(result.stdout, /^bossy \/ opus-medium cost: 0\.80x \[0\.80, 0\.80\] n=2$/m);
  assert.match(result.stdout, /^bossy \/ sonnet-medium cost: 1\.25x \[1\.25, 1\.25\] n=2$/m);
  assert.match(result.stdout, /^bossy \/ bossy-sonnet cost: 1\.60x \[1\.60, 1\.60\] n=2$/m);
  assert.match(result.stdout, /^bossy \/ opus-medium output tokens: 0\.88x \[0\.88, 0\.88\] n=2$/m);
  assert.match(result.stdout, /^bossy \/ opus-medium time: 1\.00x \[1\.00, 1\.00\] n=2$/m);
  assert.match(result.stdout, /^bossy \/ sonnet-medium output tokens: 0\.88x \[0\.88, 0\.88\] n=2$/m);
  assert.match(result.stdout, /^bossy \/ sonnet-medium time: 1\.00x \[1\.00, 1\.00\] n=2$/m);
  assert.match(result.stdout, /^COMPLETE$/m);
});

for (const [fixture, handOff] of [
  ['direct-escalated.jsonl', '2 fails -> opus'],
  ['direct-piped.jsonl', '2 fails -> opus'],
  ['direct-stuck.jsonl', '3 fails -> none'],
  ['direct.jsonl', '0 fails -> none']
]) {
  test(`--arm leads reports ${handOff} in the Hand-off column for the bossy trace ${fixture}`, () => {
    const setup = leadsProject();
    const traces = leadTraces();
    fs.copyFileSync(path.join(FIXTURES, fixture), path.join(traces, 'bossy.jsonl'));
    const result = bench(setup, ['--yes', '--arm', 'leads', '--runs', '1', '--case', 'fastapi-a'], undefined, 0, leadsEnv({ FAKE_FIXTURES: traces }));
    assert.equal(result.status, 0, result.stdout + result.stderr);
    assert.equal(interleavedUsage(setup).runs.find((entry) => entry.arm === 'bossy').handOff, handOff);
    assert.match(result.stdout, new RegExp(`^fastapi-a\\s+bossy\\s.*\\s${handOff}$`, 'm'));
  });
}

test('--arm leads that loses an eval or reaches the cost cap is INCOMPLETE, exits 1 and names the missing case and arm', () => {
  const broken = leadsProject();
  const lost = bench(broken, ['--yes', '--arm', 'leads', '--runs', '1'], undefined, 0, leadsEnv({ FAKE_NO_AGGREGATE: 'fastapi-b' }));
  assert.equal(lost.status, 1, lost.stdout + lost.stderr);
  assert.equal(calls(broken).length, 8);
  assert.match(lost.stdout, /^INCOMPLETE$/m);
  assert.match(lost.stdout, /^fastapi-b: 0 of 1 opus-medium runs$/m);
  assert.match(lost.stdout, /fastapi-b exited 0 and wrote no \S+aggregate-result\.json/);
  const capped = leadsProject();
  const stopped = bench(capped, ['--yes', '--arm', 'leads', '--runs', '2', '--max-cost-usd', '2'], undefined, 0, leadsEnv());
  assert.equal(stopped.status, 1, stopped.stdout + stopped.stderr);
  assert.equal(calls(capped).length, 4);
  assert.match(stopped.stdout, /cost cap stopped the run/);
});

test('--arm leads --jobs 8 runs two cases at once, each with its four arms', () => {
  const setup = leadsProject();
  const result = bench(setup, ['--yes', '--arm', 'leads', '--runs', '1', '--jobs', '8', '--case', 'fastapi-a,fastapi-b,fastapi-c'], undefined, 0, leadsEnv({ FAKE_SLEEP_MS: '400' }));
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const made = calls(setup).sort((a, b) => a.started - b.started);
  assert.equal(made.length, 12);
  const caseOf = (call) => flagOf(call, '--case').replace(/-orchestrate$/, '');
  const firstEight = made.slice(0, 8);
  assert.deepEqual([...new Set(firstEight.map(caseOf))].sort(), ['fastapi-a', 'fastapi-b']);
  assert.ok(Math.max(...firstEight.map((call) => call.started)) < Math.min(...firstEight.map((call) => call.finished)), 'two cases run at once');
  assert.ok(Math.min(...made.slice(8).map((call) => call.started)) >= Math.max(...firstEight.map((call) => call.finished)), 'the third case waits for the first two');
  assert.deepEqual(made.slice(8).map(caseOf), Array(4).fill('fastapi-c'));
});

test('--arm leads --jobs 8 keeps the finished case of a batch when the other case loses an eval', () => {
  const setup = leadsProject();
  const result = bench(setup, ['--yes', '--arm', 'leads', '--runs', '1', '--jobs', '8', '--case', 'fastapi-a,fastapi-b'], undefined, 0, leadsEnv({ FAKE_NO_AGGREGATE: 'fastapi-b' }));
  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.match(result.stdout, /fastapi-b exited 0 and wrote no \S+aggregate-result\.json/);
  const kept = interleavedUsage(setup).runs.map((entry) => `${entry.case} ${entry.arm}`).sort();
  assert.deepEqual(kept, ['fastapi-a opus-medium', 'fastapi-a sonnet-medium', 'fastapi-a-orchestrate bossy', 'fastapi-a-orchestrate bossy-sonnet']);
});

const STORED_LEAD_ARMS = {
  bossy: { model: 'claude-opus-5-5', effort: null },
  'opus-xhigh': { model: 'claude-opus-5-5', effort: 'xhigh' },
  'opus-medium': { model: 'claude-opus-5-5', effort: 'medium' },
  'sonnet-medium': { model: 'claude-sonnet-5-5', effort: 'medium' }
};

test('report reads a stored leads file with its own four arms, writes its ratios as markdown and is INCOMPLETE when a case lacks an arm', () => {
  const meta = { arm: 'leads', runs: 1, date: '2026-12-13', claudeVersion: '9.9.9', cases: ['fastapi-a', 'fastapi-a-orchestrate'], leadArms: STORED_LEAD_ARMS };
  const own = (arm, cost) => ({ ...run(arm === 'bossy' ? 'fastapi-a-orchestrate' : 'fastapi-a', arm, { cost }), agentCalls: 0, leadModels: ['claude-sonnet-5-5'], workerModels: [] });
  const runs = [own('bossy', 0.4), own('opus-xhigh', 0.8), own('opus-medium', 0.5), own('sonnet-medium', 0.32)];
  const markdown = path.join(tempDir('markdown-'), 'RESULTS.md');
  const whole = report([usage(runs, meta)], ['--markdown', markdown]);
  assert.equal(whole.status, 0, whole.stdout + whole.stderr);
  const written = fs.readFileSync(markdown, 'utf8');
  assert.match(written, /^Start: .*opus-xhigh on claude-opus-5-5 at xhigh, /m);
  assert.match(written, /^\| fastapi-a \| opus-xhigh \| 1 of 1 \|/m);
  assert.match(written, /^- bossy \/ opus-xhigh cost: 0\.50x \[0\.50, 0\.50\] n=1$/m);
  assert.match(written, /^COMPLETE$/m);
  const partial = report([usage(runs.slice(0, 3), meta)]);
  assert.equal(partial.status, 1, partial.stdout);
  assert.match(partial.stdout, /^bossy \/ sonnet-medium cost: no data$/m);
  assert.match(partial.stdout, /^fastapi-a: 0 of 1 sonnet-medium runs$/m);
});

const REGRADE_SCAFFOLD = `#!/usr/bin/env bash
set -euo pipefail
git init -q
printf 'export const total = 1;\\n' > cart.js
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m scaffold
`;

const CART_DIFF = `diff --git a/cart.js b/cart.js
--- a/cart.js
+++ b/cart.js
@@ -1 +1 @@
-export const total = 1;
+export const total = 2;
`;

function regradeSetup({ graders = {}, traces } = {}) {
  const root = tempDir('regrade-');
  const grader = (target, pattern, match = '') => `---\ntype: regex\ntarget: ${target}\npattern: ${pattern}\n${match}---\n`;
  writeFiles(root, {
    'evals-cost/cart/case.yaml': 'schema_version: "1.1"\nname: cart\n',
    'evals-cost/cart/scaffold.sh': REGRADE_SCAFFOLD,
    'evals-cost/cart/graders/total-two.md': grader('{ source: file, path: cart.js }', "'total = 2'"),
    'evals-cost/cart/graders/no-one.md': grader('{ source: file, path: cart.js }', "'total = 1'", 'match: not_contains\n'),
    'evals-cost/cart/graders/tests-ran.md': grader('trace', "'\"fail 0'''"),
    ...graders
  });
  const runs = [
    run('cart', 'bare', { passed: true }),
    run('cart', 'passive', { passed: false }),
    run('cart', 'bare', { passed: false }),
    run('cart', 'bare', { passed: false })
  ];
  const source = path.join(root, 'results', '20261210T225609Z-claude-opus-5-5-high');
  writeFiles(source, {
    'usage.json': usage(runs, { ...META, jobs: 6, claudeVersion: '2.1.345', cases: ['cart'], caseHashes: { cart: 'old' } }),
    ...(traces ?? {
      'traces/cart-2.jsonl': '{"text":"fail 0\'"}\n',
      'traces/cart-2.diff': CART_DIFF,
      'traces/cart-3.jsonl': '{"text":"fail 0\'"}\n',
      'traces/cart-3.diff': CART_DIFF,
      'traces/cart-4.jsonl': '{"text":"fail 1"}\n',
      'traces/cart-4.diff': CART_DIFF
    })
  });
  const out = path.join(root, 'regraded.json');
  const result = spawnSync(process.execPath, [SCRIPT, 'regrade', source, '--out', out], { cwd: root, encoding: 'utf8' });
  return { root, out, result };
}

test('regrade keeps the bare runs, regrades each failed one on its diff and trace with the current regex graders, and sets current case hashes', () => {
  const { out, result } = regradeSetup();
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const { meta, runs } = JSON.parse(fs.readFileSync(out, 'utf8'));
  assert.deepEqual(runs.map((entry) => [entry.arm, entry.passed]), [['bare', true], ['bare', true], ['bare', false]]);
  assert.equal(meta.claudeVersion, '2.1.345');
  assert.equal(meta.jobs, 6);
  assert.equal(meta.regradedFrom, '20261210T225609Z-claude-opus-5-5-high');
  assert.match(meta.caseHashes.cart, /^[0-9a-f]{16}$/);
});

test('regrade fails when the failed runs per case do not match the trace files', () => {
  const { result } = regradeSetup({ traces: { 'traces/cart-2.jsonl': '{}\n', 'traces/cart-2.diff': CART_DIFF, 'traces/cart-4.jsonl': '{}\n', 'traces/cart-4.diff': CART_DIFF } });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /cart-3/);
});

test('regrade fails on a grader that is not regex', () => {
  const { result } = regradeSetup({ graders: { 'evals-cost/cart/graders/judge.md': '---\ntype: llm\n---\n' } });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /judge\.md/);
});
