import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { route } from './lib/route-rules.mjs';
import { KINDS, LADDER, liveUserFloors, OUTCOMES_LOG, routeDomains, TRAITS, writeLastPick } from './lib/route-table.mjs';
import { keyOf, stateDir, writeAtomic } from './lib/state-files.mjs';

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

const oneOf = (word, allowed, what) => {
  if (!allowed.includes(word)) throw new Error(`${what} ${word} is not one of: ${allowed.join(', ')}`);
};

function readInput(args) {
  const flag = args.find((word) => word.startsWith('--'));
  if (flag) throw new Error(`${flag} is not accepted; usage: bossy route "<kind>" <domain> [trait ...], traits: ${Object.keys(TRAITS).join(', ')}`);
  const [kind, domain, ...words] = args;
  oneOf(kind, KINDS.map((entry) => entry.kind), 'kind');
  if (domain === undefined) throw new Error(`domain is required, one of: ${routeDomains().join(', ')}`);
  oneOf(domain, routeDomains(), 'domain');
  words.forEach((word) => oneOf(word, Object.keys(TRAITS), 'trait'));
  const traits = [...KINDS.find((entry) => entry.kind === kind).traits ?? [], ...words];
  return { kind, domain, traits };
}

function raiseToUserFloors(result, outcomes, { kind, domain }) {
  const floors = liveUserFloors(outcomes, kind, domain);
  const pair = floors.reduce((best, floor) => (LADDER.indexOf(floor) > LADDER.indexOf(best) ? floor : best), `${result.model}/${result.effort}`);
  const [model, effort] = pair.split('/');
  return pair === `${result.model}/${result.effort}` ? result : { ...result, model, effort, reason: `${result.reason}; raised to ${pair} by a user correction` };
}

if (process.argv[2] === '--list') {
  console.log([`kinds: ${KINDS.map((entry) => entry.kind).join(' | ')}`, `domains: ${routeDomains().join(', ')}`, `traits: ${Object.keys(TRAITS).join(', ')}`].join('\n'));
  process.exit(0);
}

const routeFile = path.join(stateDir(), `route-last-route-${keyOf(fs.realpathSync(process.cwd()))}.json`);
try {
  fs.rmSync(routeFile, { force: true });
  const input = readInput(process.argv.slice(2));
  const outcomes = readOutcomes();
  const { model, effort, rule, reason } = raiseToUserFloors(route(input, outcomes, new Date().toISOString().slice(0, 10)), outcomes, input);
  writeLastPick({ kind: input.kind, domain: input.domain, judgment: input.traits.includes('judgment') ? 'yes' : 'no' });
  writeAtomic(routeFile, JSON.stringify({ model, effort, rule, at: new Date().toISOString() }));
  console.log(JSON.stringify({ model, effort, reason }));
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
