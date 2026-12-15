import process from 'node:process';
import { route } from './lib/route-rules.mjs';
import { addRoute, closeHaikuRoutes, readOutcomes } from './lib/route-state.mjs';
import { KINDS, LADDER, liveUserFloors, routeDomains, TRAITS } from './lib/route-table.mjs';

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

function closeOpenHaikuRoutes(cwd) {
  try {
    closeHaikuRoutes(cwd);
  } catch (error) {
    console.error(`an earlier haiku route stays open: ${error.message}`);
  }
}

const cwd = process.cwd();
try {
  const input = readInput(process.argv.slice(2));
  const outcomes = readOutcomes();
  const { model, effort, rule, reason } = raiseToUserFloors(route(input, outcomes, new Date().toISOString().slice(0, 10)), outcomes, input);
  addRoute(cwd, { kind: input.kind, domain: input.domain, judgment: input.traits.includes('judgment') ? 'yes' : 'no', model, effort, rule });
  console.log(JSON.stringify({ model, effort, reason }));
} catch (error) {
  console.error(error.message);
  closeOpenHaikuRoutes(cwd);
  process.exit(1);
}
