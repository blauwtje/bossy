import { LADDER } from './route-table.mjs';

const DAY = 86400000;
const UP_FAILS = 2;
const UP_DAYS = 90;
const DOWN_PASSES = 5;
const DOWN_DAYS = 30;
const SIZE_FILES = 3;
const SIZE_LINES = 40;
const COUPLED_MODULES = 3;
const RULES = {
  R1: { model: 'opus', floor: 'opus/medium', says: 'judgment work' },
  R2: { model: 'opus', floor: 'opus/medium', says: 'risk of security or data' },
  R3: { model: 'opus', floor: 'opus/medium', says: 'unknown cause without a full proof' },
  R4: { model: 'haiku', floor: 'haiku/low', says: 'mechanical change with a full proof' },
  R5: { model: 'sonnet', floor: 'sonnet/low', says: 'ordinary build' }
};

const ruleOf = (s) => {
  if (s.judgment === 'yes') return 'R1';
  if (s.risk !== 'none') return 'R2';
  if (s.cause === 'unknown' && s.proof !== 'full') return 'R3';
  if (s.mechanical === 'yes' && s.proof === 'full' && s.cause === 'known') return 'R4';
  return 'R5';
};

const pointsOf = (s) => [
  s.files > SIZE_FILES || s.lines > SIZE_LINES,
  s.modules >= COUPLED_MODULES,
  s.proof !== 'full',
  s.cause === 'unknown',
  s.risk !== 'none'
].filter(Boolean).length + s.fails;

const efforts = (model) => LADDER.filter((pair) => pair.startsWith(`${model}/`)).map((pair) => pair.split('/')[1]);
const higher = (pair, other) => (LADDER.indexOf(pair) >= LADDER.indexOf(other) ? pair : other);
const isoDaysBefore = (today, days) => new Date(Date.parse(today) - days * DAY).toISOString().slice(0, 10);

function startPair(rule, points) {
  const { model, floor } = RULES[rule];
  const steps = efforts(model);
  const effort = model === 'opus' ? ['low', 'medium', 'high', 'xhigh'][Math.min(points, 3)] : steps[Math.min(points, steps.length - 1)];
  return higher(`${model}/${effort}`, floor);
}

function memoryStep(rule, start, outcomes, today) {
  const own = outcomes.filter((entry) => entry.rule === rule);
  const within = (days) => own.filter((entry) => entry.date >= isoDaysBefore(today, days));
  const at = (entries, pairs) => entries.filter((entry) => pairs.includes(`${entry.model}/${entry.effort}`));
  const index = LADDER.indexOf(start);
  const modelFails = at(within(UP_DAYS), [start]).filter((entry) => entry.outcome === 'model-fail').length;
  if (modelFails >= UP_FAILS) return LADDER[Math.min(index + 1, LADDER.length - 1)];
  const below = LADDER[index - 1];
  if (!below || LADDER.indexOf(below) < LADDER.indexOf(RULES[rule].floor)) return start;
  const recent = within(DOWN_DAYS);
  const passes = at(recent, [start, below]).filter((entry) => entry.outcome === 'pass' && entry.proof === 'full').length;
  const belowFails = at(recent, [below]).filter((entry) => entry.outcome === 'model-fail').length;
  return passes >= DOWN_PASSES && belowFails === 0 ? below : start;
}

export function route(signals, outcomes, today) {
  const rule = ruleOf(signals);
  const start = startPair(rule, pointsOf(signals));
  const [model, effort] = memoryStep(rule, start, outcomes, today).split('/');
  const moved = `${model}/${effort}` === start ? 'memory kept it' : `memory moved it from ${start}`;
  return { model, effort, rule, reason: `${rule} ${RULES[rule].says}; ${moved}` };
}
