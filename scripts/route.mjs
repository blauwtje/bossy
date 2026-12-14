import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { parseArgs } from 'node:util';
import { route } from './lib/route-rules.mjs';
import { DIAGNOSE_KINDS, LADDER, liveUserFloors, OUTCOMES_LOG, routeDefaults, routeDomains, writeLastPick } from './lib/route-table.mjs';
import { keyOf, stateDir, writeAtomic } from './lib/state-files.mjs';

const CHOICES = {
  cause: ['known', 'unknown'],
  proof: ['full', 'partial', 'none'],
  mechanical: ['yes', 'no'],
  risk: ['none', 'security', 'data'],
  judgment: ['yes', 'no']
};
const COUNTS = ['files', 'lines', 'modules', 'fails'];
const REQUIRED = ['cause', 'proof', 'files', 'lines'];
const SCOPE = ['kind', 'domain'];
const DEFAULTS = { mechanical: 'no', modules: '1', risk: 'none', judgment: 'no', fails: '0' };

function readOutcomes() {
  if (!fs.existsSync(OUTCOMES_LOG)) return [];
  return fs.readFileSync(OUTCOMES_LOG, 'utf8').split('\n').flatMap((line) => {
    try {
      const entry = JSON.parse(line);
      return entry !== null && typeof entry === 'object' ? [entry] : [];
    } catch {
      return [];
    }
  });
}

function readSignals(args) {
  const { values } = parseArgs({ args, options: Object.fromEntries([...Object.keys(CHOICES), ...COUNTS, ...SCOPE].map((name) => [name, { type: 'string' }])) });
  const missing = REQUIRED.find((name) => values[name] === undefined);
  if (missing) throw new Error(`--${missing} is required`);
  const signals = { ...DEFAULTS, ...values };
  const bad = Object.keys(CHOICES).find((name) => !CHOICES[name].includes(signals[name]));
  if (bad) throw new Error(`--${bad} ${signals[bad]} is not one of: ${CHOICES[bad].join(', ')}`);
  const notCount = COUNTS.find((name) => !/^\d+$/.test(signals[name]));
  if (notCount) throw new Error(`--${notCount} ${signals[notCount]} is not a whole number`);
  if (signals.kind !== undefined || signals.domain !== undefined) {
    const allowed = { kind: [...routeDefaults().keys()], domain: routeDomains() };
    const badScope = SCOPE.find((name) => !allowed[name].includes(signals[name]));
    if (badScope) throw new Error(`--${badScope} ${signals[badScope]} is not one of: ${allowed[badScope].join(', ')}`);
    if (signals.kind === DIAGNOSE_KINDS[1]) signals.judgment = 'yes';
  }
  return { ...signals, ...Object.fromEntries(COUNTS.map((name) => [name, Number(signals[name])])) };
}

function raiseToUserFloors(result, outcomes, { kind, domain }) {
  const floors = kind === undefined ? [] : liveUserFloors(outcomes, kind, domain);
  const pair = floors.reduce((best, floor) => (LADDER.indexOf(floor) > LADDER.indexOf(best) ? floor : best), `${result.model}/${result.effort}`);
  const [model, effort] = pair.split('/');
  return pair === `${result.model}/${result.effort}` ? result : { ...result, model, effort, reason: `${result.reason}; raised to ${pair} by a user correction` };
}

const routeFile = path.join(stateDir(), `route-last-route-${keyOf(fs.realpathSync(process.cwd()))}.json`);
try {
  fs.rmSync(routeFile, { force: true });
  const signals = readSignals(process.argv.slice(2));
  const outcomes = readOutcomes();
  const { model, effort, rule, reason } = raiseToUserFloors(route(signals, outcomes, new Date().toISOString().slice(0, 10)), outcomes, signals);
  if (signals.kind !== undefined) writeLastPick(signals);
  writeAtomic(routeFile, JSON.stringify({ model, effort, rule, at: new Date().toISOString() }));
  console.log(JSON.stringify({ model, effort, reason }));
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
