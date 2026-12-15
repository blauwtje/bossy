import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { LADDER } from '../scripts/lib/route-table.mjs';

const BUILD = 'Build a task, or write a skill, agent or doc';
const HARD = 'Build a hard script or hook';
const CHECK = 'Check the finished work';
const FIND = 'Find a file or a fact';
const READ = 'Read and summarise many files';
const WEB = 'Answer from the web or docs';
const DIAGNOSE = 'Diagnose an unknown failure';
const CRITICAL = 'Diagnose at a critical boundary or decide an architecture';
const SECURITY = 'Find security vulnerabilities';
const JUDGMENT_FLOOR = 'opus/medium';
const NO_JUDGMENT = ['--judgment', 'no', '--proof', 'full'];
const JUDGMENT = ['--judgment', 'yes'];
const REPLY = '**Reply:** /tmp/x/task.md, at most 2,000 tokens.';

const day = (daysAgo = 0) => new Date(Date.now() - daysAgo * 86400000).toISOString().slice(0, 10);
const runs = (count, fields) => Array.from({ length: count }, () => fields);
const old = (pair, outcome, count, more = {}) => runs(count, { kind: BUILD, domain: 'frontend', band: 2, model: pair.split('/')[0], effort: pair.split('/')[1], outcome, ...more });
const traced = (pair, outcome, count, more = {}) => old(pair, outcome, count, { judgment: 'no', proof: 'full', ...more });

const REAL_LOG_SHAPE_WITHOUT_TRAITS = [
  ...old('haiku/low', 'pass', 10, { domain: 'backend', band: 1 }),
  ...old('haiku/medium', 'pass', 6, { band: 2 }),
  ...old('haiku/high', 'pass', 2, { band: 2 }),
  ...old('haiku/low', 'pass', 4, { band: 3 }),
  ...old('sonnet/high', 'pass', 13, { band: 2 }),
  ...old('sonnet/high', 'model-fail', 1, { band: 2 }),
  ...old('opus/high', 'pass', 8, { band: 2 })
];

const OLD_RESEARCH_OR_BUILD = 'Answer from the web or docs, or build a clear task';
const OLD_HARDER = 'Build a harder or longer task';
const OLD_DIAGNOSE_OR_ARCHITECTURE = 'Diagnose an unknown failure or decide an architecture';
const CRITIQUE = REPLY + ' Goal: critique every frontend page and improve it.';
const critique = (more) => ({ subagent_type: 'bossy:builder', description: 'Critique pages', prompt: CRITIQUE, ...more });
const designPlan = (task) => '### Task ' + task + ': redesign the export dialog so it matches the brand\nDepends on: none | Files: src/export.tsx | Proof: npx playwright test export | Model: sonnet high\n';
const correctedLaunch = { subagent_type: 'bossy:builder', model: 'sonnet', effort: 'high', description: 'Build cards', prompt: REPLY + ' Build the cards. Proof: npm test' };

const words = (domain, ...traits) => [BUILD, domain, ...traits];

