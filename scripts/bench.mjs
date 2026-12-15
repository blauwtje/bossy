import { createHash } from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { signTest } from './lib/stats.mjs';

const SUFFIX = '-orchestrate';
const SKIPPED = [{ prefix: 'heldout-', bare: 'heldout-bare' }, { prefix: 'probe-', bare: 'probe-bare' }];
const isSkipped = (name) => SKIPPED.some(({ prefix }) => name.startsWith(prefix));
const HELDOUT_DIR = 'evals-cost';
const HIDDEN_TESTS = fileURLToPath(new URL('./hidden-tests.mjs', import.meta.url));
const HIDDEN_COUNT = /^hidden (\d+)\/(\d+)$/m;
const AGENT_TOOLS = new Set(['Agent', 'Task']);
const PROOF_COMMANDS = ['npm test', 'node --test', 'pytest', 'run-proof.mjs', 'bossy run-proof'];
const BOSSY_COMMAND = /(?:^|[\s;&|(])bossy\s/;
const FAILED_PROOF = /^\s*(ℹ |# )?fail [1-9]|^not ok\b|ERR_ASSERTION|✖ failing tests|\b[1-9]\d* failed\b|^FAIL\b/m;
const MIN_COST_SAVED = 20;
const MAX_REPLY_TOKENS = 2000;
const PLAIN_ARMS = new Set(['bare', 'passive', 'bare-passive']);
const RUN_KEYS = { bossy: 'with', passive: 'with', bare: 'without' };
const columnsOf = (treated) => ['Case', 'Tokens saved', 'Senior tokens saved', 'Time saved', 'Cost saved', 'Passes bare', `Passes ${treated}`, 'Largest worker reply'];
const RATIO_COLUMNS = ['Case', 'Cost', 'Total tokens', 'Output tokens', 'Turns', 'Time'];
const ratioTitle = (treated) => `Median of runs per case, bare / ${treated} = ${treated}-to-bare ratio; last row: geometric mean of the ratios with a 95% bootstrap interval (seed 1, 10000 resamples)`;
const BOOTSTRAPS = 10000;
const LINE_TITLE = 'Median lines per run since the scaffold commit, added (+) and removed (-)';
const CALL_TITLE = 'Agent calls of the lead and Bash calls of plugin scripts, summed over the runs';
const HAND_OFF_TITLE = 'Failed proofs of the lead before its first bossy:builder call, and that call\'s model, per run';
const HAND_OFF_COLUMNS = ['Case', 'Hand-off'];
const REPORT_USAGE = 'usage: node scripts/bench.mjs report <usage.json>... [--markdown <file>]';
const COMPARE_USAGE = 'usage: node scripts/bench.mjs compare --base <usage.json>... --candidate <usage.json>... [--arm bossy|passive|bare] [--cleared <case>...] [--markdown <file>]';
const REGRADE_USAGE = 'usage: node scripts/bench.mjs regrade <results dir> --out <file> [--eval-dir <dir>]';
const USAGE = 'usage: node scripts/bench.mjs [run|report|compare|regrade] [--model <id>] [--effort <level>] [--runs <n>] [--jobs <n>] [--arm both|bossy|bare|passive|bare-passive|interleaved|leads] [--case <glob>[,<glob>...]] [--eval-dir <dir>] [--max-cost-usd <usd>] [--max-minutes <minutes>] [--skill-effort] [--keep-traces] [--dry-run] [--yes]';
const LIMITS = { 'max-cost-usd': 10, 'max-minutes': 30 };
const DEFAULTS = { model: 'claude-opus-5-5', effort: 'high', runs: '3', jobs: '1', arm: 'both', case: null, 'eval-dir': 'evals-cost', 'max-cost-usd': String(LIMITS['max-cost-usd']), 'max-minutes': String(LIMITS['max-minutes']) };
const PLANNED_ARMS = { both: ['bare', 'bossy'], bossy: ['bossy'], bare: ['bare'], passive: ['passive'], 'bare-passive': ['bare', 'passive'] };
const INTERLEAVED_ARMS = ['bare', 'control', 'bossy'];
const CONTROL_LINE = 'Delegate file searches to a Haiku subagent.';
const TARGET_RATIO = 0.9;
const LEAD_ARMS = {
  bossy: { model: 'claude-sonnet-5-5', effort: null },
  'opus-medium': { model: 'claude-opus-5-5', effort: 'medium' },
  'sonnet-medium': { model: 'claude-sonnet-5-5', effort: 'medium' }
};
const LEADS_PRICES = '20261212T215222Z-claude-opus-5-5-interleaved.json';
const BARE_PRICE_FACTORS = { 'opus-medium': 1, 'sonnet-medium': 1 };
const GROUPED_ARMS = new Set(['interleaved', 'leads']);
const baseOf = (name) => (name.endsWith(SUFFIX) ? name.slice(0, -SUFFIX.length) : name);

function fail(message) {
  console.error(message);
  process.exit(2);
}

function parseArgs(argv) {
  const options = { ...DEFAULTS, dryRun: false, yes: false, skillEffort: false, keepTraces: false };
  for (let index = 0; index < argv.length; index += 1) {
    const flag = argv[index];
    const name = flag.startsWith('--') ? flag.slice(2) : null;
    if (name === 'dry-run') options.dryRun = true;
    else if (name === 'yes') options.yes = true;
    else if (name === 'skill-effort') options.skillEffort = true;
    else if (name === 'keep-traces') options.keepTraces = true;
    else if (name !== null && Object.hasOwn(DEFAULTS, name)) {
      const value = argv[index + 1];
      if (value === undefined || value.startsWith('-')) fail(`${flag} needs a value that does not start with a dash\n${USAGE}`);
      options[name] = value;
      index += 1;
    } else fail(`unknown option ${flag}\n${USAGE}`);
  }
  if (!/^[1-9]\d*$/.test(options.runs)) fail(`--runs must be a whole number above 0\n${USAGE}`);
  if (!/^[1-8]$/.test(options.jobs)) fail(`--jobs must be a whole number from 1 to 8\n${USAGE}`);
  if (!/^(both|bossy|bare|passive|bare-passive|interleaved|leads)$/.test(options.arm)) fail(`--arm must be both, bossy, bare, passive, bare-passive, interleaved or leads\n${USAGE}`);
  if (options.skillEffort && options.arm !== 'bossy') fail(`--skill-effort needs --arm bossy, because only bossy sets the effort of a worker\n${USAGE}`);
  if (options.skillEffort) options.effort = 'skill';
  for (const [name, limit] of Object.entries(LIMITS)) {
    const value = Number(options[name]);
    if (!/^\d+(\.\d+)?$/.test(options[name]) || !(value > 0) || value > limit) fail(`--${name} must be a number above 0 and at most ${limit}\n${USAGE}`);
  }
  return options;
}

function globPattern(glob) {
  const escaped = glob.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.');
  return new RegExp(`^${escaped}$`);
}

const caseGlob = (options) => (options.arm === 'bossy' ? (options.case === null ? `*${SUFFIX}` : options.case.endsWith(SUFFIX) ? options.case : `${options.case}${SUFFIX}`) : options.case);

function allCases(evalDir) {
  const root = path.resolve(evalDir);
  if (!fs.existsSync(root)) fail(`no eval dir ${evalDir}`);
  return fs.readdirSync(root).filter((name) => fs.existsSync(path.join(root, name, 'case.yaml'))).sort();
}

const skipsHeldout = (options) => options.case === null && path.basename(path.resolve(options['eval-dir'])) === HELDOUT_DIR && allCases(options['eval-dir']).some(isSkipped);

function findCases(options) {
  const evalDir = options['eval-dir'];
  const glob = caseGlob(options);
  const pattern = glob === null ? null : globPattern(glob);
  const skip = skipsHeldout(options);
  const cases = allCases(evalDir).filter((name) => pattern === null || pattern.test(name)).filter((name) => !PLAIN_ARMS.has(options.arm) || !name.endsWith(SUFFIX)).filter((name) => !skip || !isSkipped(name));
  if (cases.length === 0) fail(`no case in ${evalDir} matches ${glob ?? '*'}`);
  return cases;
}

function delegateCases(options) {
  const evalDir = options['eval-dir'];
  const patterns = options.case === null ? null : options.case.split(',').map(globPattern);
  const cases = allCases(evalDir).filter((name) => !name.endsWith(SUFFIX) && promptTags(evalDir, name).includes('delegate') && (patterns === null || patterns.some((pattern) => pattern.test(name))));
  if (cases.length === 0) fail(`no case tagged delegate in ${evalDir} matches ${options.case ?? '*'}`);
  const lonely = cases.filter((name) => !fs.existsSync(path.resolve(evalDir, name + SUFFIX, 'case.yaml')));
  if (lonely.length > 0) fail(`no ${SUFFIX} sibling for ${lonely.join(', ')}`);
  return cases;
}

function promptTags(evalDir, name) {
  const file = path.join(path.resolve(evalDir), name, 'prompt.md');
  const line = fs.existsSync(file) ? fs.readFileSync(file, 'utf8').match(/^tags:\s*\[([^\]]*)\]/m) : null;
  return line === null ? [] : line[1].split(',').map((tag) => tag.trim()).filter(Boolean);
}

function tagArgs(options) {
  if (PLAIN_ARMS.has(options.arm)) return ['--tag', 'bare', ...(options.case === null ? [] : SKIPPED.map(({ bare }) => bare))];
  if (!skipsHeldout(options)) return [];
  const tuning = allCases(options['eval-dir']).filter((name) => !isSkipped(name));
  const held = new Set(allCases(options['eval-dir']).filter(isSkipped).flatMap((name) => promptTags(options['eval-dir'], name)));
  const tags = [...new Set(tuning.flatMap((name) => promptTags(options['eval-dir'], name)))].sort();
  const shared = tags.filter((tag) => held.has(tag));
  if (tags.length === 0 || shared.length > 0) fail(`held-out cases need tags no tuning case has; shared: ${shared.join(', ') || 'none, tuning cases have no tags'}`);
  return ['--tag', ...tags];
}

const isPluginless = (options) => options.arm === 'bare';
const evalsOneArm = (options) => isPluginless(options) || RUN_KEYS[options.arm] === 'with';

function evalArgs(options, outputDir, target) {
  return [
    'plugin', 'eval', target ?? '.', '--eval-dir', target === null ? options['eval-dir'] : 'bare', '--scaffold', '--trust-plugin', '--no-publish', '--keep-temp',
    '--model', options.model, '--allow-tools', 'Bash', 'Edit', 'Write', 'Agent', 'Skill',
    '--output-dir', outputDir, '--runs', options.runs, '-j', options.jobs, '--max-cost-usd', options['max-cost-usd'],
    ...(RUN_KEYS[options.arm] === 'with' ? ['--ablation', 'none'] : []),
    ...tagArgs(options),
    ...(caseGlob(options) === null ? [] : ['--case', caseGlob(options)])
  ];
}

function pastRunCost(options) {
  const dir = path.join(options['eval-dir'], 'data');
  const names = fs.existsSync(dir) ? fs.readdirSync(dir).filter((name) => name.endsWith('.json')).sort().reverse() : [];
  const arms = PLANNED_ARMS[options.arm];
  for (const name of names) {
    const file = path.join(dir, name);
    const { meta, runs } = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (meta?.startModel !== options.model) continue;
    const priced = runs.filter((run) => arms.includes(run.arm) && present(run.costUsd));
    if (arms.every((arm) => priced.some((run) => run.arm === arm))) return { file, perRun: mean(priced.map((run) => run.costUsd)) };
  }
  return undefined;
}

function estimateNote(estimate, cap) {
  if (estimate === undefined) return `cost unknown, bounded by the $${cap} cap`;
  const amount = `estimated $${estimate.toFixed(2)} at list prices`;
  return estimate > Number(cap) ? `${amount}, above the $${cap} cap, so it will stop early with partial results` : amount;
}

function printPlan(options, cases) {
  const runs = Number(options.runs);
  const arms = evalsOneArm(options) ? 1 : 2;
  const target = isPluginless(options) ? '<temp copy of the cases without the plugin>' : null;
  const total = cases.length * arms * runs;
  const scope = { both: 'both arms', bossy: 'the bossy arm only', bare: 'the bare arm only', passive: 'the passive arm only', 'bare-passive': 'the bare and passive arms' }[options.arm];
  console.log(`Start: ${options.model} ${options.effort} in ${scope}`);
  const pairs = [...new Set(cases.map((name) => (name.endsWith(SUFFIX) ? name.slice(0, -SUFFIX.length) : name)))];
  console.log(`Pairs in ${options['eval-dir']}: ${pairs.join(', ')} (${cases.length} case folders)`);
  console.log(`${cases.length} cases x ${arms} arm${arms === 1 ? '' : 's'} x ${runs} runs = ${total} agent runs, ${arms === 1 || options.arm === 'bare-passive' ? total : total / 2} used by the report`);
  console.log(`Jobs: ${options.jobs} at once`);
  console.log(`Cost cap: --max-cost-usd ${options['max-cost-usd']} (the eval stops there and reports partial results)`);
  console.log(`Time cap: --max-minutes ${options['max-minutes']} (the eval is killed there)`);
  console.log(`Command: ${options.skillEffort ? '' : `CLAUDE_CODE_EFFORT_LEVEL=${options.effort} `}claude ${evalArgs(options, `${options['eval-dir']}/results/<UTC time>-${options.model}-${options.effort}`, target).join(' ')}`);
  const past = pastRunCost(options);
  if (past !== undefined) console.log(`Estimate from: ${past.file} (${total} agent runs x $${past.perRun.toFixed(4)} mean cost per run)`);
  console.log(`Add --yes to run it: it costs model usage on your account, ${estimateNote(past && total * past.perRun, options['max-cost-usd'])}.`);
}

const lineCount = (file) => (fs.existsSync(file) ? (fs.readFileSync(file, 'utf8').match(/\n/g) ?? []).length : 0);

function interleavedEstimate(options, cases) {
  const dir = path.join(options['eval-dir'], 'data');
  const dated = (name) => `${name.match(/\d{8}/)?.[0] ?? ''} ${name}`;
  const names = fs.existsSync(dir) ? fs.readdirSync(dir).filter((name) => name.endsWith('.json')).sort((a, b) => (dated(a) < dated(b) ? 1 : -1)) : [];
  const files = names.map((name) => ({ file: path.join(dir, name), ...JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8')) })).filter(({ meta }) => meta?.startModel === options.model);
  if (files.length === 0) return undefined;
  const top = files[0].runs.filter((run) => present(run.costUsd)).reduce((most, run) => (most === null || run.costUsd > most.costUsd ? run : most), null);
  const scaffoldLines = (name) => lineCount(path.resolve(options['eval-dir'], name, 'scaffold.sh'));
  const assumptions = [];
  const perRun = cases.map((name) => {
    for (const { runs } of files) {
      const costs = runs.filter((run) => baseOf(run.case ?? '') === name && present(run.costUsd)).map((run) => run.costUsd);
      if (costs.length > 0) return { name, cost: mean(costs) };
    }
    if (top === null) return { name, cost: null };
    const [own, theirs] = [scaffoldLines(name), scaffoldLines(top.case)];
    const cost = theirs === 0 ? top.costUsd : (top.costUsd * own) / theirs;
    assumptions.push(`${name} has no priced runs, so it is estimated at the highest per-run cost in ${files[0].file}, $${top.costUsd.toFixed(4)} (${top.case}), times its scaffold lines over that case's, ${own}/${theirs}: $${cost.toFixed(4)} per run`);
    return { name, cost };
  });
  if (perRun.some(({ cost }) => cost === null)) return undefined;
  return { perRun, assumptions, total: sum(perRun.map(({ cost }) => cost)) * INTERLEAVED_ARMS.length * Number(options.runs) };
}

function printRunCounts(options, cases, arms) {
  const runs = Number(options.runs);
  console.log(`Cases tagged delegate in ${options['eval-dir']}: ${cases.join(', ')}`);
  console.log(`${cases.length} tasks x ${arms.length} arms x ${runs} runs = ${cases.length * arms.length * runs} runs: ${arms.map((arm) => `${cases.length * runs} ${arm}`).join(', ')}`);
}

function printGroupCaps(options) {
  console.log(`Cost cap: --max-cost-usd ${options['max-cost-usd']} (summed over the calls; no new group starts past it)`);
  console.log(`Time cap: --max-minutes ${options['max-minutes']} (every running group is killed there)`);
}

const runNotice = (total, cap) => `Add --yes to run it: it costs model usage on your account, ${estimateNote(total, cap)}.`;

function printInterleavedPlan(options, cases) {
  const cap = Number(options['max-cost-usd']);
  console.log(`Start: ${options.model}, bare, control and bossy at ${options.effort}; the three arms of each case and run start together`);
  printRunCounts(options, cases, INTERLEAVED_ARMS);
  console.log(`Control: the bare prompt plus the line "${CONTROL_LINE}", with Agent added to its allowed tools`);
  printGroupCaps(options);
  const estimate = interleavedEstimate(options, cases);
  for (const line of estimate?.assumptions ?? []) console.log(`Assumption: ${line}`);
  if (estimate !== undefined && estimate.total > cap && cases.length > 2) {
    const cheapest = [...estimate.perRun].sort((a, b) => a.cost - b.cost).slice(0, 2).map(({ name }) => name).sort();
    console.log(`Above the $${cap} cap: add --case ${cheapest.join(',')} to drop to 2 tasks`);
  }
  console.log(runNotice(estimate?.total, options['max-cost-usd']));
}

function leadsEstimate(options, cases) {
  const file = path.join(options['eval-dir'], 'data', LEADS_PRICES);
  if (!fs.existsSync(file)) return { file, total: undefined };
  const { runs } = JSON.parse(fs.readFileSync(file, 'utf8'));
  const costOf = (name, arm) => mean(runs.filter((run) => baseOf(run.case) === name && run.arm === arm).map((run) => run.costUsd));
  const bareFactor = sum(Object.values(BARE_PRICE_FACTORS));
  const perRound = sum(cases.map((name) => {
    const [bare, bossy] = [costOf(name, 'bare'), costOf(name, 'bossy')];
    return bare === null || bossy === null ? null : bossy + bareFactor * bare;
  }));
  return { file, total: perRound === null ? undefined : perRound * Number(options.runs) };
}

const leadStarts = (leadArms) => Object.entries(leadArms).map(([arm, { model, effort }]) => `${arm} on ${model} ${effort === null ? 'with no CLAUDE_CODE_EFFORT_LEVEL' : `at ${effort}`}`).join(', ');

function printLeadsPlan(options, cases) {
  console.log(`Start: ${leadStarts(LEAD_ARMS)}; the arms of each case and run start together`);
  printRunCounts(options, cases, Object.keys(LEAD_ARMS));
  printGroupCaps(options);
  const { file, total } = leadsEstimate(options, cases);
  const atBare = Object.keys(BARE_PRICE_FACTORS).filter((arm) => BARE_PRICE_FACTORS[arm] === 1);
  console.log(`Estimate from: ${file} (the stored bare and bossy runs of each case)`);
  console.log(`Assumption: ${atBare.join(', ')} are priced at the bare cost of the case in ${file}`);
  console.log(runNotice(total, options['max-cost-usd']));
}

function readTrace(tracePath) {
  const events = fs.readFileSync(tracePath, 'utf8').split('\n').filter((line) => line.trim() !== '').map((line) => JSON.parse(line));
  const init = events.find((event) => event.type === 'system' && event.subtype === 'init');
  const result = events.findLast((event) => event.type === 'result');
  if (!result) throw new Error(`${tracePath} has no result line`);
  return { events, leadModel: init?.model ?? null, models: result.modelUsage ?? {} };
}

function tokenCounts(models) {
  const tokens = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 };
  let senior = 0;
  for (const [id, entry] of Object.entries(models)) {
    const counts = { input: entry.inputTokens ?? 0, output: entry.outputTokens ?? 0, cacheRead: entry.cacheReadInputTokens ?? 0, cacheWrite: entry.cacheCreationInputTokens ?? 0 };
    const all = counts.input + counts.output + counts.cacheRead + counts.cacheWrite;
    for (const key of Object.keys(counts)) tokens[key] += counts[key];
    tokens.total += all;
    if (id.includes('opus')) senior += all;
  }
  return { tokens, senior };
}

const textOf = (content) => (typeof content === 'string' ? content : (content ?? []).map((part) => part.text ?? '').join(''));

const contentOf = (event) => (Array.isArray(event.message?.content) ? event.message.content : []);

function callCounts(events) {
  const scriptDirs = [`${process.cwd()}/scripts/`, '${CLAUDE_PLUGIN_ROOT}/scripts/'];
  const agentCalls = new Set();
  const scriptCalls = new Set();
  for (const event of events) {
    for (const part of contentOf(event)) {
      if (part.type !== 'tool_use') continue;
      if (AGENT_TOOLS.has(part.name) && !event.parent_tool_use_id) agentCalls.add(part.id);
      if (part.name === 'Bash' && (BOSSY_COMMAND.test(part.input?.command ?? '') || scriptDirs.some((dir) => part.input?.command?.includes(dir)))) scriptCalls.add(part.id);
    }
  }
  return { agentCalls: agentCalls.size, bossyScriptCalls: scriptCalls.size };
}

function handOff(events) {
  const proofs = new Set();
  let fails = 0;
  for (const event of events) {
    for (const part of contentOf(event)) {
      if (part.type === 'tool_result' && proofs.has(part.tool_use_id) && (part.is_error || FAILED_PROOF.test(textOf(part.content)))) fails += 1;
      if (part.type !== 'tool_use' || event.parent_tool_use_id) continue;
      if (part.name === 'Bash' && PROOF_COMMANDS.some((command) => part.input?.command?.includes(command))) proofs.add(part.id);
      if (fails > 0 && AGENT_TOOLS.has(part.name) && part.input?.subagent_type === 'bossy:builder') return `${fails} fails -> ${part.input.model ?? 'unset'}`;
    }
  }
  return `${fails} fails -> none`;
}

function maxReplyTokens(events) {
  const agentCalls = new Set();
  let longest = 0;
  for (const event of events) {
    for (const part of contentOf(event)) {
      if (part.type === 'tool_use' && AGENT_TOOLS.has(part.name)) agentCalls.add(part.id);
      if (part.type === 'tool_result' && agentCalls.has(part.tool_use_id)) longest = Math.max(longest, textOf(part.content).length);
    }
    if (event.type === 'system' && event.subtype === 'task_notification' && agentCalls.has(event.tool_use_id)) longest = Math.max(longest, textOf(event.summary).length);
  }
  return Math.ceil(longest / 4);
}

function storedArms(option, name) {
  if (option === 'bare-passive') return ['bare', 'passive'];
  if (option === 'passive') return ['passive'];
  return [name.endsWith(SUFFIX) ? 'bossy' : 'bare'];
}

function messageModels(events) {
  const modelsOf = (isWorker) => [...new Set(events.filter((event) => event.message?.model && Boolean(event.parent_tool_use_id) === isWorker).map((event) => event.message.model))];
  return { leadModels: modelsOf(false), workerModels: modelsOf(true) };
}

const handOffField = (events) => ({ handOff: handOff(events) });
const leadFields = (events) => ({ ...messageModels(events), ...handOffField(events) });

function usageOf(name, arm, run, traceFields = () => ({})) {
  const base = { case: name, arm, passed: run.passed, hidden: null, score: run.score, seconds: run.durationSeconds, costUsd: run.costUsd };
  let trace;
  try {
    trace = readTrace(run.tracePath);
  } catch {
    return { ...base, tokens: null, seniorTokens: null, leadModel: null, maxReplyTokens: null, turns: run.turns, agentCalls: null, bossyScriptCalls: null, note: 'no trace' };
  }
  const { tokens, senior } = tokenCounts(trace.models);
  return { ...base, tokens, seniorTokens: senior, leadModel: trace.leadModel, maxReplyTokens: maxReplyTokens(trace.events), turns: run.turns, ...callCounts(trace.events), ...traceFields(trace.events) };
}

function tmpRoots() {
  return new Set([os.tmpdir(), '/tmp'].filter((dir) => fs.existsSync(dir)).map((dir) => fs.realpathSync(dir)));
}

function openAll(dir) {
  fs.chmodSync(dir, 0o700);
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory() && !entry.isSymbolicLink()) openAll(path.join(dir, entry.name));
  }
}

function removeKeptDirs(tracePaths) {
  const roots = tmpRoots();
  for (const tracePath of tracePaths) {
    const dir = path.dirname(path.dirname(tracePath));
    if (!path.basename(dir).startsWith('e-') || !fs.existsSync(dir)) continue;
    const real = fs.realpathSync(dir);
    if (!fs.lstatSync(real).isDirectory() || !roots.has(path.dirname(real))) continue;
    openAll(real);
    fs.rmSync(real, { recursive: true, force: true });
  }
}

function openWorkspace(tracePath) {
  const sealed = path.join(path.dirname(path.dirname(tracePath)), 'sealed');
  if (!fs.existsSync(sealed)) return null;
  openAll(sealed);
  return path.join(sealed, 'home', 'cwd');
}

function withHiddenResult(usage, caseDir, tracePath) {
  if (!fs.existsSync(path.join(caseDir, 'hidden'))) return usage;
  const workspace = tracePath ? openWorkspace(tracePath) : null;
  if (workspace === null || !fs.existsSync(workspace)) return { ...usage, passed: false, note: usage.note ?? 'hidden tests not run: no workspace' };
  const ran = spawnSync(process.execPath, [HIDDEN_TESTS, 'run', caseDir, workspace], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const count = HIDDEN_COUNT.exec(ran.stdout ?? '');
  if (!count) return { ...usage, passed: false, note: usage.note ?? `hidden tests not run: no test count (exit ${ran.status ?? ran.signal})` };
  return { ...usage, passed: usage.passed === true && count[1] === count[2], hidden: `${count[1]}/${count[2]}` };
}

function workspaceDiff(tracePath, ...format) {
  const workspace = openWorkspace(tracePath);
  if (workspace === null) return null;
  const git = (...args) => spawnSync('git', ['-C', workspace, ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const scaffold = git('rev-list', '--max-parents=0', 'HEAD');
  if (scaffold.status !== 0) return null;
  git('add', '-A');
  return git('diff', '--cached', ...format, scaffold.stdout.trim().split('\n')[0]).stdout;
}

function changedLines(tracePath) {
  const numstat = tracePath ? workspaceDiff(tracePath, '--numstat') : null;
  if (numstat === null) return { linesAdded: null, linesRemoved: null };
  const rows = numstat.split('\n').filter(Boolean).map((line) => line.split('\t'));
  const total = (column) => rows.reduce((count, cells) => count + (Number(cells[column]) || 0), 0);
  return { linesAdded: total(0), linesRemoved: total(1) };
}

function copyTraces(usedTraces, tracesDir, onlyFailed) {
  if (onlyFailed && usedTraces.every((used) => used.passed)) return;
  fs.mkdirSync(tracesDir, { recursive: true });
  const counts = {};
  for (const { name, tracePath, passed } of usedTraces) {
    counts[name] = (counts[name] ?? 0) + 1;
    if (onlyFailed && passed) continue;
    const stem = path.join(tracesDir, `${name}-${counts[name]}`);
    if (fs.existsSync(tracePath)) fs.copyFileSync(tracePath, `${stem}.jsonl`);
    const diff = workspaceDiff(tracePath);
    if (diff !== null) fs.writeFileSync(`${stem}.diff`, diff);
  }
  console.log(`kept ${onlyFailed ? 'failed-run ' : ''}traces and workspace diffs in ${tracesDir}`);
}

function hashedFiles(dir, relative = '') {
  const own = (entry) => path.join(relative, entry.name);
  return fs.readdirSync(path.join(dir, relative), { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1)).flatMap((entry) => (entry.isDirectory() ? hashedFiles(dir, own(entry)) : [own(entry)]));
}

function caseHash(evalDir, name) {
  const root = path.resolve(evalDir, name);
  const hash = createHash('sha256');
  const inputs = [...['prompt.md', 'scaffold.sh'].filter((file) => fs.existsSync(path.join(root, file))), ...['graders', 'hidden'].filter((dir) => fs.existsSync(path.join(root, dir))).flatMap((dir) => hashedFiles(root, dir))];
  for (const file of inputs) hash.update(`${file}\0${fs.readFileSync(path.join(root, file))}\0`);
  return hash.digest('hex').slice(0, 16);
}

function claudeVersion() {
  const result = spawnSync('claude', ['--version'], { encoding: 'utf8' });
  return result.status === 0 ? result.stdout.trim().split(/\s+/)[0] : 'unknown';
}

const STOP_SIGNALS = ['SIGINT', 'SIGTERM', 'SIGHUP'];
const runningGroups = new Set();

function runEvalGroup(args, env, timeout, outputDir) {
  return new Promise((resolve) => {
    const child = spawn('claude', args, { stdio: ['ignore', 'inherit', 'inherit'], env, detached: true });
    const killGroup = () => {
      try {
        process.kill(-child.pid, 'SIGKILL');
      } catch (error) {
        if (error.code !== 'ESRCH') throw error;
      }
    };
    const onSignal = (signal) => {
      for (const kill of runningGroups) kill();
      fail(`the bench got ${signal} and killed the eval; its output dir is ${outputDir}`);
    };
    let isTimedOut = false;
    const timer = setTimeout(() => {
      isTimedOut = true;
      killGroup();
    }, timeout);
    for (const signal of STOP_SIGNALS) process.on(signal, onSignal);
    runningGroups.add(killGroup);
    const finish = (result) => {
      clearTimeout(timer);
      runningGroups.delete(killGroup);
      for (const signal of STOP_SIGNALS) process.off(signal, onSignal);
      resolve(result);
    };
    child.on('error', (error) => finish({ error }));
    child.on('exit', (status) => finish({ status, isTimedOut }));
  });
}

function benchHome() {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bench-home-'));
  fs.mkdirSync(path.join(home, '.claude', 'bossy'), { recursive: true });
  fs.writeFileSync(path.join(home, '.claude', 'bossy', 'mode'), 'off\n');
  return home;
}

function measuredRun(name, arm, run, caseDir, traceFields) {
  const usage = withHiddenResult(usageOf(name, arm, run, traceFields), caseDir, run.tracePath);
  return { ...usage, ...changedLines(run.tracePath) };
}

const tracePathsOf = (aggregate) => (aggregate.cases ?? []).flatMap((entry) => Object.values(entry.arms ?? {}).flat().map((run) => run.tracePath).filter(Boolean));

const runStamp = () =>new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');

async function runBench(options) {
  const outputDir = path.resolve(options['eval-dir'], 'results', `${runStamp()}-${options.model}-${options.effort}`);
  const home = benchHome();
  const env = { ...process.env, CLAUDE_CODE_EFFORT_LEVEL: options.effort, BOSSY_ROUTE_MEMORY: path.join(outputDir, 'route-memory.jsonl'), BOSSY_HOME: home };
  if (options.skillEffort) delete env.CLAUDE_CODE_EFFORT_LEVEL;
  const cases = findCases(options);
  const caseHashes = Object.fromEntries(cases.map((name) => [name, caseHash(options['eval-dir'], name)]));
  const timeout = Math.ceil(Number(options['max-minutes']) * 60000);
  const target = isPluginless(options) ? pluginlessTarget(options['eval-dir'], cases, ['bare']) : null;
  const evalRun = await runEvalGroup(evalArgs(options, outputDir, target), env, timeout, outputDir);
  if (target !== null) fs.rmSync(target, { recursive: true, force: true });
  if (evalRun.isTimedOut) fail(`the eval ran past --max-minutes ${options['max-minutes']} and was killed; its output dir is ${outputDir}`);
  if (evalRun.error) fail(`cannot start claude: ${evalRun.error.message}`);
  const aggregatePath = path.join(outputDir, 'aggregate-result.json');
  if (!fs.existsSync(aggregatePath)) fail(`the eval exited ${evalRun.status} and wrote no ${aggregatePath}`);
  const aggregate = JSON.parse(fs.readFileSync(aggregatePath, 'utf8'));
  const runs = [];
  const usedTraces = [];
  const badTraces = new Set();
  for (const entry of aggregate.cases ?? []) {
    for (const arm of storedArms(options.arm, entry.name)) for (const run of entry.arms?.[evalsOneArm(options) ? 'with' : RUN_KEYS[arm]] ?? []) {
      const usage = measuredRun(entry.name, arm, run, path.resolve(options['eval-dir'], entry.name), options.arm === 'bossy' && arm === 'bossy' ? handOffField : undefined);
      runs.push(usage);
      if (run.tracePath) usedTraces.push({ name: entry.name, tracePath: run.tracePath, passed: usage.passed === true });
      if (run.tracePath && usage.note === 'no trace') badTraces.add(run.tracePath);
    }
  }
  const meta = { startModel: options.model, effort: options.effort, runs: Number(options.runs), jobs: Number(options.jobs), date: new Date().toISOString().slice(0, 10), claudeVersion: claudeVersion(), cases, caseHashes, evalStatus: evalRun.status };
  const usagePath = path.join(outputDir, 'usage.json');
  fs.writeFileSync(usagePath, `${JSON.stringify({ meta, runs }, null, 2)}\n`);
  console.log(`wrote ${usagePath}`);
  copyTraces(usedTraces, path.join(outputDir, 'traces'), !options.keepTraces);
  removeKeptDirs(tracePathsOf(aggregate).filter((tracePath) => !badTraces.has(tracePath)));
  fs.rmSync(home, { recursive: true, force: true });
  printReport([usagePath]);
}

function controlPrompt(text, file) {
  const tools = /^allowed_tools:\s*\[([^\]]*)\]/m;
  if (!tools.test(text)) fail(`${file} has no allowed_tools line to add Agent to`);
  return `${text.replace(tools, (line, list) => `allowed_tools: [${list}, Agent]`).trimEnd()}\n\n${CONTROL_LINE}\n`;
}

const groupArms = (options) => (options.arm === 'leads' ? LEAD_ARMS : Object.fromEntries(INTERLEAVED_ARMS.map((arm) => [arm, { model: options.model, effort: options.effort }])));
const bareFolder = (options, arm) => (options.arm === 'leads' ? 'bare' : arm);

function pluginlessTarget(evalDir, cases, folders) {
  const target = fs.mkdtempSync(path.join(os.tmpdir(), 'bench-target-'));
  const repos = path.resolve(evalDir, 'repos');
  for (const folder of folders) {
    fs.mkdirSync(path.join(target, folder));
    if (fs.existsSync(repos)) fs.cpSync(repos, path.join(target, folder, 'repos'), { recursive: true });
    for (const name of cases) fs.cpSync(path.resolve(evalDir, name), path.join(target, folder, name), { recursive: true });
  }
  for (const name of folders.includes('control') ? cases : []) {
    const file = path.join(target, 'control', name, 'prompt.md');
    fs.writeFileSync(file, controlPrompt(fs.readFileSync(file, 'utf8'), file));
  }
  return target;
}

function groupArgs(options, { arm, name, dir }, target, budget) {
  const isBossy = arm === 'bossy';
  return [
    'plugin', 'eval', isBossy ? '.' : target, '--eval-dir', isBossy ? options['eval-dir'] : bareFolder(options, arm), '--scaffold', '--trust-plugin', '--no-publish', '--keep-temp',
    '--model', groupArms(options)[arm].model, '--allow-tools', 'Bash', 'Edit', 'Write', 'Agent', 'Skill',
    '--output-dir', dir, '--runs', '1', '-j', '1', '--max-cost-usd', String(Math.floor(budget * 10000) / 10000),
    ...(isBossy ? ['--ablation', 'none'] : []),
    '--case', isBossy ? name + SUFFIX : name
  ];
}

const callRuns = (aggregate) => (aggregate.cases ?? []).flatMap((entry) => (entry.arms?.with ?? []).map((run) => ({ name: entry.name, run })));

function armEnv(env, effort) {
  const own = { ...env, CLAUDE_CODE_EFFORT_LEVEL: effort };
  if (effort === null) delete own.CLAUDE_CODE_EFFORT_LEVEL;
  return own;
}

async function runGroups(options, cases, target, env, outputDir) {
  const deadline = Date.now() + Math.ceil(Number(options['max-minutes']) * 60000);
  const cap = Number(options['max-cost-usd']);
  const done = [];
  let spent = 0;
  let largestGroup = 0;
  const arms = groupArms(options);
  const names = Object.keys(arms);
  for (let run = 1; run <= Number(options.runs); run += 1) {
    for (const [index, name] of cases.entries()) {
      if (spent + largestGroup > cap) return { done, stopReason: 'cost cap stopped the run' };
      const order = names.map((_, offset) => names[(index + offset) % names.length]);
      console.log(`run ${run} ${name}: ${order.join(', ')}`);
      const group = order.map((arm) => ({ arm, name, dir: path.join(outputDir, `${run}-${name}-${arm}`) }));
      const results = await Promise.all(group.map((call) => runEvalGroup(groupArgs(options, call, target, (cap - spent) / group.length), armEnv(env, arms[call.arm].effort), deadline - Date.now(), call.dir)));
      if (results.some((result) => result.isTimedOut)) return { done, stopReason: `the eval ran past --max-minutes ${options['max-minutes']} and every group was killed` };
      const broken = results.find((result) => result.error);
      if (broken) fail(`cannot start claude: ${broken.error.message}`);
      const missing = group.findIndex((call) => !fs.existsSync(path.join(call.dir, 'aggregate-result.json')));
      if (missing !== -1) return { done, stopReason: `the ${group[missing].arm} eval of ${name} exited ${results[missing].status} and wrote no ${path.join(group[missing].dir, 'aggregate-result.json')}` };
      const finished = group.map((call) => ({ ...call, aggregate: JSON.parse(fs.readFileSync(path.join(call.dir, 'aggregate-result.json'), 'utf8')) }));
      const groupCost = sum(finished.flatMap(({ aggregate }) => callRuns(aggregate).map(({ run: own }) => own.costUsd).filter(present))) ?? 0;
      done.push(...finished);
      spent += groupCost;
      largestGroup = Math.max(largestGroup, groupCost);
    }
  }
  return { done, stopReason: null };
}

async function runGrouped(options, cases) {
  const isLeads = options.arm === 'leads';
  const arms = Object.keys(groupArms(options));
  const outputDir = path.resolve(options['eval-dir'], 'results', `${runStamp()}-${isLeads ? 'leads' : `${options.model}-interleaved`}`);
  const home = benchHome();
  const target = pluginlessTarget(options['eval-dir'], cases, [...new Set(arms.filter((arm) => arm !== 'bossy').map((arm) => bareFolder(options, arm)))]);
  const env = { ...process.env, BOSSY_ROUTE_MEMORY: path.join(outputDir, 'route-memory.jsonl'), BOSSY_HOME: home };
  const { done, stopReason } = await runGroups(options, cases, target, env, outputDir);
  const runs = [];
  const usedTraces = [];
  const badTraces = new Set();
  for (const { arm, aggregate } of done) {
    for (const { name, run } of callRuns(aggregate)) {
      const caseDir = arm === 'bossy' ? path.resolve(options['eval-dir'], name) : path.join(target, bareFolder(options, arm), name);
      const usage = measuredRun(name, arm, run, caseDir, isLeads ? leadFields : undefined);
      runs.push(usage);
      if (run.tracePath) usedTraces.push({ name: arm === 'bare' || arm === 'bossy' ? name : `${name}-${arm}`, tracePath: run.tracePath, passed: usage.passed === true });
      if (run.tracePath && usage.note === 'no trace') badTraces.add(run.tracePath);
    }
  }
  const folders = cases.flatMap((name) => [name, name + SUFFIX]);
  const controlCases = arms.includes('control') ? cases : [];
  const caseHashes = { ...Object.fromEntries(folders.map((name) => [name, caseHash(options['eval-dir'], name)])), ...Object.fromEntries(controlCases.map((name) => [`${name}-control`, caseHash(path.join(target, 'control'), name)])) };
  const started = isLeads ? { arm: 'leads', leadArms: LEAD_ARMS } : { arm: 'interleaved', startModel: options.model, effort: options.effort, controlLine: CONTROL_LINE };
  const meta = { ...started, runs: Number(options.runs), date: new Date().toISOString().slice(0, 10), claudeVersion: claudeVersion(), cases: folders, caseHashes, evalStatus: stopReason === null ? 0 : 2, stopReason };
  fs.mkdirSync(outputDir, { recursive: true });
  const usagePath = path.join(outputDir, 'usage.json');
  fs.writeFileSync(usagePath, `${JSON.stringify({ meta, runs }, null, 2)}\n`);
  console.log(`wrote ${usagePath}`);
  copyTraces(usedTraces, path.join(outputDir, 'traces'), !options.keepTraces);
  removeKeptDirs(done.flatMap(({ aggregate }) => tracePathsOf(aggregate)).filter((tracePath) => !badTraces.has(tracePath)));
  fs.rmSync(target, { recursive: true, force: true });
  fs.rmSync(home, { recursive: true, force: true });
  printReport([usagePath]);
}

const present = (value) => typeof value === 'number' && Number.isFinite(value);
const sum = (values) => (values.every(present) ? values.reduce((total, value) => total + value, 0) : null);
const mean = (values) => (values.length === 0 || sum(values) === null ? null : sum(values) / values.length);
const unique = (values) => [...new Set(values)].join(', ');
const savedPercent = (bare, bossy) => {
  if (!present(bare) || !present(bossy)) return undefined;
  return bare === 0 ? null : Math.round((1 - bossy / bare) * 100);
};
const costPerPassingRun = (runs) => {
  const passing = runs.filter((run) => run.passed).length;
  const total = sum(runs.map((run) => run.costUsd));
  return passing === 0 || total === null ? null : total / passing;
};
const saved = (percent) => {
  if (percent === undefined) return 'no data';
  if (percent === null) return 'n/a';
  return percent < 0 ? `${-percent}% more` : `${percent}% saved`;
};

function parseReportArgs(argv) {
  const files = [];
  let markdown = null;
  for (let index = 0; index < argv.length; index += 1) {
    if (argv[index] === '--markdown') {
      markdown = argv[index + 1];
      index += 1;
      if (!markdown) fail(REPORT_USAGE);
    } else {
      files.push(argv[index]);
    }
  }
  if (files.length === 0) fail(REPORT_USAGE);
  return { files, markdown };
}

function readUsage(files) {
  const runs = [];
  const metas = [];
  for (const file of files) {
    let usage;
    try {
      usage = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (error) {
      fail(`cannot read ${file}: ${error.message}`);
    }
    if (!Array.isArray(usage.runs) || (usage.runs.length === 0 && !usage.meta?.cases?.length)) fail(`${file} has no runs`);
    runs.push(...usage.runs);
    metas.push({ ...usage.meta, arms: new Set(usage.runs.map((run) => run.arm)), covered: [...new Set([...(Array.isArray(usage.meta?.cases) ? usage.meta.cases : []), ...usage.runs.map((run) => run.case)])] });
  }
  return { runs, metas };
}

function checkCaseHashes(metas) {
  const seen = new Map();
  const unknown = new Set();
  for (const meta of metas) {
    const hashes = meta.caseHashes !== null && typeof meta.caseHashes === 'object' ? meta.caseHashes : {};
    for (const name of meta.covered) {
      if (typeof hashes[name] !== 'string') unknown.add(name);
      else seen.set(name, new Set([...(seen.get(name) ?? []), hashes[name]]));
    }
  }
  const differing = [...seen].filter(([, hashes]) => hashes.size > 1).map(([name]) => name).sort();
  if (differing.length > 0) fail(`case hashes differ between usage files, so the runs are not the same cases and are not pooled: ${differing.join(', ')}`);
  return [...unknown].sort();
}

function sides(runs, listed, treated) {
  const bases = [...new Set([...runs.map((run) => baseOf(run.case)), ...listed.map(baseOf)])].sort();
  return bases.map((base) => ({
    base,
    bare: runs.filter((run) => run.case === base && run.arm === 'bare'),
    bossy: runs.filter((run) => run.case === (treated === 'passive' ? base : base + SUFFIX) && run.arm === treated)
  }));
}

function means(runs) {
  return {
    tokens: mean(runs.map((run) => run.tokens?.total)),
    senior: mean(runs.map((run) => run.seniorTokens)),
    seconds: mean(runs.map((run) => run.seconds)),
    cost: mean(runs.map((run) => run.costUsd))
  };
}

function row(name, bare, bossy, passes, reply) {
  return [
    name,
    saved(savedPercent(bare.tokens, bossy.tokens)),
    saved(savedPercent(bare.senior, bossy.senior)),
    saved(savedPercent(bare.seconds, bossy.seconds)),
    saved(savedPercent(bare.cost, bossy.cost)),
    `${passes.bare} of ${passes.bareRuns}`,
    `${passes.bossy} of ${passes.bossyRuns}`,
    String(reply)
  ];
}

function passCounts(bare, bossy) {
  return {
    bare: bare.filter((run) => run.passed).length,
    bareRuns: bare.length,
    bossy: bossy.filter((run) => run.passed).length,
    bossyRuns: bossy.length
  };
}

function lineCell(runs) {
  if (runs.length === 0) return 'no runs';
  const [added, removed] = ['linesAdded', 'linesRemoved'].map((key) => runs.map((run) => run[key]));
  return added.every(present) && removed.every(present) ? `+${median(added)} -${median(removed)}` : 'n/a';
}

function callCell(runs, key) {
  const total = runs.length === 0 ? null : sum(runs.map((run) => run[key]));
  return total === null ? 'n/a' : String(total);
}

function plainTable(rows, columns) {
  const widths = columns.map((column, index) => Math.max(column.length, ...rows.map((cells) => cells[index].length)));
  return [columns, ...rows].map((cells) => cells.map((cell, index) => cell.padEnd(widths[index])).join('  ').trimEnd()).join('\n');
}

function markdownTable(rows, columns) {
  const line = (cells) => `| ${cells.join(' | ')} |`;
  return [line(columns), line(columns.map(() => '---')), ...rows.map(line)].join('\n');
}

const RATIO_METRICS = [
  (run) => run.costUsd,
  (run) => run.tokens?.total,
  (run) => run.tokens?.output,
  (run) => run.turns,
  (run) => run.seconds
];

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const geometricMean = (ratios) => Math.exp(ratios.reduce((total, ratio) => total + Math.log(ratio), 0) / ratios.length);

function bootstrapInterval(ratios) {
  const random = seededRandom(1);
  const means = [];
  for (let round = 0; round < BOOTSTRAPS; round += 1) {
    means.push(geometricMean(ratios.map(() => ratios[Math.floor(random() * ratios.length)])));
  }
  means.sort((a, b) => a - b);
  return [means[Math.floor(0.025 * (BOOTSTRAPS - 1))], means[Math.ceil(0.975 * (BOOTSTRAPS - 1))]];
}

const shown = (value) => String(Number(value.toPrecision(3)));

function ratioRows(complete) {
  const cells = complete.map(() => []);
  const summary = [];
  for (const read of RATIO_METRICS) {
    const ratios = [];
    complete.forEach((entry, index) => {
      const bare = entry.bare.map(read);
      const bossy = entry.bossy.map(read);
      if (!bare.every(present) || !bossy.every(present)) return cells[index].push('no data');
      const [bareMedian, bossyMedian] = [median(bare), median(bossy)];
      if (!(bareMedian > 0) || !(bossyMedian > 0)) return cells[index].push(`${shown(bareMedian)} / ${shown(bossyMedian)} = n/a`);
      ratios.push(bossyMedian / bareMedian);
      return cells[index].push(`${shown(bareMedian)} / ${shown(bossyMedian)} = ${(bossyMedian / bareMedian).toFixed(2)}x`);
    });
    if (ratios.length === 0) summary.push('no data');
    else {
      const [low, high] = bootstrapInterval(ratios);
      summary.push(`${geometricMean(ratios).toFixed(2)}x [${low.toFixed(2)}, ${high.toFixed(2)}] n=${ratios.length}`);
    }
  }
  return [...complete.map((entry, index) => [entry.base, ...cells[index]]), ['geometric mean', ...summary]];
}

const groupedBases = (runs, metas) => [...new Set([...metas.flatMap((meta) => meta.covered), ...runs.map((run) => run.case)].map(baseOf))].sort();
const runsOf = (runs, base, arm) => runs.filter((run) => baseOf(run.case) === base && run.arm === arm);

function armCells(own) {
  const tokens = mean(own.map((run) => run.tokens?.output));
  const seconds = mean(own.map((run) => run.seconds));
  return [`${own.filter((run) => run.passed).length} of ${own.length}`, money(mean(own.map((run) => run.costUsd))), tokens === null ? 'no data' : String(Math.round(tokens)), seconds === null ? 'no data' : `${Math.round(seconds)}s`];
}

function metricRatios(runs, bases, arm, baseline, read) {
  return bases.flatMap((base) => {
    const [other, own] = [baseline, arm].map((side) => runsOf(runs, base, side).map(read));
    if (other.length === 0 || own.length === 0 || !other.every(present) || !own.every(present) || !(median(other) > 0) || !(median(own) > 0)) return [];
    return [median(own) / median(other)];
  });
}

const costRatios = (runs, bases, arm, baseline) => metricRatios(runs, bases, arm, baseline, (run) => run.costUsd);

function modelCell(own, key) {
  if (own.length === 0 || !own.every((run) => Array.isArray(run[key]))) return 'no data';
  return unique(own.flatMap((run) => run[key])) || 'none';
}

function handOffCell(own) {
  if (own.length === 0 || !own.every((run) => run.handOff)) return 'no data';
  return own.map((run) => run.handOff).join(', ');
}

function printLeadsReport(runs, metas, markdown) {
  const bases = groupedBases(runs, metas);
  const leadArms = Object.assign({}, ...metas.map((meta) => meta.leadArms));
  const arms = Object.keys(leadArms);
  const stopReason = metas.map((meta) => meta.stopReason).find(Boolean);
  const wanted = metas.reduce((total, meta) => total + meta.runs, 0);
  const columns = ['Case', 'Arm', 'Passed', 'Cost', 'Output tokens', 'Time', 'Agent calls', 'Lead models', 'Worker models', 'Hand-off'];
  const rows = bases.flatMap((base) => arms.map((arm) => {
    const own = runsOf(runs, base, arm);
    return [base, arm, ...armCells(own), callCell(own, 'agentCalls'), modelCell(own, 'leadModels'), modelCell(own, 'workerModels'), handOffCell(own)];
  }));
  const metrics = [['cost', (run) => run.costUsd], ['output tokens', (run) => run.tokens?.output], ['time', (run) => run.seconds]];
  const ratios = arms.filter((arm) => arm !== 'bossy').flatMap((arm) => metrics.map(([name, read]) => `bossy / ${arm} ${name}: ${intervalText(metricRatios(runs, bases, 'bossy', arm, read))}`));
  const failures = bases.flatMap((base) => arms.filter((arm) => runsOf(runs, base, arm).length < wanted).map((arm) => `${base}: ${runsOf(runs, base, arm).length} of ${wanted} ${arm} runs`));
  if (stopReason) failures.push(`stopped early, so the result is incomplete: ${stopReason}`);
  const header = `Start: ${leadStarts(leadArms)}. ${bases.length} cases, ${unique(metas.map((meta) => meta.runs))} runs per task, ${unique(metas.map((meta) => meta.date))}, claude ${unique(metas.map((meta) => meta.claudeVersion))}`;
  const verdict = failures.length === 0 ? 'COMPLETE' : 'INCOMPLETE';
  console.log(header);
  console.log(plainTable(rows, columns));
  console.log('');
  for (const line of [...ratios, verdict, ...failures]) console.log(line);
  if (markdown) {
    const list = (lines) => lines.map((line) => `- ${line}`).join('\n');
    fs.writeFileSync(markdown, `${[header, markdownTable(rows, columns), list(ratios), verdict, ...(failures.length > 0 ? [list(failures)] : [])].join('\n\n')}\n`);
    console.log(`wrote ${markdown}`);
  }
  if (failures.length > 0) process.exitCode = 1;
}

function printInterleavedReport(runs, metas, markdown) {
  const bases = groupedBases(runs, metas);
  const stopReason = metas.map((meta) => meta.stopReason).find(Boolean);
  const stopped = stopReason ? `: ${stopReason}` : '';
  const ownRuns = (base, arm) => runsOf(runs, base, arm);
  const columns = ['Case', 'Arm', 'Passed', 'Cost', 'Output tokens', 'Time', 'Lines', 'Agent calls', 'Script calls'];
  const rows = bases.flatMap((base) => INTERLEAVED_ARMS.map((arm) => {
    const own = ownRuns(base, arm);
    return [base, arm, ...armCells(own), lineCell(own), callCell(own, 'agentCalls'), callCell(own, 'bossyScriptCalls')];
  }));
  const failures = bases.flatMap((base) => INTERLEAVED_ARMS.filter((arm) => ownRuns(base, arm).length === 0).map((arm) => `${base}: no ${arm} runs${stopped}`));
  const [bossyRatios, controlRatios] = ['bossy', 'control'].map((arm) => costRatios(runs, bases, arm, 'bare'));
  const lines = [`bossy / bare cost: ${intervalText(bossyRatios)} (target at most ${TARGET_RATIO}x)`, `control / bare cost: ${intervalText(controlRatios)}`];
  if (bossyRatios.length === 0) failures.push('bossy / bare cost: no data');
  else if (geometricMean(bossyRatios) > TARGET_RATIO) failures.push(`bossy / bare cost ${geometricMean(bossyRatios).toFixed(2)}x is above ${TARGET_RATIO}x`);
  const passes = (arm) => runs.filter((run) => run.arm === arm && run.passed).length;
  if (passes('bossy') < passes('bare')) failures.push(`bossy passes ${passes('bossy')} runs against ${passes('bare')} bare`);
  if (stopReason) failures.push(`stopped early, so the result is incomplete: ${stopReason}`);
  const header = `Start: ${unique(metas.map((meta) => meta.startModel))}, bare, control and bossy at ${unique(metas.map((meta) => meta.effort))}. ${bases.length} cases, ${unique(metas.map((meta) => meta.runs))} runs per task, ${unique(metas.map((meta) => meta.date))}, claude ${unique(metas.map((meta) => meta.claudeVersion))}`;
  const verdict = failures.length === 0 ? ['MET'] : ['NOT MET', ...failures];
  console.log(header);
  console.log(plainTable(rows, columns));
  console.log('');
  for (const line of [...lines, ...verdict]) console.log(line);
  if (markdown) {
    fs.writeFileSync(markdown, `${header}\n\n${markdownTable(rows, columns)}\n\n${lines.join('\n\n')}\n\n${[verdict[0], ...failures.map((line) => `- ${line}`)].join('\n\n')}\n`);
    console.log(`wrote ${markdown}`);
  }
  if (failures.length > 0) process.exitCode = 1;
}

function printReport(argv) {
  const { files, markdown } = parseReportArgs(argv);
  const { runs: allRuns, metas } = readUsage(files);
  if (metas.some((meta) => meta.arm === 'interleaved')) return printInterleavedReport(allRuns, metas, markdown);
  if (metas.some((meta) => meta.arm === 'leads')) return printLeadsReport(allRuns, metas, markdown);
  const treated = metas.map((meta) => [...meta.arms].find((arm) => arm !== 'bare')).filter(Boolean).at(-1) ?? 'bossy';
  const runs = allRuns.filter((run) => run.arm === 'bare' || run.arm === treated);
  const unknownCases = checkCaseHashes(metas);
  const unknownLine = unknownCases.length === 0 ? null : `Case versions unknown (no hash in the usage file): ${unknownCases.join(', ')}`;
  const columns = columnsOf(treated);
  const pairs = sides(runs, metas.flatMap((meta) => (Array.isArray(meta.cases) ? meta.cases : [])), treated);
  const capStopped = metas.some((meta) => meta.evalStatus === 2);
  const stopped = capStopped ? ': cost cap stopped the run' : '';
  const failures = [];
  const rows = [];
  const complete = [];
  const armsPresent = [...new Set(runs.map((run) => run.arm))];
  const onlyArm = armsPresent.length === 1 ? armsPresent[0] : null;
  const covered = [];

  for (const { base, bare, bossy } of pairs) {
    if (onlyArm) {
      const own = onlyArm === 'bare' ? bare : bossy;
      if (own.length > 0) covered.push(own);
      const passed = `${own.filter((run) => run.passed).length} of ${own.length}`;
      rows.push([base, 'no runs', 'no runs', 'no runs', 'no runs', onlyArm === 'bare' ? passed : 'no runs', onlyArm === 'bare' ? 'no runs' : passed, 'no runs']);
      continue;
    }
    if (bare.length === 0) failures.push(`${base}: no bare runs (case ${base})${stopped}`);
    if (bossy.length === 0) failures.push(`${base}: no ${treated} runs (case ${treated === 'passive' ? base : base + SUFFIX})${stopped}`);
    if (bare.length === 0 || bossy.length === 0) {
      rows.push([base, ...columns.slice(1).map(() => 'no runs')]);
      continue;
    }
    const passes = passCounts(bare, bossy);
    const reply = Math.max(0, ...bossy.map((run) => run.maxReplyTokens));
    rows.push(row(base, means(bare), means(bossy), passes, reply));
    complete.push({ base, bare, bossy, passes, reply });
    if (passes.bossy * passes.bareRuns < passes.bare * passes.bossyRuns) {
      failures.push(`${base}: ${treated} passes ${passes.bossy} of ${passes.bossyRuns} against ${passes.bare} of ${passes.bareRuns} bare`);
    }
  }

  if (onlyArm) {
    const missing = onlyArm === 'bare' ? treated : 'bare';
    failures.push(`no ${missing} runs in these files: pair them with a ${missing} usage.json`);
  }

  if (complete.length > 0) {
    const pooled = (key, side) => sum(complete.map((entry) => means(entry[side])[key]));
    const pooledMeans = (side) => ({ tokens: pooled('tokens', side), senior: pooled('senior', side), seconds: pooled('seconds', side), cost: pooled('cost', side) });
    const bare = pooledMeans('bare');
    const bossy = pooledMeans('bossy');
    const passes = {
      bare: sum(complete.map((entry) => entry.passes.bare)),
      bareRuns: sum(complete.map((entry) => entry.passes.bareRuns)),
      bossy: sum(complete.map((entry) => entry.passes.bossy)),
      bossyRuns: sum(complete.map((entry) => entry.passes.bossyRuns))
    };
    const reply = Math.max(...complete.map((entry) => entry.reply));
    rows.push(row('pooled', bare, bossy, passes, reply));
    const costSaved = savedPercent(bare.cost, bossy.cost);
    if (costSaved === undefined) failures.push('pooled cost saved: no data');
    else if (treated === 'bossy' && (costSaved === null || costSaved < MIN_COST_SAVED)) failures.push(`pooled cost saved is ${costSaved ?? 'n/a'}%, below ${MIN_COST_SAVED}%`);
    for (const [key, label] of [['tokens', 'tokens'], ['senior', 'senior tokens'], ['seconds', 'time']]) {
      if (savedPercent(bare[key], bossy[key]) === undefined) failures.push(`pooled ${label} saved: no data`);
    }
    if (treated === 'bossy' && reply > MAX_REPLY_TOKENS) failures.push(`largest worker reply is ${reply} tokens, above ${MAX_REPLY_TOKENS}`);
  }

  const startOf = (arm) => {
    const own = metas.filter((meta) => meta.arms.has(arm));
    return own.length === 0 ? null : `${unique(own.map((meta) => meta.startModel))} ${unique(own.map((meta) => meta.effort))}`;
  };
  const [bareStart, bossyStart] = [startOf('bare'), startOf(treated)];
  const start = onlyArm
    ? `${startOf(onlyArm)} in the ${onlyArm} arm only.`
    : bareStart !== null && bossyStart !== null && bareStart !== bossyStart
    ? `bare ${bareStart}, ${treated} ${bossyStart}.`
    : `${unique(metas.map((meta) => meta.startModel))} ${unique(metas.map((meta) => meta.effort))} in both arms.`;
  let perPassingRun = null;
  if (complete.length > 0) {
    const percent = savedPercent(costPerPassingRun(complete.flatMap((entry) => entry.bare)), costPerPassingRun(complete.flatMap((entry) => entry.bossy)));
    perPassingRun = typeof percent === 'number' ? `Cost per passing run: ${treated} ${Math.abs(percent)}% ${percent < 0 ? 'more' : 'less'} than bare` : 'Cost per passing run: no data';
  }
  const sideLengths = onlyArm ? covered.map((own) => own.length) : complete.flatMap((entry) => [entry.bare.length, entry.bossy.length]);
  const runsPerArm = [...new Set(sideLengths)].sort((a, b) => a - b).join(', ');
  const [bareRuns, bossyRuns] = ['bare', 'bossy'].map((arm) => [...new Set(complete.map((entry) => entry[arm].length))]);
  const runsText = bareRuns.length === 1 && bossyRuns.length === 1 && bareRuns[0] !== bossyRuns[0] ? `bare ${bareRuns[0]}, ${treated} ${bossyRuns[0]} runs per case` : `${runsPerArm} runs per arm`;
  const leads = onlyArm ? covered.flat() : complete.flatMap((entry) => entry.bossy);
  const header = [
    `Start: ${start}`,
    ...(onlyArm === 'bare' || treated === 'passive' ? [] : [`bossy lead: ${unique(leads.map((run) => run.leadModel))}.`]),
    `${onlyArm ? covered.length : complete.length} cases, ${runsText}, ${unique(metas.map((meta) => meta.date))}, claude ${unique(metas.map((meta) => meta.claudeVersion))}`
  ].join(' ');
  const verdict = failures.length === 0 ? ['MET'] : ['NOT MET', ...failures];

  console.log(header);
  const callColumns = ['Case', 'Agent calls bare', `Agent calls ${treated}`, 'Script calls bare', `Script calls ${treated}`];
  const callRows = pairs.map(({ base, bare, bossy }) => [base, ...['agentCalls', 'bossyScriptCalls'].flatMap((key) => [callCell(bare, key), callCell(bossy, key)])]);
  const ratios = complete.length > 0 ? ratioRows(complete) : null;
  const lineColumns = ['Case', 'Lines bare', `Lines ${treated}`];
  const lineRows = pairs.map(({ base, bare, bossy }) => [base, lineCell(bare), lineCell(bossy)]);
  const handOffRows = pairs.some(({ bossy }) => bossy.some((run) => run.handOff)) ? pairs.map(({ base, bossy }) => [base, handOffCell(bossy)]) : null;
  console.log(plainTable(rows, columns));
  if (perPassingRun) console.log(`\n${perPassingRun}`);
  if (unknownLine) console.log(`\n${unknownLine}`);
  if (ratios) console.log(`\n${ratioTitle(treated)}\n${plainTable(ratios, RATIO_COLUMNS)}\n`);
  console.log(`${LINE_TITLE}\n${plainTable(lineRows, lineColumns)}\n`);
  console.log(`${CALL_TITLE}\n${plainTable(callRows, callColumns)}\n`);
  if (handOffRows) console.log(`${HAND_OFF_TITLE}\n${plainTable(handOffRows, HAND_OFF_COLUMNS)}\n`);
  for (const line of verdict) console.log(line);

  if (markdown) {
    fs.writeFileSync(markdown, `${header}\n\n${markdownTable(rows, columns)}\n\n${perPassingRun ? `${perPassingRun}\n\n` : ''}${unknownLine ? `${unknownLine}\n\n` : ''}${ratios ? `${ratioTitle(treated)}\n\n${markdownTable(ratios, RATIO_COLUMNS)}\n\n` : ''}${LINE_TITLE}\n\n${markdownTable(lineRows, lineColumns)}\n\n${CALL_TITLE}\n\n${markdownTable(callRows, callColumns)}\n\n${handOffRows ? `${HAND_OFF_TITLE}\n\n${markdownTable(handOffRows, HAND_OFF_COLUMNS)}\n\n` : ''}${[verdict[0], ...failures.map((line) => `- ${line}`)].join('\n\n')}\n`);
    console.log(`wrote ${markdown}`);
  }

  if (failures.length > 0) process.exitCode = 1;
}

function parseCompareArgs(argv) {
  const lists = { '--base': [], '--candidate': [], '--cleared': [] };
  const single = { '--arm': 'bossy', '--markdown': null };
  let current = null;
  for (const argument of argv) {
    if (Object.hasOwn(lists, argument) || Object.hasOwn(single, argument)) {
      current = argument;
      if (Object.hasOwn(single, argument)) single[argument] = undefined;
    } else if (argument.startsWith('--')) fail(`unknown option ${argument}\n${COMPARE_USAGE}`);
    else if (current === null) fail(COMPARE_USAGE);
    else if (Object.hasOwn(lists, current)) lists[current].push(argument);
    else if (single[current] === undefined) single[current] = argument;
    else fail(`${current} takes one value\n${COMPARE_USAGE}`);
  }
  if (Object.values(single).includes(undefined)) fail(COMPARE_USAGE);
  if (lists['--base'].length === 0 || lists['--candidate'].length === 0) fail(COMPARE_USAGE);
  if (!['bossy', 'passive', 'bare'].includes(single['--arm'])) fail(`--arm must be bossy, passive or bare\n${COMPARE_USAGE}`);
  return { base: lists['--base'], candidate: lists['--candidate'], cleared: lists['--cleared'], arm: single['--arm'], markdown: single['--markdown'] };
}

const money = (value) => (present(value) ? value.toFixed(4) : 'no data');
const intervalText = (ratios) => {
  if (ratios.length === 0) return 'no data';
  const [low, high] = bootstrapInterval(ratios);
  return `${geometricMean(ratios).toFixed(2)}x [${low.toFixed(2)}, ${high.toFixed(2)}] n=${ratios.length}`;
};
const perPassing = (runs) => {
  const passing = runs.filter((entry) => entry.passed).length;
  const total = sum(runs.map((entry) => entry.costUsd));
  return passing === 0 || total === null ? null : total / passing;
};
const MIN_DECISIVE = 6;

function printCompare(argv) {
  const { base, candidate, cleared, arm, markdown } = parseCompareArgs(argv);
  const read = (files) => {
    const { runs, metas } = readUsage(files);
    return { runs: runs.filter((entry) => entry.arm === arm), metas };
  };
  const [baseSide, candidateSide] = [read(base), read(candidate)];
  const unknownCases = checkCaseHashes([...baseSide.metas, ...candidateSide.metas]);
  const caseNames = (own) => [...new Set(own.runs.map((entry) => entry.case))];
  const [baseCases, candidateCases] = [caseNames(baseSide), caseNames(candidateSide)];
  if (baseSide.runs.length === 0 || candidateSide.runs.length === 0) fail(`no ${arm} runs on the ${baseSide.runs.length === 0 ? 'base' : 'candidate'} side`);
  const lacking = [...baseCases.filter((name) => !candidateCases.includes(name)).map((name) => `${name} (not in the candidate)`), ...candidateCases.filter((name) => !baseCases.includes(name)).map((name) => `${name} (not in the base)`)];
  if (lacking.length > 0) fail(`the sides do not hold the same cases: ${lacking.join(', ')}`);
  const names = [...baseCases].sort();
  const notCases = cleared.filter((name) => !names.includes(name));
  if (notCases.length > 0) fail(`--cleared names no case: ${notCases.join(', ')}`);

  const cases = names.map((name) => {
    const [own, other] = [baseSide.runs.filter((entry) => entry.case === name), candidateSide.runs.filter((entry) => entry.case === name)];
    const [basePasses, candidatePasses] = [own.filter((entry) => entry.passed).length, other.filter((entry) => entry.passed).length];
    return { name, base: own, candidate: other, basePasses, candidatePasses, smaller: candidatePasses * own.length < basePasses * other.length, cleared: cleared.includes(name) };
  });
  const ratioOf = (read) => {
    const ratios = [];
    const left = [];
    for (const entry of cases) {
      const [one, two] = [read(entry.base), read(entry.candidate)];
      if (present(one) && present(two) && one > 0 && two > 0) ratios.push(two / one);
      else left.push(entry.name);
    }
    return { ratios, left };
  };
  const perRun = (own) => mean(own.map((entry) => entry.costUsd));
  const passing = ratioOf(perPassing);
  const running = ratioOf(perRun);

  const decisive = cases.filter((entry) => {
    const [one, two] = [perPassing(entry.base), perPassing(entry.candidate)];
    return entry.basePasses > 0 && entry.candidatePasses > 0 && present(one) && present(two) && one !== two;
  });
  const candidateWins = decisive.filter((entry) => perPassing(entry.candidate) < perPassing(entry.base)).length;
  const baseWins = decisive.length - candidateWins;
  const p = signTest(candidateWins, baseWins);
  const signCounts = decisive.length >= MIN_DECISIVE && p < 0.05;
  const [low, high] = passing.ratios.length === 0 ? [null, null] : bootstrapInterval(passing.ratios);

  const worseCases = cases.filter((entry) => entry.smaller && !entry.cleared).map((entry) => entry.name);
  const reasons = [];
  if (worseCases.length > 0) reasons.push(`worse cases: ${worseCases.join(', ')}`);
  if (low !== null && low > 1) reasons.push('the interval lies wholly above 1');
  if (signCounts && baseWins > candidateWins) reasons.push('the sign test favours the base');
  const verdict = reasons.length > 0
    ? `VERDICT: WORSE (${reasons.join('; ')})`
    : (high !== null && high < 1) || (signCounts && candidateWins > baseWins)
    ? 'VERDICT: BEATS'
    : 'VERDICT: NOT WORSE';

  const versions = (own) => unique(own.metas.map((meta) => `claude ${meta.claudeVersion}, ${meta.date}`));
  const header = `Compare ${arm} arm, base: ${base.length} file(s), ${versions(baseSide)}; candidate: ${candidate.length} file(s), ${versions(candidateSide)}`;
  const caseColumns = ['Case', 'Base passes', 'Candidate passes', 'Base cost per run', 'Candidate cost per run', ''];
  const caseRows = cases.map((entry) => [entry.name, `${entry.basePasses} of ${entry.base.length}`, `${entry.candidatePasses} of ${entry.candidate.length}`, money(perRun(entry.base)), money(perRun(entry.candidate)), entry.cleared ? 'cleared' : entry.smaller ? 'worse' : '']);
  const sideColumns = ['Side', 'Runs', 'Passes', 'Cost per run', 'Cost per passing run'];
  const sideRow = (label, own) => [label, String(own.length), String(own.filter((entry) => entry.passed).length), money(perRun(own)), money(perPassing(own))];
  const sideRows = [sideRow('base', baseSide.runs), sideRow('candidate', candidateSide.runs)];
  const lines = [
    `Cost per passing run, candidate / base: ${intervalText(passing.ratios)} (95% bootstrap over cases, seed 1, ${BOOTSTRAPS} resamples)`,
    ...(passing.left.length > 0 ? [`Left out of the cost per passing run ratio (no pass on a side): ${passing.left.join(', ')}`] : []),
    `Cost per run, candidate / base: ${intervalText(running.ratios)}`,
    ...(running.left.length > 0 ? [`Left out of the cost per run ratio (no cost data): ${running.left.join(', ')}`] : []),
    `Sign test on cost per passing run: candidate wins ${candidateWins}, base wins ${baseWins}, ${decisive.length} decisive cases${decisive.length < MIN_DECISIVE ? ` (counts from ${MIN_DECISIVE})` : ''}, p = ${Number(p.toPrecision(3))}`,
    ...(unknownCases.length > 0 ? [`Case versions unknown (no hash in the usage file): ${unknownCases.join(', ')}`] : [])
  ];
  console.log(header);
  console.log(plainTable(caseRows, caseColumns));
  console.log(`\n${plainTable(sideRows, sideColumns)}\n`);
  for (const line of lines) console.log(line);
  if (markdown) {
    fs.writeFileSync(markdown, `${header}\n\n${markdownTable(caseRows, caseColumns)}\n\n${markdownTable(sideRows, sideColumns)}\n\n${lines.join('\n\n')}\n\n${verdict}\n`);
    console.log(`wrote ${markdown}`);
  }
  console.log(verdict);
}

function yamlScalar(value) {
  const text = (value ?? '').trim();
  if (text.startsWith("'")) return text.slice(1, -1).replaceAll("''", "'");
  if (text.startsWith('"')) return JSON.parse(text);
  return text;
}

function readGraders(caseDir) {
  const folder = path.join(caseDir, 'graders');
  if (fs.existsSync(path.join(caseDir, 'hidden'))) fail(`${path.basename(caseDir)} has hidden tests, which regrade cannot run`);
  return fs.readdirSync(folder).sort().map((name) => {
    const block = /^---\n([\s\S]*?)\n---/.exec(fs.readFileSync(path.join(folder, name), 'utf8'))?.[1] ?? '';
    const fields = Object.fromEntries(block.split('\n').map((line) => /^([a-z_]+):\s*(.*)$/.exec(line)).filter(Boolean).map((match) => [match[1], match[2]]));
    if (fields.type !== 'regex') fail(`${path.basename(caseDir)}/graders/${name} is type ${fields.type ?? 'unknown'}, and regrade runs only regex graders`);
    const file = /path:\s*([^\s,}]+)/.exec(fields.target ?? '')?.[1];
    if (fields.target !== 'trace' && !file) fail(`${path.basename(caseDir)}/graders/${name} targets neither the trace nor a file`);
    return { file: fields.target === 'trace' ? null : file, pattern: new RegExp(yamlScalar(fields.pattern)), absent: fields.match === 'not_contains' };
  });
}

function regradeRun(caseDir, stem) {
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'regrade-'));
  try {
    const scaffold = spawnSync('bash', [path.join(caseDir, 'scaffold.sh')], { cwd: workspace, encoding: 'utf8' });
    if (scaffold.status !== 0) fail(`scaffold of ${path.basename(caseDir)} failed: ${scaffold.stderr}`);
    if (fs.statSync(`${stem}.diff`).size > 0) {
      const applied = spawnSync('git', ['apply', '--whitespace=nowarn', `${stem}.diff`], { cwd: workspace, encoding: 'utf8' });
      if (applied.status !== 0) fail(`cannot apply ${stem}.diff: ${applied.stderr}`);
    }
    const trace = fs.readFileSync(`${stem}.jsonl`, 'utf8');
    const graders = readGraders(caseDir);
    const passing = graders.filter(({ file, pattern, absent }) => {
      const target = file === null ? trace : fs.existsSync(path.join(workspace, file)) ? fs.readFileSync(path.join(workspace, file), 'utf8') : null;
      const found = target !== null && pattern.test(target);
      return absent ? !found : found;
    }).length;
    return { passed: passing === graders.length, score: passing / graders.length };
  } finally {
    fs.rmSync(workspace, { recursive: true, force: true });
  }
}

function regrade(argv) {
  const [source, ...rest] = argv;
  const options = { '--out': null, '--eval-dir': 'evals-cost' };
  for (let index = 0; index < rest.length; index += 2) {
    if (!Object.hasOwn(options, rest[index]) || rest[index + 1] === undefined) fail(REGRADE_USAGE);
    options[rest[index]] = rest[index + 1];
  }
  if (!source || !options['--out']) fail(REGRADE_USAGE);
  const tracesDir = path.join(source, 'traces');
  const { meta, runs } = JSON.parse(fs.readFileSync(path.join(source, 'usage.json'), 'utf8'));
  const counts = {};
  const numbered = runs.map((entry) => {
    counts[entry.case] = (counts[entry.case] ?? 0) + 1;
    return { entry, stem: `${entry.case}-${counts[entry.case]}` };
  });
  const failedStems = numbered.filter(({ entry }) => entry.passed !== true).map(({ stem }) => stem).sort();
  const traceStems = (fs.existsSync(tracesDir) ? fs.readdirSync(tracesDir) : []).filter((name) => name.endsWith('.jsonl')).map((name) => name.slice(0, -'.jsonl'.length)).sort();
  const unmatched = [...failedStems.filter((stem) => !traceStems.includes(stem)).map((stem) => `${stem} (failed, no trace)`), ...traceStems.filter((stem) => !failedStems.includes(stem)).map((stem) => `${stem} (trace, no failed run)`)];
  if (unmatched.length > 0) fail(`failed runs do not match the trace files: ${unmatched.join(', ')}`);
  const evalDir = options['--eval-dir'];
  const regraded = numbered.filter(({ entry }) => entry.arm === 'bare').map(({ entry, stem }) => (entry.passed === true ? entry : { ...entry, ...regradeRun(path.resolve(evalDir, entry.case), path.join(tracesDir, stem)) }));
  const cases = Array.isArray(meta.cases) ? meta.cases : [...new Set(regraded.map((entry) => entry.case))];
  const caseHashes = Object.fromEntries(cases.map((name) => [name, caseHash(evalDir, name)]));
  fs.writeFileSync(options['--out'], `${JSON.stringify({ meta: { ...meta, caseHashes, regradedFrom: path.basename(path.resolve(source)) }, runs: regraded }, null, 2)}\n`);
  const passed = regraded.filter((entry) => entry.passed === true).length;
  console.log(`wrote ${options['--out']}: ${passed} of ${regraded.length} bare runs pass`);
}

const [command, ...rest] = process.argv.slice(2);
if (command === 'report') {
  printReport(rest);
} else if (command === 'regrade') {
  regrade(rest);
} else if (command === 'compare') {
  printCompare(rest);
} else {
  const sub = command === 'run' ? rest : process.argv.slice(2);
  const options = parseArgs(sub);
  const isGrouped = GROUPED_ARMS.has(options.arm);
  const cases = isGrouped ? delegateCases(options) : findCases(options);
  if (options.yes && !options.dryRun) await (isGrouped ? runGrouped(options, cases) : runBench(options));
  else if (options.arm === 'leads') printLeadsPlan(options, cases);
  else if (options.arm === 'interleaved') printInterleavedPlan(options, cases);
  else printPlan(options, cases);
}
