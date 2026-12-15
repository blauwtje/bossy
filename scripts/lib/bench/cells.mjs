import fs from 'node:fs';
import { bootstrapInterval, geometricMean, median, present, sum } from '../stats.mjs';

export const unique = (values) => [...new Set(values)].join(', ');
export const money = (value) => (present(value) ? value.toFixed(4) : 'no data');
export const passText = (runs) => `${runs.filter((run) => run.passed).length} of ${runs.length}`;

export const intervalText = (ratios) => {
  if (ratios.length === 0) return 'no data';
  const [low, high] = bootstrapInterval(ratios);
  return `${geometricMean(ratios).toFixed(2)}x [${low.toFixed(2)}, ${high.toFixed(2)}] n=${ratios.length}`;
};

export function lineCell(runs) {
  if (runs.length === 0) return 'no runs';
  const [added, removed] = ['linesAdded', 'linesRemoved'].map((key) => runs.map((run) => run[key]));
  return added.every(present) && removed.every(present) ? `+${median(added)} -${median(removed)}` : 'n/a';
}

export function callCell(runs, key) {
  const total = runs.length === 0 ? null : sum(runs.map((run) => run[key]));
  return total === null ? 'n/a' : String(total);
}

export function modelCell(own, key) {
  if (own.length === 0 || !own.every((run) => Array.isArray(run[key]))) return 'no data';
  return unique(own.flatMap((run) => run[key])) || 'none';
}

export function handOffCell(own) {
  if (own.length === 0 || !own.every((run) => run.handOff)) return 'no data';
  return own.map((run) => run.handOff).join(', ');
}

export const costPerPassingRun = (runs) => {
  const passing = runs.filter((run) => run.passed).length;
  const total = sum(runs.map((run) => run.costUsd));
  return passing === 0 || total === null ? null : total / passing;
};

export const versionText = (metas) => `${unique(metas.map((meta) => meta.date))}, claude ${unique(metas.map((meta) => meta.claudeVersion))}`;
export const verdictOf = (failures) => (failures.length === 0 ? ['MET'] : ['NOT MET', ...failures]);
export const bulletsOf = (lines) => lines.map((line) => `- ${line}`);

export function plainTable(rows, columns) {
  const widths = columns.map((column, index) => Math.max(column.length, ...rows.map((cells) => cells[index].length)));
  return [columns, ...rows].map((cells) => cells.map((cell, index) => cell.padEnd(widths[index])).join('  ').trimEnd()).join('\n');
}

export function markdownTable(rows, columns) {
  const line = (cells) => `| ${cells.join(' | ')} |`;
  return [line(columns), line(columns.map(() => '---')), ...rows.map(line)].join('\n');
}

export function publish(lines, blocks, markdown) {
  console.log(lines.join('\n'));
  if (!markdown) return;
  fs.writeFileSync(markdown, `${blocks.join('\n\n')}\n`);
  console.log(`wrote ${markdown}`);
}