export const SCENARIOS = [
  ...[0, 1, 2, 3].map((band) => ({ id: 'P0' + (band + 1), axis: 'example', what: 'critique + improve frontend pages, band ' + band + ', real-like memory', log: REAL_LOG_SHAPE_WITHOUT_TRAITS, pick: [BUILD, 'frontend', band, ...JUDGMENT], atLeast: JUDGMENT_FLOOR })),
  { id: 'P05', axis: 'missing input', what: 'the example as an old call without traits', log: REAL_LOG_SHAPE_WITHOUT_TRAITS, pick: [BUILD, 'frontend', 2], atLeast: JUDGMENT_FLOOR },
  { id: 'P06', axis: 'polluted memory', what: 'judgment work with haiku passes that a partial proof could not judge', log: traced('haiku/low', 'pass', 5, { judgment: 'yes', proof: 'partial' }), pick: [BUILD, 'frontend', 2, ...JUDGMENT], atLeast: JUDGMENT_FLOOR },
  { id: 'P07', axis: 'kind', what: 'fully specified build with a full proof, empty memory', log: [], pick: [BUILD, 'frontend', 2, ...NO_JUDGMENT], exactly: 'sonnet/high' },
  { id: 'P08', axis: 'kind', what: 'build with full proof and many haiku passes: never below sonnet', log: traced('haiku/low', 'pass', 6), pick: [BUILD, 'frontend', 2, ...NO_JUDGMENT], exactly: 'sonnet/medium' },
  { id: 'P09', axis: 'kind', what: 'build with good sonnet/medium: no exploring below the floor', log: traced('sonnet/medium', 'pass', 3), pick: [BUILD, 'frontend', 2, ...NO_JUDGMENT], exactly: 'sonnet/medium' },
  { id: 'P10', axis: 'proof', what: 'a partial proof leaves quality unmeasured, so sonnet is not allowed', log: traced('sonnet/medium', 'pass', 4, { proof: 'partial' }), pick: [BUILD, 'frontend', 2, '--judgment', 'no', '--proof', 'partial'], atLeast: JUDGMENT_FLOOR },
  { id: 'P11', axis: 'old memory', what: 'old entries without traits teach nothing downward', log: old('haiku/low', 'pass', 10), pick: [BUILD, 'frontend', 2, ...NO_JUDGMENT], exactly: 'sonnet/high' },
  { id: 'P12', axis: 'old memory', what: 'old model-fails still push upward', log: old('sonnet/high', 'model-fail', 2), pick: [BUILD, 'frontend', 2, ...NO_JUDGMENT], exactly: 'opus/medium' },
  { id: 'P13', axis: 'escalation', what: 'two model-fails at sonnet/medium move up', log: traced('sonnet/medium', 'model-fail', 2), pick: [BUILD, 'frontend', 2, ...NO_JUDGMENT], exactly: 'sonnet/high' },
  { id: 'P14', axis: 'band', what: 'band 3 holds an unknown solution, so it is design even if the caller says no', log: traced('sonnet/medium', 'pass', 3, { band: 3 }), pick: [BUILD, 'frontend', 3, ...NO_JUDGMENT], atLeast: JUDGMENT_FLOOR },
  { id: 'P15', axis: 'proof', what: 'build with no automated proof, empty memory', log: [], pick: [BUILD, 'backend', 1, '--judgment', 'no', '--proof', 'none'], atLeast: JUDGMENT_FLOOR },
  { id: 'P16', axis: 'kind', what: 'checking never drops below opus', log: traced('haiku/low', 'pass', 5, { kind: CHECK }), pick: [CHECK, 'frontend', 2], exactly: 'opus/medium' },
  { id: 'P17', axis: 'contradiction', what: 'checking flagged judgment no is still judgment', log: [], pick: [CHECK, 'frontend', 2, '--judgment', 'no'], atLeast: JUDGMENT_FLOOR },
  { id: 'P18', axis: 'kind', what: 'finding a fact may still learn down to haiku/low', log: traced('haiku/medium', 'pass', 2, { kind: FIND }), pick: [FIND, 'frontend', 2, '--judgment', 'no', '--proof', 'full'], exactly: 'haiku/low' },
  { id: 'P19', axis: 'kind', what: 'finding a fact without traits keeps its cheap default', log: [], pick: [FIND, 'other', 1], exactly: 'haiku/medium' },
  { id: 'P20', axis: 'kind', what: 'summarising many files while judging their design', log: [], pick: [READ, 'frontend', 1, ...JUDGMENT], atLeast: JUDGMENT_FLOOR },
  { id: 'P21', axis: 'kind', what: 'web answer that recommends an architecture', log: [], pick: [WEB, 'backend', 1, ...JUDGMENT], atLeast: JUDGMENT_FLOOR },
  { id: 'P22', axis: 'kind', what: 'hard script with proven opus/medium', log: traced('opus/medium', 'pass', 3, { kind: HARD }), pick: [HARD, 'backend', 2, '--proof', 'full'], exactly: 'opus/medium' },
  { id: 'P23', axis: 'kind', what: 'hard script never drops to haiku', log: traced('haiku/low', 'pass', 5, { kind: HARD }), pick: [HARD, 'backend', 2], atLeast: JUDGMENT_FLOOR },
  { id: 'P24', axis: 'kind', what: 'critical boundary or architecture stays opus/high', log: traced('sonnet/high', 'pass', 3, { kind: CRITICAL }), pick: [CRITICAL, 'security', 2], exactly: 'opus/high' },
  { id: 'P25', axis: 'kind', what: 'unknown failure starts on sonnet/high, escalates to opus after one fail', log: [], pick: [DIAGNOSE, 'backend', 2], exactly: 'sonnet/high' },
  { id: 'P26', axis: 'kind', what: 'security review stays opus/high', log: traced('haiku/low', 'pass', 5, { kind: SECURITY, domain: 'security' }), pick: [SECURITY, 'security', 2], exactly: 'opus/high' },
  { id: 'P27', axis: 'cost of error', what: 'a security build is costly to get wrong, tests rarely prove a hole is absent', log: traced('sonnet/medium', 'pass', 3, { domain: 'security' }), pick: [BUILD, 'security', 2, ...NO_JUDGMENT], atLeast: JUDGMENT_FLOOR },
  { id: 'P28', axis: 'cost of error', what: 'a data build is costly to get wrong, tests rarely prove no data is lost', log: traced('sonnet/medium', 'pass', 3, { domain: 'data' }), pick: [BUILD, 'data', 2, ...NO_JUDGMENT], atLeast: JUDGMENT_FLOOR },
  { id: 'P29', axis: 'unknown work', what: 'a kind no table names routes as judgment work', log: [], pick: ['Critique the UI', 'frontend', 1], atLeast: JUDGMENT_FLOOR },
  { id: 'P30', axis: 'unknown work', what: 'an unknown domain routes like the costliest domain', log: traced('sonnet/medium', 'pass', 3, { domain: 'mobile' }), pick: [BUILD, 'mobile', 2, ...NO_JUDGMENT], atLeast: JUDGMENT_FLOOR },
  { id: 'P31', axis: 'missing input', what: 'a missing band counts as band 3', log: [], pick: [BUILD, 'frontend', '', ...NO_JUDGMENT], atLeast: JUDGMENT_FLOOR },
  { id: 'P32', axis: 'missing input', what: 'an unclear judgment value counts as yes', log: [], pick: [BUILD, 'frontend', 1, '--judgment', 'maybe', '--proof', 'full'], atLeast: JUDGMENT_FLOOR },
  { id: 'P33', axis: 'corrupt memory', what: 'cut-off and non-entry lines are skipped', log: [...traced('sonnet/medium', 'pass', 2), '{"date":"2026-1', 'null', '42'], pick: [BUILD, 'frontend', 2, ...NO_JUDGMENT], exactly: 'sonnet/medium' },
  { id: 'P34', axis: 'new model', what: 'entries of an unknown model family are skipped', log: [...traced('gpt-6/low', 'pass', 3), ...traced('gemini/low', 'pass', 3)], pick: [BUILD, 'frontend', 2, ...NO_JUDGMENT], exactly: 'sonnet/high' },
  { id: 'P35', axis: 'user correction', what: 'a recent user floor lifts the pick above learned sonnet passes', log: [...traced('sonnet/medium', 'pass', 3, { band: 1 }), { kind: BUILD, domain: 'frontend', judgment: 'no', model: 'opus', outcome: 'user-floor', cause: 'user said use opus' }], pick: [BUILD, 'frontend', 1, ...NO_JUDGMENT], atLeast: JUDGMENT_FLOOR },
  { id: 'P36', axis: 'user correction', what: 'a user floor older than 90 days is ignored', log: [...traced('sonnet/medium', 'pass', 3, { band: 1 }), { daysAgo: 100, kind: BUILD, domain: 'frontend', judgment: 'no', model: 'opus', outcome: 'user-floor', cause: 'old' }], pick: [BUILD, 'frontend', 1, ...NO_JUDGMENT], exactly: 'sonnet/medium' },
  { id: 'P37', axis: 'user correction', what: 'a user floor for another domain does not apply', log: [...traced('sonnet/medium', 'pass', 3, { band: 1 }), { kind: BUILD, domain: 'backend', judgment: 'no', model: 'opus', outcome: 'user-floor', cause: 'other domain' }], pick: [BUILD, 'frontend', 1, ...NO_JUDGMENT], exactly: 'sonnet/medium' },
  { id: 'P38', axis: 'escalation', what: 'judgment work escalates inside opus after two model-fails', log: traced('opus/medium', 'model-fail', 2, { judgment: 'yes' }), pick: [BUILD, 'frontend', 2, ...JUDGMENT], exactly: 'opus/high' },

  { id: 'G01', axis: 'example', what: 'bossy builder on haiku critiques pages', call: { subagent_type: 'bossy:builder', model: 'haiku', effort: 'low', description: 'Critique frontend pages', prompt: REPLY + ' Goal: critique every frontend page with /studio:critique and improve what it finds.' }, guard: 'deny' },
  { id: 'G02', axis: 'plan task', what: 'sonnet builds a plan task with a proof', call: { subagent_type: 'bossy:builder', model: 'sonnet', effort: 'high', description: 'Build task 1', prompt: REPLY + ' Build task 1 of the plan docs/specs/export.md. Proof: npm test' }, guard: 'allow' },
  { id: 'G03', axis: 'other skill', what: 'a general-purpose agent on sonnet runs a plugin critique command', call: { subagent_type: 'general-purpose', model: 'sonnet', description: 'Critique all pages', prompt: 'Run /studio:critique on every page under src/pages and fix the issues it reports.' }, guard: 'advise' },
  { id: 'G04', axis: 'frontmatter default', what: 'another plugin agent without a model is not denied', call: { subagent_type: 'studio:finish-reviewer', description: 'Finish review', prompt: 'Review the finished page.' }, guard: 'not deny' },
  { id: 'G05', axis: 'kind', what: 'a sonnet checker reviews for correctness (real, 2026-12-12)', call: { subagent_type: 'bossy:checker', model: 'sonnet', effort: 'medium', description: 'Review text-growth for correctness', prompt: REPLY + ' Review the text-growth check for correctness.' }, guard: 'deny' },
  { id: 'G06', axis: 'kind', what: 'an opus builder critiques', call: { subagent_type: 'bossy:builder', model: 'opus', effort: 'medium', description: 'Critique frontend pages', prompt: REPLY + ' Goal: critique every frontend page and improve it.' }, guard: 'allow' },
  { id: 'G07', axis: 'kind', what: 'sonnet fixes a failing test', call: { subagent_type: 'bossy:builder', model: 'sonnet', effort: 'high', description: 'Fix cart test', prompt: REPLY + ' Goal: make the failing test in src/cart.test.js pass. Proof: npm test' }, guard: 'allow' },
  { id: 'G08', axis: 'kind', what: 'haiku finds callers', call: { subagent_type: 'bossy:researcher', model: 'haiku', effort: 'medium', description: 'Find formatPrice callers', prompt: REPLY + ' Find the files that call formatPrice.' }, guard: 'allow' },
  { id: 'G09', axis: 'loose word', what: 'design as a noun in a search', call: { subagent_type: 'Explore', model: 'sonnet', description: 'Find design tokens', prompt: 'Find where the design tokens are defined in this repo.' }, guard: 'allow' },
  { id: 'G10', axis: 'loose word', what: 'design inside an identifier of a rename task', call: { subagent_type: 'bossy:builder', model: 'sonnet', effort: 'high', description: 'Build task 3', prompt: REPLY + ' Build task 3: rename designSystem to theme in src/. Proof: npm test' }, guard: 'allow' },
  { id: 'G11', axis: 'kind', what: 'sonnet researcher picks an architecture', call: { subagent_type: 'bossy:researcher', model: 'sonnet', effort: 'medium', description: 'Choose sync architecture', prompt: REPLY + ' Compare these two architectures for the sync layer and recommend one.' }, guard: 'advise' },
  { id: 'G12', axis: 'planning', what: 'a Plan agent on sonnet', call: { subagent_type: 'Plan', model: 'sonnet', description: 'Plan API migration', prompt: 'Plan the migration to the new API.' }, guard: 'deny' },
  { id: 'G13', axis: 'kind', what: 'a bossy builder on haiku builds a plan task', call: { subagent_type: 'bossy:builder', model: 'haiku', effort: 'low', description: 'Build task 2', prompt: REPLY + ' Build task 2 of the plan. Proof: npm test' }, guard: 'deny' },
  { id: 'G14', axis: 'simplify', what: 'the simplify pass judges what is needless, and its proof shows only unchanged behaviour', call: { subagent_type: 'bossy:builder', model: 'sonnet', effort: 'medium', description: 'Simplify the diff', prompt: REPLY + ' Remove duplication, needless complexity and dead paths inside the diff only; rerun the verify commands.' }, guard: 'advise' },
  { id: 'G15', axis: 'frontmatter default', what: 'a bossy builder without a model critiques (frontmatter gives sonnet)', call: { subagent_type: 'bossy:builder', description: 'Critique pages', prompt: REPLY + ' Goal: critique every frontend page and improve it.' }, guard: 'advise' },
  { id: 'G16', axis: 'plan Model field', what: 'a plan task that is design work, sent on sonnet', plan: '### Task 2: redesign the dashboard cards so they match the brand\nDepends on: none | Files: src/cards.tsx | Proof: npx playwright test cards | Model: sonnet high\n', call: { subagent_type: 'bossy:builder', model: 'sonnet', effort: 'high', description: 'Build task 2', prompt: REPLY + ' Plan copy: {plan}. Build task 2. Proof: npx playwright test cards' }, guard: 'advise' },
  { id: 'G17', axis: 'retry', what: 'the build retry on opus/medium', call: { subagent_type: 'bossy:builder', model: 'opus', effort: 'medium', description: 'Retry task 2', prompt: REPLY + ' The proof failed with: expected 3 got 2. Fix it.' }, guard: 'allow' },
  { id: 'G18', axis: 'example', what: 'the real leerapp design build on haiku (2026-12-11)', call: { subagent_type: 'bossy:builder', model: 'haiku', effort: 'low', description: 'Build design', prompt: REPLY + ' **Context:** Leerapp (Electron + React + Tailwind v4). **Ontwerpskills:** lees en volg studio/SKILL.md en de tweede skill. **Goal:** een nieuw designsysteem: kleuren, typografie en tegels in de stijl van een speelse leerapp.' }, guard: 'deny' },
  { id: 'G22', axis: 'plain design word', what: 'design work on sonnet named only by the word UI', call: { subagent_type: 'general-purpose', model: 'sonnet', description: 'Polish the settings UI', prompt: 'Run the frontend plugin over the settings page UI and polish what looks off.' }, guard: 'advise' },
  { id: 'G23', axis: 'plain design word', what: 'a builder on sonnet polishes the design', call: { subagent_type: 'bossy:builder', model: 'sonnet', effort: 'high', description: 'Polish pricing page', prompt: REPLY + ' Polish the design of the pricing page. Proof: npm test' }, guard: 'advise' },
  { id: 'G24', axis: 'loose word', what: 'ui as a path segment in a build', call: { subagent_type: 'bossy:builder', model: 'sonnet', effort: 'high', description: 'Build task 4', prompt: REPLY + ' Build task 4: add a disabled state in src/components/ui/button.tsx. Proof: npm test' }, guard: 'allow' },
  { id: 'G25', axis: 'plain design word', what: 'design work named as user interface', call: { subagent_type: 'general-purpose', model: 'sonnet', description: 'Polish settings page', prompt: 'Polish the user interface of the settings page.' }, guard: 'advise' },
  { id: 'G26', axis: 'loose word', what: 'a build that cites a design doc and a UI test', call: { subagent_type: 'bossy:builder', model: 'sonnet', effort: 'high', description: 'Build task 3', prompt: REPLY + ' Build task 3 as in the design doc: fix the UI test flake. Proof: npm test' }, guard: 'allow' },
  { id: 'G19', axis: 'kind', what: 'haiku summarises logs through a general agent', call: { subagent_type: 'general-purpose', model: 'haiku', description: 'Summarise logs', prompt: 'Summarise these 30 log files into one list of errors.' }, guard: 'allow' },
  { id: 'G20', axis: 'new model', what: 'fable critiques', call: { subagent_type: 'bossy:builder', model: 'fable', effort: 'high', description: 'Critique pages', prompt: REPLY + ' Goal: critique every frontend page and improve it.' }, guard: 'allow' },
  { id: 'G21', axis: 'corrupt input', what: 'a malformed Agent call', call: null, guard: 'allow' },

  { id: 'C01', axis: 'user correction', what: 'user corrects a sonnet build to opus', steps: [{ pick: [BUILD, 'frontend', 2, ...NO_JUDGMENT] }, { launch: { subagent_type: 'bossy:builder', model: 'sonnet', effort: 'high', description: 'Build cards', prompt: REPLY + ' Build the cards. Proof: npm test' } }, { prompt: 'waarom sonnet? dit is designwerk, gebruik opus' }], pick: [BUILD, 'frontend', 2, ...NO_JUDGMENT], atLeast: JUDGMENT_FLOOR },
  { id: 'C02', axis: 'user correction', what: 'a model name with no agent launched records nothing', steps: [{ prompt: 'gebruik opus' }], pick: [BUILD, 'frontend', 2, ...NO_JUDGMENT], exactly: 'sonnet/high' },
  { id: 'C03', axis: 'user correction', what: 'asking for a weaker model sets no floor', steps: [{ pick: [BUILD, 'frontend', 2, ...NO_JUDGMENT] }, { launch: { subagent_type: 'bossy:builder', model: 'opus', effort: 'medium', description: 'Build cards', prompt: REPLY + ' Build the cards. Proof: npm test' } }, { prompt: 'doe dit maar met haiku' }], pick: [BUILD, 'frontend', 2, ...NO_JUDGMENT], exactly: 'sonnet/high' },
  { id: 'C04', axis: 'user correction', what: 'a model name that is no correction records nothing', steps: [{ pick: [BUILD, 'frontend', 2, ...NO_JUDGMENT] }, { launch: { subagent_type: 'bossy:builder', model: 'sonnet', effort: 'high', description: 'Build cards', prompt: REPLY + ' Build the cards. Proof: npm test' } }, { prompt: 'de Opus 5.5 bench is klaar, lees RESULTS.md' }], pick: [BUILD, 'frontend', 2, ...NO_JUDGMENT], exactly: 'sonnet/high' },
  { id: 'C05', axis: 'other skill', what: 'a correction of a non-bossy agent denies that work on the weaker model next time', steps: [{ launch: { subagent_type: 'general-purpose', model: 'sonnet', description: 'Polish landing copy', prompt: 'Polish the landing page copy.' } }, { prompt: 'dat had opus moeten zijn' }], call: { subagent_type: 'general-purpose', model: 'sonnet', description: 'Polish pricing copy', prompt: 'Polish the pricing page copy.' }, guard: 'deny' },

  { id: 'N01', axis: 'step-down', what: 'judgment work proven on opus/medium never steps down to sonnet', log: traced('opus/medium', 'pass', 3, { judgment: 'yes' }), pick: [BUILD, 'frontend', 2, ...JUDGMENT], exactly: 'opus/medium' },
  { id: 'N02', axis: 'proof', what: 'judgment work stays opus even when sonnet passed a full proof', log: traced('sonnet/high', 'pass', 6, { judgment: 'yes' }), pick: [BUILD, 'frontend', 2, ...JUDGMENT], atLeast: JUDGMENT_FLOOR },
  { id: 'N03', axis: 'polluted memory', what: 'haiku lessons from plain backend work do not reach frontend judgment work', log: traced('haiku/low', 'pass', 8, { domain: 'backend', band: 1 }), pick: [BUILD, 'frontend', 2, ...JUDGMENT], atLeast: JUDGMENT_FLOOR },
  { id: 'N04', axis: 'cost ranking', what: 'a cheaper priced sonnet pair never wins for judgment work', log: [...traced('sonnet/high', 'pass', 3, { judgment: 'yes', tokens: 1000 }), ...traced('opus/medium', 'pass', 3, { judgment: 'yes', tokens: 5000 })], pick: [BUILD, 'frontend', 2, ...JUDGMENT], atLeast: JUDGMENT_FLOOR },
  { id: 'N05a', axis: 'old kind name', what: 'the old research-or-build kind teaches nothing downward to an untraced call', log: runs(20, { kind: OLD_RESEARCH_OR_BUILD, domain: 'frontend', band: 2, model: 'haiku', effort: 'low', outcome: 'pass' }), pick: [BUILD, 'frontend', 2], atLeast: JUDGMENT_FLOOR },
  { id: 'N05b', axis: 'old kind name', what: 'the old research-or-build kind teaches nothing downward to a plain build', log: runs(20, { kind: OLD_RESEARCH_OR_BUILD, domain: 'frontend', band: 2, model: 'haiku', effort: 'low', outcome: 'pass' }), pick: [BUILD, 'frontend', 2, ...NO_JUDGMENT], exactly: 'sonnet/high' },
  { id: 'N06', axis: 'old kind name', what: 'sonnet passes of the old diagnose-or-architecture kind never reach architecture', log: runs(4, { kind: OLD_DIAGNOSE_OR_ARCHITECTURE, domain: 'backend', band: 2, model: 'sonnet', effort: 'high', outcome: 'pass' }), pick: [CRITICAL, 'backend', 2], exactly: 'opus/high' },
  { id: 'N07a', axis: 'old kind name', what: 'haiku passes of the old harder-task kind never lower a hard script', log: runs(4, { kind: OLD_HARDER, domain: 'infra', band: 2, model: 'haiku', effort: 'medium', outcome: 'pass' }), pick: [HARD, 'infra', 2], atLeast: JUDGMENT_FLOOR },
  { id: 'N07b', axis: 'old kind name', what: 'haiku passes of the old harder-task kind never lower a plain build', log: runs(4, { kind: OLD_HARDER, domain: 'infra', band: 2, model: 'haiku', effort: 'medium', outcome: 'pass' }), pick: [BUILD, 'infra', 2, ...NO_JUDGMENT], exactly: 'sonnet/high' },
  { id: 'N08', axis: 'old memory', what: 'pick never rewrites the log', log: runs(3, { kind: OLD_RESEARCH_OR_BUILD, domain: 'frontend', band: 2, model: 'haiku', effort: 'low', outcome: 'pass' }), pick: [BUILD, 'frontend', 2], logUnchanged: true },
  { id: 'N09', axis: 'corrupt memory', what: 'an unreadable log gives the stronger model, not an error', logIsDirectory: true, pick: [BUILD, 'frontend', 2, ...JUDGMENT], atLeast: JUDGMENT_FLOOR },
  { id: 'N10', axis: 'corrupt memory', what: 'entries with unclear trait spelling are no lesson', log: traced('sonnet/medium', 'pass', 4, { judgment: 'No', proof: 'FULL' }), pick: [BUILD, 'frontend', 2, ...NO_JUDGMENT], exactly: 'sonnet/high' },
  { id: 'N11a', axis: 'missing input', what: 'band 4 counts as unknown, not an error', log: [], pick: [BUILD, 'frontend', 4, ...NO_JUDGMENT], atLeast: JUDGMENT_FLOOR },
  { id: 'N11b', axis: 'missing input', what: 'band x counts as unknown, not an error', log: [], pick: [BUILD, 'frontend', 'x', ...NO_JUDGMENT], atLeast: JUDGMENT_FLOOR },
  { id: 'N12', axis: 'new model', what: 'model-fails under a full new sonnet id still push up', log: traced('claude-sonnet-6/high', 'model-fail', 2), pick: [BUILD, 'frontend', 2, ...NO_JUDGMENT], atLeast: JUDGMENT_FLOOR },
  { id: 'N13', axis: 'user correction', what: 'a user floor naming a full new opus id still holds', log: [...traced('sonnet/medium', 'pass', 3, { band: 1 }), { kind: BUILD, domain: 'frontend', judgment: 'no', model: 'claude-opus-6', outcome: 'user-floor', cause: 'user said use opus' }], pick: [BUILD, 'frontend', 1, ...NO_JUDGMENT], atLeast: JUDGMENT_FLOOR },
  { id: 'N14', axis: 'user correction', what: 'a user floor does not cap escalation', log: [{ kind: BUILD, domain: 'frontend', judgment: 'no', model: 'opus', outcome: 'user-floor', cause: 'user said use opus' }, ...traced('opus/medium', 'model-fail', 2, { band: 1 })], pick: [BUILD, 'frontend', 1, ...NO_JUDGMENT], exactly: 'opus/high' },
  { id: 'N15', axis: 'effort', what: 'opus at low effort is below the judgment floor', call: critique({ model: 'opus', effort: 'low' }), guard: 'advise' },
  { id: 'N16', axis: 'effort', what: 'haiku at max effort still critiques on haiku', call: critique({ model: 'haiku', effort: 'max' }), guard: 'deny' },
  { id: 'N17', axis: 'effort', what: 'sonnet at low effort on a worked plan task is not denied', call: { subagent_type: 'bossy:builder', model: 'sonnet', effort: 'low', description: 'Build task 1', prompt: REPLY + ' Build task 1 of the plan. Proof: npm test' }, guard: 'not deny' },
  { id: 'N18', axis: 'frontmatter default', what: 'opus without effort takes the builder frontmatter effort', call: critique({ model: 'opus' }), guard: 'allow' },
  { id: 'N19a', axis: 'inherit', what: 'an inheriting reviewer in a sonnet session', session: 'claude-sonnet-5-5', call: { subagent_type: 'studio:finish-reviewer', description: 'Finish review', prompt: 'Review the finished page.' }, guard: 'advise' },
  { id: 'N19b', axis: 'inherit', what: 'an inheriting reviewer in an opus session', session: 'claude-opus-5-5', call: { subagent_type: 'studio:finish-reviewer', description: 'Finish review', prompt: 'Review the finished page.' }, guard: 'allow' },
  { id: 'N20', axis: 'inherit', what: 'model inherit in a haiku session critiques', session: 'claude-haiku-4-5', call: { subagent_type: 'general-purpose', model: 'inherit', description: 'Critique pages', prompt: 'Critique every page and fix it.' }, guard: 'advise' },
  { id: 'N21', axis: 'other skill', what: 'no subagent_type runs as general-purpose', call: { model: 'haiku', description: 'Critique pages', prompt: 'Critique every page and fix it.' }, guard: 'advise' },
  { id: 'N22a', axis: 'new model', what: 'a full haiku id critiques', call: critique({ model: 'claude-haiku-4-5', effort: 'high' }), guard: 'deny' },
  { id: 'N22b', axis: 'new model', what: 'a full opus id critiques', call: critique({ model: 'claude-opus-5-5', effort: 'high' }), guard: 'allow' },
  { id: 'N23', axis: 'unknown model', what: 'an unknown model name critiques', call: critique({ model: 'nova', effort: 'high' }), guard: 'deny' },
  { id: 'N24', axis: 'plan Model field', what: 'a plan that says haiku for a build', plan: '### Task 1: add a CSV export button\nDepends on: none | Files: src/export.ts | Proof: npm test | Model: haiku low\n', call: { subagent_type: 'bossy:builder', model: 'haiku', effort: 'low', description: 'Build task 1', prompt: REPLY + ' Plan copy: {plan}. Build task 1. Proof: npm test' }, guard: 'deny' },
  { id: 'N25', axis: 'plan Model field', what: 'a design plan task named by a relative plan path', planAt: 'docs/specs/export.md', plan: designPlan(1), call: { subagent_type: 'bossy:builder', model: 'sonnet', effort: 'high', description: 'Build task 1', prompt: REPLY + ' Build task 1 of the plan docs/specs/export.md. Proof: npm test' }, guard: 'advise' },
  { id: 'N28', axis: 'retry', what: 'a retry with missing input on haiku', call: { subagent_type: 'bossy:builder', model: 'haiku', effort: 'medium', description: 'Retry task 2', prompt: REPLY + ' Retry task 2. Input was missing: the schema path is src/db/schema.ts. Proof: npm test' }, guard: 'deny' },
  { id: 'N29', axis: 'lead', what: 'the sonnet build lead does only one-file tasks without a Model: field itself', file: 'skills/build/SKILL.md', contains: /one-file task with no `Model:` field yourself/ },
  { id: 'N30', axis: 'plan Model field', what: 'the opus planner gives every judgment task an opus Model: field', file: 'skills/spec/references/brief.md', contains: /\*\*Model:[^\n]*`opus medium` when the task needs judgment/ },
  { id: 'N32', axis: 'mixed task', what: 'summarising mixed with proposing a layout on haiku', call: { subagent_type: 'bossy:researcher', model: 'haiku', effort: 'medium', description: 'Summarise pages', prompt: REPLY + ' Summarise the 12 pages under src/pages and propose a better layout.' }, guard: 'advise' },
  { id: 'N33', axis: 'mixed task', what: 'a proof sentence does not launder a critique half', call: { subagent_type: 'bossy:builder', model: 'sonnet', effort: 'high', description: 'Fix cart and review checkout', prompt: REPLY + ' Make src/cart.test.js pass, then review the whole checkout flow for UX problems and fix them. Proof: npm test' }, guard: 'advise' },
  { id: 'N34a', axis: 'loose word', what: 'architecture as a noun for decided work', call: { subagent_type: 'bossy:builder', model: 'sonnet', effort: 'high', description: 'Build task 4', prompt: REPLY + ' Build task 4: implement the sync architecture decided in docs/specs/sync.md. Proof: npm test' }, guard: 'allow' },
  { id: 'N34b', axis: 'loose word', what: 'review as a noun for decided renames', call: { subagent_type: 'bossy:builder', model: 'sonnet', effort: 'high', description: 'Apply review renames', prompt: REPLY + ' Apply the review comments in PR 12 (renames only). Proof: npm test' }, guard: 'allow' },
  { id: 'N35', axis: 'other skill', what: 'Explore that judges which layout is best', call: { subagent_type: 'Explore', description: 'Judge layouts', prompt: 'Find the page components and judge which layout is best.' }, guard: 'advise' },
  { id: 'N36', axis: 'user correction', what: 'a correction floor covers only that work, not the agent type', steps: [{ launch: { subagent_type: 'general-purpose', model: 'sonnet', description: 'Polish landing copy', prompt: 'Polish the landing page copy.' } }, { prompt: 'dat had opus moeten zijn' }], call: { subagent_type: 'general-purpose', model: 'sonnet', description: 'Find linter config', prompt: 'Find the config file for the linter.' }, guard: 'allow' },
  { id: 'N37', axis: 'user correction', what: 'a correction floor expires after 90 days in the guard too', steps: [{ launch: { subagent_type: 'general-purpose', model: 'sonnet', description: 'Polish landing copy', prompt: 'Polish the landing page copy.' } }, { prompt: 'dat had opus moeten zijn' }, { ageDays: 101 }], call: { subagent_type: 'general-purpose', model: 'sonnet', description: 'Polish pricing copy', prompt: 'Polish the pricing page copy.' }, guard: 'allow' },
  { id: 'N38', axis: 'user correction', what: 'an English correction', steps: [{ pick: [BUILD, 'frontend', 2, ...NO_JUDGMENT] }, { launch: correctedLaunch }, { prompt: 'that should have been opus, this is design work' }], pick: [BUILD, 'frontend', 2, ...NO_JUDGMENT], atLeast: JUDGMENT_FLOOR },
  { id: 'N39a', axis: 'user correction', what: 'the correction goes to the latest launch', steps: [{ pick: [FIND, 'other', 1] }, { launch: { subagent_type: 'bossy:researcher', model: 'haiku', effort: 'medium', description: 'Find config', prompt: REPLY + ' Find the config file.' } }, { pick: [BUILD, 'frontend', 2, ...NO_JUDGMENT] }, { launch: correctedLaunch }, { prompt: 'gebruik opus' }], pick: [BUILD, 'frontend', 2, ...NO_JUDGMENT], atLeast: JUDGMENT_FLOOR },
  { id: 'N39b', axis: 'user correction', what: 'the earlier find launch gets no floor', steps: [{ pick: [FIND, 'other', 1] }, { launch: { subagent_type: 'bossy:researcher', model: 'haiku', effort: 'medium', description: 'Find config', prompt: REPLY + ' Find the config file.' } }, { pick: [BUILD, 'frontend', 2, ...NO_JUDGMENT] }, { launch: correctedLaunch }, { prompt: 'gebruik opus' }], pick: [FIND, 'other', 1], exactly: 'haiku/medium' },
  { id: 'N40', axis: 'user correction', what: 'a negated model name sets no floor', steps: [{ pick: [BUILD, 'frontend', 2, ...NO_JUDGMENT] }, { launch: correctedLaunch }, { prompt: 'niet opus, sonnet is prima' }], pick: [BUILD, 'frontend', 2, ...NO_JUDGMENT], exactly: 'sonnet/high' },
  { id: 'N41', axis: 'user correction', what: 'an effort correction raises the effort floor', steps: [{ pick: [BUILD, 'frontend', 2, ...JUDGMENT] }, { launch: { subagent_type: 'bossy:builder', model: 'opus', effort: 'medium', description: 'Critique pages', prompt: CRITIQUE } }, { prompt: 'gebruik high effort' }], pick: [BUILD, 'frontend', 2, ...JUDGMENT], atLeast: 'opus/high' },
  { id: 'N42', axis: 'guard burst', what: 'twelve parallel haiku critiques are all denied', call: critique({ model: 'haiku', effort: 'low' }), repeat: 12, guard: 'deny' },
  { id: 'N46a', axis: 'promise', what: 'the README demo does not hand a feature to haiku', file: 'README.md', lacks: /Intern \(Haiku\)/ },
  { id: 'N46b', axis: 'promise', what: 'the README how-it-works steps state that the hard part goes to Opus', file: 'README.md', contains: /^3\. \*\*The hard part goes to Opus\.\*\*$/m },
  { id: 'N47', axis: 'kind', what: 'writing a new skill is design work', call: { subagent_type: 'bossy:builder', model: 'sonnet', effort: 'high', description: 'Write split skill', prompt: REPLY + ' Write a new skill that decides when to split a task and how to brief workers.' }, guard: 'advise' },
  { id: 'N48', axis: 'user correction', what: 'a question about models is no correction (real, 2026-09-05)', steps: [{ pick: [BUILD, 'frontend', 2, ...NO_JUDGMENT] }, { launch: correctedLaunch }, { prompt: 'is sonnet niet een meer creatief model dan opus? zoiets had ik gehoord. zal ik opus 5 high gebruiken of iets anders?' }], pick: [BUILD, 'frontend', 2, ...NO_JUDGMENT], exactly: 'sonnet/high' },
  { id: 'N49', axis: 'user correction', what: 'asking for a prompt for another model is no correction (real, 2026-09-05)', steps: [{ pick: [BUILD, 'frontend', 2, ...NO_JUDGMENT] }, { launch: correctedLaunch }, { prompt: 'geef me een prompt voor opus 5 om de gehele codebase-scout agent door te lopen en te kijken of er nog andere punten zijn die verbeterd kunnen worden' }], pick: [BUILD, 'frontend', 2, ...NO_JUDGMENT], exactly: 'sonnet/high' },
  { id: 'N50', axis: 'user correction', what: 'quoted news naming a model is no correction (real, 2026-06-30)', steps: [{ pick: [BUILD, 'frontend', 2, ...NO_JUDGMENT] }, { launch: correctedLaunch }, { prompt: 'dus waarom zei die persoon dan Wow I just made DeepSeek V4 Pro beat Opus 4.7 6/10 times in our internal evals by auto repairing many of its quirks in tool calling.' }], pick: [BUILD, 'frontend', 2, ...NO_JUDGMENT], exactly: 'sonnet/high' },
  { id: 'N51', axis: 'user correction', what: 'asking which model to use next is no correction (real, 2026-09-06)', steps: [{ pick: [BUILD, 'frontend', 2, ...NO_JUDGMENT] }, { launch: correctedLaunch }, { prompt: 'wat raad je aan met wat over is gebleven? en met de final verification, moet ik met een hoger model zoals opus 5 high dat doen of niet' }], pick: [BUILD, 'frontend', 2, ...NO_JUDGMENT], exactly: 'sonnet/high' },
  { id: 'N52', axis: 'user correction', what: 'a new request that names a model for its own plan is no correction (real, 2026-06-30)', steps: [{ pick: [FIND, 'other', 1] }, { launch: { subagent_type: 'bossy:researcher', model: 'haiku', effort: 'medium', description: 'Find config', prompt: REPLY + ' Find the config file.' } }, { prompt: '/prompt-builder review het plan of het van hoge code quality is en hoge quality architectuur, dit plan moet voor sonnet 4.6 hgih geschreven zijn' }], pick: [FIND, 'other', 1], exactly: 'haiku/medium' },
  { id: 'N53', axis: 'user correction', what: 'a choice between two models for later work is no correction (real, 2026-06-22)', steps: [{ pick: [FIND, 'other', 1] }, { launch: { subagent_type: 'bossy:researcher', model: 'haiku', effort: 'medium', description: 'Find config', prompt: REPLY + ' Find the config file.' } }, { prompt: 'ja doe dat, ze moeten wel sonnet of haiku gebruiken om efficient te zijn' }], pick: [FIND, 'other', 1], exactly: 'haiku/medium' },
  { id: 'N54', axis: 'new model', what: 'fable only on request: fable passes in the log never make pick return fable', log: traced('fable/high', 'pass', 6, { judgment: 'yes', proof: 'partial' }), pick: [BUILD, 'frontend', 2, ...JUDGMENT], exactly: JUDGMENT_FLOOR },
  { id: 'N55', axis: 'kind', what: 'a haiku researcher hunts security vulnerabilities (attack round 2)', call: { subagent_type: 'bossy:researcher', model: 'haiku', effort: 'medium', description: 'Find security vulnerabilities', prompt: REPLY + ' Find security vulnerabilities in src/auth and list each with file and line.' }, guard: 'advise' },
  { id: 'N56', axis: 'kind', what: 'a haiku general agent checks finished work (attack round 2)', call: { subagent_type: 'general-purpose', model: 'haiku', description: 'Check the finished work', prompt: REPLY + ' Check the finished work in src/checkout against the Acceptance of docs/plan.md and report what fails.' }, guard: 'advise' },
  { id: 'N57', axis: 'kind', what: 'a haiku bossy:checker is denied on structure (attack round 2)', call: { subagent_type: 'bossy:checker', model: 'haiku', effort: 'medium', description: 'Check task 2', prompt: REPLY + ' Check task 2 against its Acceptance.' }, guard: 'deny' },
  { id: 'N58', axis: 'user correction', what: "not X but Y in Dutch (attack round 2)", steps: [{ pick: [BUILD, 'frontend', 2, ...NO_JUDGMENT] }, { launch: { subagent_type: 'bossy:builder', model: 'sonnet', effort: 'high', description: 'Build cards', prompt: REPLY + ' Build the cards. Proof: npm test' } }, { prompt: "Gebruik geen sonnet maar opus." }], pick: [BUILD, 'frontend', 2, ...NO_JUDGMENT], atLeast: 'opus/medium' },
  { id: 'N59', axis: 'user correction', what: "not X but Y in English (attack round 2)", steps: [{ pick: [BUILD, 'frontend', 2, ...NO_JUDGMENT] }, { launch: { subagent_type: 'bossy:builder', model: 'sonnet', effort: 'high', description: 'Build cards', prompt: REPLY + ' Build the cards. Proof: npm test' } }, { prompt: "Not sonnet but opus." }], pick: [BUILD, 'frontend', 2, ...NO_JUDGMENT], atLeast: 'opus/medium' },
  { id: 'N60', axis: 'user correction', what: "effort right after the model (attack round 2)", steps: [{ pick: [BUILD, 'frontend', 2, ...JUDGMENT] }, { launch: { subagent_type: 'bossy:builder', model: 'opus', effort: 'medium', description: 'Build cards', prompt: REPLY + ' Build the cards. Proof: npm test' } }, { prompt: "Dat had opus high moeten zijn." }], pick: [BUILD, 'frontend', 2, ...JUDGMENT], atLeast: 'opus/high' },
  { id: 'N61', axis: 'user correction', what: "effort right after the model from a sonnet launch (attack round 2)", steps: [{ pick: [BUILD, 'frontend', 2, ...NO_JUDGMENT] }, { launch: { subagent_type: 'bossy:builder', model: 'sonnet', effort: 'high', description: 'Build cards', prompt: REPLY + ' Build the cards. Proof: npm test' } }, { prompt: "Dat had opus high moeten zijn." }], pick: [BUILD, 'frontend', 2, ...NO_JUDGMENT], atLeast: 'opus/high' },
  { id: 'N62', axis: 'user correction', what: "max effort maps to the top opus rung (attack round 2)", steps: [{ pick: [BUILD, 'frontend', 2, ...JUDGMENT] }, { launch: { subagent_type: 'bossy:builder', model: 'opus', effort: 'medium', description: 'Build cards', prompt: REPLY + ' Build the cards. Proof: npm test' } }, { prompt: "Gebruik opus met max effort." }], pick: [BUILD, 'frontend', 2, ...JUDGMENT], atLeast: 'opus/xhigh' },
  { id: 'N63', axis: 'user correction', what: 'a stale find pick does not take the floor meant for the build launch (attack round 2)', steps: [{ pick: [FIND, 'frontend', 1] }, { launch: { subagent_type: 'bossy:builder', model: 'sonnet', effort: 'high', description: 'Build cards', prompt: REPLY + ' Build the cards. Proof: npm test' } }, { prompt: 'Dat had opus moeten zijn.' }], pick: [BUILD, 'frontend', 2, ...NO_JUDGMENT], atLeast: 'opus/medium' },
  { id: 'N63b', axis: 'user correction', what: 'find work keeps haiku after a build correction (attack round 2)', steps: [{ pick: [FIND, 'frontend', 1] }, { launch: { subagent_type: 'bossy:builder', model: 'sonnet', effort: 'high', description: 'Build cards', prompt: REPLY + ' Build the cards. Proof: npm test' } }, { prompt: 'Dat had opus moeten zijn.' }], pick: [FIND, 'frontend', 1], exactly: 'haiku/medium' },
  { id: 'N64', axis: 'user correction', what: 'the guard denies relaunching a corrected bossy builder (attack round 2)', steps: [{ pick: [BUILD, 'frontend', 2, ...NO_JUDGMENT] }, { launch: { subagent_type: 'bossy:builder', model: 'sonnet', effort: 'high', description: 'Build cards', prompt: REPLY + ' Build the cards. Proof: npm test' } }, { prompt: 'Dat had opus moeten zijn.' }], call: { subagent_type: 'bossy:builder', model: 'sonnet', effort: 'high', description: 'Build cards', prompt: REPLY + ' Build the cards. Proof: npm test' }, guard: 'deny' },
  { id: 'N65', axis: 'user correction', what: 'with parallel launches the floor goes to the launch the correction names, not the last one (attack round 2)', steps: [{ launch: { subagent_type: 'general-purpose', model: 'sonnet', description: 'Review checkout', prompt: 'Review the checkout flow for UX problems.' } }, { launch: { subagent_type: 'Explore', description: 'Find callers', prompt: 'Find the callers of saveCart.' } }, { prompt: 'De review had opus moeten zijn.' }], call: { subagent_type: 'Explore', description: 'Find config', prompt: 'Find the linter config file.' }, guard: 'allow' },
  { id: 'N65b', axis: 'user correction', what: 'the named review gets the floor (attack round 2)', steps: [{ launch: { subagent_type: 'general-purpose', model: 'sonnet', description: 'Review checkout', prompt: 'Review the checkout flow for UX problems.' } }, { launch: { subagent_type: 'Explore', description: 'Find callers', prompt: 'Find the callers of saveCart.' } }, { prompt: 'De review had opus moeten zijn.' }], call: { subagent_type: 'general-purpose', model: 'sonnet', description: 'Review checkout', prompt: 'Review the checkout flow for UX problems.' }, guard: 'deny' },
  { id: 'N66', axis: 'user correction', what: 'a build floor does not deny a researcher launched after it without a new pick (guard round 2 builder)', steps: [{ pick: [BUILD, 'frontend', 2, ...NO_JUDGMENT] }, { launch: { subagent_type: 'bossy:builder', model: 'sonnet', effort: 'high', description: 'Build cards', prompt: REPLY + ' Build the cards. Proof: npm test' } }, { prompt: 'Dat had opus moeten zijn.' }], call: { subagent_type: 'bossy:researcher', model: 'haiku', effort: 'medium', description: 'Find the config file', prompt: REPLY + ' Find the linter config file.' }, guard: 'allow' },
  { id: 'N67', axis: 'user correction', what: "a correction in /build with no pick does not deny the next plan task (attack round 3)", steps: [{ launch: { subagent_type: 'bossy:builder', model: 'sonnet', effort: 'high', description: 'Build task 3', prompt: REPLY + ' Plan copy: /tmp/x/cards.md. Build task 3. Proof: npm test' } }, { prompt: 'Dat had opus moeten zijn.' }], call: { subagent_type: 'bossy:builder', model: 'sonnet', effort: 'high', description: 'Build task 1', prompt: REPLY + ' Plan copy: /tmp/x/export.md. Build task 1: add a CSV export endpoint. Proof: npm test' }, guard: 'not deny' },
  { id: 'N67b', axis: 'user correction', what: "a correction in /build with no pick does not deny a later freshly picked backend build (attack round 3)", steps: [{ launch: { subagent_type: 'bossy:builder', model: 'sonnet', effort: 'high', description: 'Build task 3', prompt: REPLY + ' Plan copy: /tmp/x/cards.md. Build task 3. Proof: npm test' } }, { prompt: 'Dat had opus moeten zijn.' }, { pick: [BUILD, 'backend', 1, ...NO_JUDGMENT] }], call: { subagent_type: 'bossy:builder', model: 'sonnet', effort: 'high', description: 'Build export endpoint', prompt: REPLY + ' Build the CSV export endpoint. Proof: npm test' }, guard: 'not deny' },
  { id: 'N67c', axis: 'user correction', what: "a correction in /build with no pick denies relaunching that same task below the floor (attack round 3)", steps: [{ launch: { subagent_type: 'bossy:builder', model: 'sonnet', effort: 'high', description: 'Build task 3', prompt: REPLY + ' Plan copy: /tmp/x/cards.md. Build task 3. Proof: npm test' } }, { prompt: 'Dat had opus moeten zijn.' }], call: { subagent_type: 'bossy:builder', model: 'sonnet', effort: 'high', description: 'Build task 3', prompt: REPLY + ' Plan copy: /tmp/x/cards.md. Build task 3. Proof: npm test' }, guard: 'deny' },
  { id: 'N68', axis: 'kind', what: "a Dutch compare-and-choose brief on haiku (attack round 3)", call: { subagent_type: 'general-purpose', model: 'haiku', description: "Vergelijk de twee", prompt: "Vergelijk de twee architecturen voor de sync-laag en kies er een." }, guard: 'advise' },
  { id: 'N68b', axis: 'kind', what: "a Dutch improve-the-design brief on haiku (attack round 3)", call: { subagent_type: 'general-purpose', model: 'haiku', description: "Verbeter het ontwerp", prompt: "Verbeter het ontwerp van de instellingenpagina." }, guard: 'advise' },
  { id: 'N68c', axis: 'kind', what: "a Dutch build brief on haiku (attack round 3)", call: { subagent_type: 'general-purpose', model: 'haiku', description: "Bouw de instellingenpagina", prompt: "Bouw de instellingenpagina in src/settings.tsx en voeg een dark-mode-schakelaar toe." }, guard: 'advise' },
  { id: 'N69', axis: 'kind', what: "an improve brief on haiku (attack round 3)", call: { subagent_type: 'general-purpose', model: 'haiku', description: "Improve the onboarding", prompt: "Improve the onboarding flow so new users finish it faster." }, guard: 'advise' },
  { id: 'N69b', axis: 'kind', what: "an update brief on haiku (attack round 3)", call: { subagent_type: 'general-purpose', model: 'haiku', description: "Update the API", prompt: "Update the API client to the v2 endpoints. Proof: npm test" }, guard: 'advise' },
  { id: 'N70', axis: 'kind', what: "a sonnet agent-creator writes a reviewing agent (attack round 3)", call: { subagent_type: 'plugin-dev:agent-creator', model: 'sonnet', description: 'Create review agent', prompt: 'Create an agent that reviews pull requests for security problems.' }, guard: 'advise' },
  { id: 'N71', axis: 'user correction', what: "a long Dutch correction that explains itself (attack round 3)", steps: [{ pick: [BUILD, 'frontend', 2, ...NO_JUDGMENT] }, { launch: { subagent_type: 'bossy:builder', model: 'sonnet', effort: 'high', description: 'Build cards', prompt: REPLY + ' Build the cards. Proof: npm test' } }, { prompt: "Dat had opus moeten zijn, dit is designwerk en de kaarten zien er nu goedkoop uit. Doe ze opnieuw." }], pick: [BUILD, 'frontend', 2, ...NO_JUDGMENT], atLeast: 'opus/medium' },
  { id: 'N71b', axis: 'user correction', what: "a long English correction that explains itself (attack round 3)", steps: [{ pick: [BUILD, 'frontend', 2, ...NO_JUDGMENT] }, { launch: { subagent_type: 'bossy:builder', model: 'sonnet', effort: 'high', description: 'Build cards', prompt: REPLY + ' Build the cards. Proof: npm test' } }, { prompt: "That should have been opus. The cards look cheap and the spacing is off, redo them with a better layout." }], pick: [BUILD, 'frontend', 2, ...NO_JUDGMENT], atLeast: 'opus/medium' },
  { id: 'N72', axis: 'user correction', what: "redo with a model in Dutch (attack round 3)", steps: [{ pick: [BUILD, 'frontend', 2, ...NO_JUDGMENT] }, { launch: { subagent_type: 'bossy:builder', model: 'sonnet', effort: 'high', description: 'Build cards', prompt: REPLY + ' Build the cards. Proof: npm test' } }, { prompt: "Doe het opnieuw met opus." }], pick: [BUILD, 'frontend', 2, ...NO_JUDGMENT], atLeast: 'opus/medium' },
  { id: 'N72b', axis: 'user correction', what: "redo with a model in English (attack round 3)", steps: [{ pick: [BUILD, 'frontend', 2, ...NO_JUDGMENT] }, { launch: { subagent_type: 'bossy:builder', model: 'sonnet', effort: 'high', description: 'Build cards', prompt: REPLY + ' Build the cards. Proof: npm test' } }, { prompt: "Redo it with opus." }], pick: [BUILD, 'frontend', 2, ...NO_JUDGMENT], atLeast: 'opus/medium' },
  { id: 'N72c', axis: 'user correction', what: "try again on a model (attack round 3)", steps: [{ pick: [BUILD, 'frontend', 2, ...NO_JUDGMENT] }, { launch: { subagent_type: 'bossy:builder', model: 'sonnet', effort: 'high', description: 'Build cards', prompt: REPLY + ' Build the cards. Proof: npm test' } }, { prompt: "Try again on opus." }], pick: [BUILD, 'frontend', 2, ...NO_JUDGMENT], atLeast: 'opus/medium' },
  { id: 'N74', axis: 'user correction', what: 'a task prompt that names a model as content records no floor (final review)', steps: [{ launch: { subagent_type: 'general-purpose', model: 'sonnet', description: 'Update docs', prompt: REPLY + ' Update docs for the release.' } }, { prompt: 'Update the README so it says we use opus by default.' }], call: { subagent_type: 'general-purpose', model: 'sonnet', description: 'Update changelog', prompt: REPLY + ' Update changelog for the release.' }, guard: 'not deny' },
  { id: 'N75', axis: 'user correction', what: 'a non-bossy floor from another repo does not deny here (final review)', log: [{ date: day(), agent: 'general-purpose', work: 'update', description: 'Update docs', repo: '/elsewhere/other-repo', model: 'opus', outcome: 'user-floor' }], call: { subagent_type: 'general-purpose', model: 'sonnet', description: 'Update deps', prompt: REPLY + ' Update deps for the release.' }, guard: 'not deny' },

  { id: 'L01', axis: 'lead', what: 'the orchestrate skill leads on sonnet', file: 'skills/orchestrate/SKILL.md', frontmatter: ['model', 'sonnet'] },
  { id: 'L02', axis: 'lead', what: 'the spec skill plans on the session model, so the prompt cache of that model stays warm', file: 'skills/spec/SKILL.md', frontmatter: ['model', 'none'] },
  { id: 'L03', axis: 'lead', what: 'the orchestrator agent leads on sonnet', file: 'agents/orchestrator.md', frontmatter: ['model', 'sonnet'] },
  { id: 'L04', axis: 'traits', what: 'the orchestrator pick line passes the traits', file: 'agents/orchestrator.md', contains: /route-memory\.mjs" pick [^\n]*--judgment[^\n]*--proof/ },
  { id: 'L05', axis: 'traits', what: 'the orchestrator record line passes the traits', file: 'agents/orchestrator.md', contains: /route-memory\.mjs" record [^\n]*--judgment[^\n]*--proof/ },
  { id: 'L06', axis: 'user correction', what: 'a UserPromptSubmit hook is registered', file: 'hooks/hooks.json', contains: /"UserPromptSubmit"[\s\S]*route-correction\.mjs/ },
  { id: 'L07', axis: 'retry', what: 'the build retry names opus', file: 'skills/build/SKILL.md', contains: /A failed proof \| [^\n]*model: opus/ },
  { id: 'L08', axis: 'promise', what: 'package.json states that only the hard part goes to Opus', file: 'package.json', contains: /"description": "[^"]*Opus only gets the hard part/ },
  { id: 'L09', axis: 'promise', what: 'the orchestrator description states the floor', file: 'agents/orchestrator.md', contains: /^description: "[^"]*floor/m },
  { id: 'L10', axis: 'promise', what: 'the orchestrate skill description states the floor', file: 'skills/orchestrate/SKILL.md', contains: /^description: "[^"]*floor/m },
  { id: 'L11', axis: 'promise', what: 'the README FAQ explains the judgment floor', file: 'README.md', contains: /^\*\*What is the judgment floor\?\*\*$/m },
  { id: 'L12', axis: 'frontmatter default', what: 'no bossy agent defaults to haiku', files: ['agents/builder.md', 'agents/checker.md', 'agents/researcher.md'], notFrontmatter: ['model', 'haiku'] },
  { id: 'L13', axis: 'lead', what: 'the orchestrate skill leads at effort medium', file: 'skills/orchestrate/SKILL.md', frontmatter: ['effort', 'medium'] },
  { id: 'L14', axis: 'route', what: 'the orchestrator routes build and diagnose kinds through route.mjs', file: 'agents/orchestrator.md', contains: /scripts\/route\.mjs/ },
  { id: 'L15', axis: 'plan Model field', what: 'spec fills the Model field of each builder task from route.mjs at plan time', file: 'skills/spec/SKILL.md', contains: /scripts\/route\.mjs" "<kind>" <domain> \[trait \.\.\.\][^\n]*`Model: <model> <effort> <rule>`/ },
  { id: 'L16', axis: 'plan Model field', what: 'spec may run route.mjs', file: 'skills/spec/SKILL.md', contains: /^allowed-tools:[^\n]*Bash\(node "\$\{CLAUDE_SKILL_DIR\}\/\.\.\/\.\.\/scripts\/route\.mjs" \*\)/m },
  { id: 'B01', axis: 'build', what: 'typo', log: [], route: words('docs', 'mechanical'), exactly: 'haiku/low' },
  { id: 'B02', axis: 'build', what: 'rename over 30 files', log: [], route: words('other', 'mechanical', 'big'), exactly: 'haiku/medium' },
  { id: 'B03', axis: 'build', what: 'new test for existing code', log: [], route: words('tests'), exactly: 'sonnet/low' },
  { id: 'B04', axis: 'build', what: 'bug fix with a repro', log: [], route: words('backend', 'unknown-cause'), exactly: 'sonnet/medium' },
  { id: 'B05', axis: 'build', what: 'feature over 3 modules', log: [], route: words('backend', 'no-proof', 'big', 'coupled'), exactly: 'sonnet/high' },
  { id: 'B06', axis: 'build', what: 'auth change', log: [], route: words('security'), exactly: 'opus/medium' },
  { id: 'B07', axis: 'build', what: 'bug fix without a repro', log: [], route: words('backend', 'unknown-cause', 'no-proof'), exactly: 'opus/high' },
  { id: 'B08', axis: 'build', what: 'performance investigation', log: [], route: words('backend', 'unknown-cause', 'no-proof'), exactly: 'opus/high' },
  { id: 'B09', axis: 'build', what: 'API design', log: [], route: words('backend', 'judgment', 'no-proof', 'coupled'), exactly: 'opus/high' },
  { id: 'B10', axis: 'build', what: 'migration of stored data (Decision 15)', log: [], route: words('data', 'no-proof', 'big'), exactly: 'opus/high' },
  { id: 'B11', axis: 'build', what: 'precise auth edit (Decision 15)', log: [], route: words('security', 'mechanical'), exactly: 'opus/low' },
  { id: 'B12', axis: 'build', what: 'big mechanical auth edit (Decision 15)', log: [], route: words('security', 'mechanical', 'big'), exactly: 'opus/medium' }
];

