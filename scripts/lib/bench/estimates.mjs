import fs from 'node:fs';
import path from 'node:path';
import { mean, present, sum } from '../stats.mjs';
import { baseOf, INTERLEAVED_ARMS, LEAD_ARMS } from './arms.mjs';

const PLANNED_ARMS = { both: ['bare', 'bossy'], bossy: ['bossy'], bare: ['bare'], passive: ['passive'], 'bare-passive': ['bare', 'passive'] };
const LEADS_PRICES = '20261212T215222Z-claude-opus-5-5-interleaved.json';
export const BARE_PRICE_FACTORS = { 'opus-medium': 1, 'sonnet-medium': 1 };

export function pastRunCost(options) {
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

const lineCount = (file) => (fs.existsSync(file) ? (fs.readFileSync(file, 'utf8').match(/\n/g) ?? []).length : 0);

export function interleavedEstimate(options, cases) {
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

export function leadsEstimate(options, cases) {
  const file = path.join(options['eval-dir'], 'data', LEADS_PRICES);
  if (!fs.existsSync(file)) return { file, total: undefined };
  const { runs } = JSON.parse(fs.readFileSync(file, 'utf8'));
  const costOf = (name, arm) => mean(runs.filter((run) => baseOf(run.case) === name && run.arm === arm).map((run) => run.costUsd));
  const bareFactor = sum(Object.values(BARE_PRICE_FACTORS));
  const perRound = sum(cases.map((name) => {
    const [bare, bossy] = [costOf(name, 'bare'), costOf(name, 'bossy')];
    const pluginArms = Object.values(LEAD_ARMS).filter(({ hasPlugin }) => hasPlugin).length;
    return bare === null || bossy === null ? null : pluginArms * bossy + bareFactor * bare;
  }));
  return { file, total: perRound === null ? undefined : perRound * Number(options.runs) };
}
