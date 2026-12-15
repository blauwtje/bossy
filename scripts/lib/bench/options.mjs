import { fail } from './fail.mjs';

const USAGE = 'usage: node scripts/bench.mjs [run|report|compare|regrade] [--model <id>] [--effort <level>] [--runs <n>] [--jobs <n>] [--arm both|bossy|bare|passive|bare-passive|interleaved|leads] [--case <glob>[,<glob>...]] [--eval-dir <dir>] [--max-cost-usd <usd>] [--max-minutes <minutes>] [--skill-effort] [--keep-traces] [--dry-run] [--yes]';
const LIMITS = { 'max-cost-usd': 10, 'max-minutes': 30 };
const DEFAULTS = { model: 'claude-opus-5-5', effort: 'high', runs: '3', jobs: '1', arm: 'both', case: null, 'eval-dir': 'evals-cost', 'max-cost-usd': String(LIMITS['max-cost-usd']), 'max-minutes': String(LIMITS['max-minutes']) };

export function parseArgs(argv) {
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