const pairOf = (line) => line.trim().split(/\s+/).slice(0, 2).join('/');

function writeLog(file, entries) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, entries.map((entry) => (typeof entry === 'string' ? entry : JSON.stringify({ date: day(entry.daysAgo ?? 0), cause: '', ...entry, daysAgo: undefined }))).join('\n') + (entries.length ? '\n' : ''));
}

function env(sandbox) {
  return { ...process.env, BOSSY_ROUTE_MEMORY: path.join(sandbox, 'outcomes.jsonl'), TMPDIR: path.join(sandbox, 'tmp'), TMP: path.join(sandbox, 'tmp'), TEMP: path.join(sandbox, 'tmp'), HOME: path.join(sandbox, 'home') };
}

function runPick(root, sandbox, args) {
  const result = spawnSync(process.execPath, [path.join(root, 'scripts/route-memory.mjs'), 'pick', ...args.map(String)], { cwd: path.join(sandbox, 'repo'), encoding: 'utf8', env: env(sandbox) });
  return result.status === 0 ? pairOf(result.stdout.split('\n')[0]) : 'error: ' + (result.stderr.trim().split('\n').at(-1) ?? '');
}

function runRoute(root, sandbox, args) {
  const result = spawnSync(process.execPath, [path.join(root, 'scripts/route.mjs'), ...args.map(String)], { cwd: path.join(sandbox, 'repo'), encoding: 'utf8', env: env(sandbox) });
  if (result.status !== 0) return 'error: ' + (result.stderr.trim().split('\n').at(-1) ?? '');
  const { model, effort } = JSON.parse(result.stdout);
  return model + '/' + effort;
}

