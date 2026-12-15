import { MODEL_FAMILIES } from './usage.mjs';

export const totalOf = (costs) => Object.values(costs).reduce((sum, cost) => sum + cost, 0);

function allot(costs, slots) {
  const total = totalOf(costs);
  const parts = MODEL_FAMILIES.filter((family) => costs[family] > 0).map((family) => {
    const exact = Number((costs[family] * slots / total).toFixed(9));
    return { family, count: Math.floor(exact), remainder: exact % 1 };
  });
  const left = parts.reduce((rest, part) => rest - part.count, slots);
  for (const part of parts.toSorted((a, b) => b.remainder - a.remainder).slice(0, left)) part.count += 1;
  return parts.filter((part) => part.count > 0).sort((a, b) => b.count - a.count);
}

export const shares = (costs) => allot(costs, 100).map(({ family, count }) => ({ family, percent: count }));

export const sumOf = (items, read) => items.reduce((total, item) => total + read(item), 0);
export const tokenText = (number) => number.toLocaleString('en-US');
export const cents = (cost) => `$${(Math.floor(cost * 100 + 1e-9) / 100).toFixed(2)}`;
export const amount = (cost) => `≥${cents(cost)}`;
export const shareText = ({ family, percent }) => `${family[0].toUpperCase()}${family.slice(1)} ${percent}%`;
