import { LADDER, POINTS, RISKY_DOMAINS, RULES, stepDown, stepUp } from './route-table.mjs';

const DAY = 86400000;
const UP_FAILS = 2;
const UP_DAYS = 90;
const DOWN_PASSES = 5;
const DOWN_DAYS = 30;

const holds = (word, { domain, traits }) => (word === 'risky' ? RISKY_DOMAINS.includes(domain) : traits.includes(word));
const ruleOf = (input) => RULES.find((rule) => rule.when.every((word) => holds(word, input)) && !rule.unless.some((word) => holds(word, input)));
const occurrences = (word, traits) => traits.filter((trait) => trait === word).length;
const pointsOf = (input) => POINTS.reduce((sum, word) => sum + (word === 'failed' ? occurrences(word, input.traits) : Number(holds(word, input))), 0);

const efforts = (model) => LADDER.filter((pair) => pair.startsWith(`${model}/`)).map((pair) => pair.split('/')[1]);
const higher = (pair, other) => (LADDER.indexOf(pair) >= LADDER.indexOf(other) ? pair : other);
const isoDaysBefore = (today, days) => new Date(Date.parse(today) - days * DAY).toISOString().slice(0, 10);

function startPair({ model, floor }, points) {
  const steps = efforts(model);
  const effort = steps[Math.min(points, steps.length - 1)];
  return higher(`${model}/${effort}`, floor);
}

function memoryStep(rule, start, outcomes, today) {
  const own = outcomes.filter((entry) => entry.rule === rule.id);
  const within = (days) => own.filter((entry) => entry.date >= isoDaysBefore(today, days));
  const at = (entries, pairs) => entries.filter((entry) => pairs.includes(`${entry.model}/${entry.effort}`));
  const modelFails = at(within(UP_DAYS), [start]).filter((entry) => entry.outcome === 'model-fail').length;
  if (modelFails >= UP_FAILS) return stepUp(start) ?? start;
  const below = stepDown(start);
  if (!below || LADDER.indexOf(below) < LADDER.indexOf(rule.floor)) return start;
  const recent = within(DOWN_DAYS);
  const passes = at(recent, [start, below]).filter((entry) => entry.outcome === 'pass' && entry.proof === 'full').length;
  const belowFails = at(recent, [below]).filter((entry) => entry.outcome === 'model-fail').length;
  return passes >= DOWN_PASSES && belowFails === 0 ? below : start;
}

export function startRoute(input) {
  const rule = ruleOf(input);
  return { rule, pair: startPair(rule, pointsOf(input)) };
}

export function route(input, outcomes, today) {
  const { rule, pair: start } = startRoute(input);
  const [model, effort] = memoryStep(rule, start, outcomes, today).split('/');
  const moved = `${model}/${effort}` === start ? 'memory kept it' : `memory moved it from ${start}`;
  return { model, effort, rule: rule.id, reason: `${rule.id} ${rule.says}; ${moved}` };
}