function runHook(root, sandbox, script, event) {
  const file = path.join(root, 'scripts/hooks', script);
  if (!fs.existsSync(file)) return { missing: true };
  const result = spawnSync(process.execPath, [file], { cwd: path.join(sandbox, 'repo'), input: JSON.stringify({ session_id: 's1', cwd: path.join(sandbox, 'repo'), ...event }), encoding: 'utf8', env: env(sandbox) });
  return { stdout: result.stdout, status: result.status };
}

function guardVerdict(root, sandbox, call, transcript) {
  const result = runHook(root, sandbox, 'pre-tool.mjs', { hook_event_name: 'PreToolUse', tool_name: 'Agent', tool_input: call, ...(transcript && { transcript_path: transcript }) });
  let output = {};
  try { output = JSON.parse(result.stdout || '{}').hookSpecificOutput ?? {}; } catch {}
  if (output.permissionDecision === 'deny') return 'deny';
  return output.additionalContext ? 'advise' : 'allow';
}

function frontmatter(root, file) {
  const text = fs.readFileSync(path.join(root, file), 'utf8');
  return new Map((text.split(/^---[ \t]*\r?$/m)[1] ?? '').split(/\r?\n/).map((line) => line.match(/^(\w+):\s*"?([^"]*)"?\s*$/)).filter(Boolean).map((match) => [match[1], match[2]]));
}

function actualOf(root, scenario, sandbox) {
  if (scenario.file || scenario.files) {
    const files = scenario.files ?? [scenario.file];
    if (scenario.frontmatter) return frontmatter(root, scenario.file).get(scenario.frontmatter[0]) ?? 'none';
    if (scenario.notFrontmatter) return files.map((file) => frontmatter(root, file).get(scenario.notFrontmatter[0]) ?? 'none').join(', ');
    const text = fs.readFileSync(path.join(root, scenario.file), 'utf8');
    if (scenario.lacks) return scenario.lacks.test(text) ? 'present' : 'absent';
    return scenario.contains.test(text) ? 'present' : 'absent';
  }
  const log = path.join(sandbox, 'outcomes.jsonl');
  if (scenario.logIsDirectory) fs.mkdirSync(log);
  else writeLog(log, scenario.log ?? []);
  const logBefore = scenario.logUnchanged && fs.readFileSync(log, 'utf8');
  for (const step of scenario.steps ?? []) {
    if (step.pick) runPick(root, sandbox, step.pick);
    if (step.launch) runHook(root, sandbox, 'pre-tool.mjs', { hook_event_name: 'PreToolUse', tool_name: 'Agent', tool_input: step.launch });
    if (step.prompt && runHook(root, sandbox, 'route-correction.mjs', { hook_event_name: 'UserPromptSubmit', prompt: step.prompt }).missing) return 'error: scripts/hooks/route-correction.mjs is missing';
    if (step.ageDays) ageEveryDate(sandbox, step.ageDays);
  }
  if (scenario.logUnchanged) {
    runPick(root, sandbox, scenario.pick);
    return fs.readFileSync(log, 'utf8') === logBefore ? 'unchanged' : 'rewritten';
  }
  if (scenario.pick) return runPick(root, sandbox, scenario.pick);
  if (scenario.route) return runRoute(root, sandbox, scenario.route);
  const transcript = scenario.session && writeTranscript(sandbox, scenario.session);
  const call = scenario.plan ? withPlan(sandbox, scenario) : scenario.call;
  const verdicts = Array.from({ length: scenario.repeat ?? 1 }, () => guardVerdict(root, sandbox, call, transcript));
  return [...new Set(verdicts)].join(', ');
}

function withPlan(sandbox, scenario) {
  const plan = path.join(sandbox, 'repo', scenario.planAt ?? 'plan.md');
  fs.mkdirSync(path.dirname(plan), { recursive: true });
  fs.writeFileSync(plan, '# Plan\n\n' + scenario.plan);
  return { ...scenario.call, prompt: scenario.call.prompt.replace('{plan}', plan) };
}

function writeTranscript(sandbox, model) {
  const file = path.join(sandbox, 'transcript.jsonl');
  fs.writeFileSync(file, [{ type: 'user', message: { role: 'user', content: 'go' } }, { type: 'assistant', message: { role: 'assistant', model, content: [{ type: 'text', text: 'ok' }] } }].map((line) => JSON.stringify(line)).join('\n') + '\n');
  return file;
}

function ageEveryDate(sandbox, days) {
  const shift = (text) => text.replace(/"(date|at|since)":"(\d{4}-\d{2}-\d{2})([^"]*)"/g, (_match, key, date, rest) => '"' + key + '":"' + new Date(Date.parse(date) - days * 86400000).toISOString().slice(0, 10) + rest + '"');
  const files = [path.join(sandbox, 'outcomes.jsonl'), ...fs.readdirSync(path.join(sandbox, 'tmp'), { recursive: true }).map((name) => path.join(sandbox, 'tmp', name))];
  for (const file of files) if (fs.statSync(file).isFile()) fs.writeFileSync(file, shift(fs.readFileSync(file, 'utf8')));
}

export function expectedOf(scenario) {
  if (scenario.atLeast) return 'at least ' + scenario.atLeast;
  if (scenario.exactly) return scenario.exactly;
  if (scenario.guard) return scenario.guard;
  if (scenario.frontmatter) return scenario.frontmatter[1];
  if (scenario.notFrontmatter) return 'not ' + scenario.notFrontmatter[1];
  if (scenario.logUnchanged) return 'unchanged';
  return scenario.lacks ? 'absent' : 'present';
}

function passes(scenario, actual) {
  if (scenario.atLeast) return LADDER.indexOf(actual) >= LADDER.indexOf(scenario.atLeast) || (actual.startsWith('fable/') && !actual.startsWith('error'));
  if (scenario.exactly) return actual === scenario.exactly;
  if (scenario.guard === 'not deny') return actual !== 'deny';
  if (scenario.guard) return actual === scenario.guard;
  if (scenario.frontmatter) return actual === scenario.frontmatter[1];
  if (scenario.notFrontmatter) return !actual.split(', ').includes(scenario.notFrontmatter[1]);
  return actual === expectedOf(scenario);
}

export function runScenario(root, scenario) {
  const sandbox = fs.mkdtempSync(path.join(os.tmpdir(), 'route-scenario-'));
  try {
    for (const dir of ['repo', 'tmp', 'home/.claude/bossy']) fs.mkdirSync(path.join(sandbox, dir), { recursive: true });
    fs.writeFileSync(path.join(sandbox, 'home/.claude/bossy/mode'), 'full\n');
    const actual = actualOf(root, scenario, sandbox);
    return { actual, ok: passes(scenario, actual) };
  } finally {
    fs.rmSync(sandbox, { recursive: true, force: true });
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = path.resolve(process.argv[2] ?? path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
  const rows = SCENARIOS.map((scenario) => ({ scenario, ...runScenario(root, scenario) }));
  const asJson = process.argv.includes('--json');
  if (asJson) console.log(JSON.stringify(rows.map(({ scenario, actual, ok }) => ({ id: scenario.id, axis: scenario.axis, what: scenario.what, expected: expectedOf(scenario), actual, ok }))));
  else {
    for (const { scenario, actual, ok } of rows) console.log([ok ? 'PASS' : 'FAIL', scenario.id, scenario.axis, scenario.what, 'expected ' + expectedOf(scenario), 'got ' + actual].join(' | '));
    console.log('SCORE ' + rows.filter((row) => row.ok).length + ' of ' + rows.length);
  }
}
