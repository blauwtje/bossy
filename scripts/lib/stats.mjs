function chooseCount(total, picked) {
  let count = 1;
  for (let step = 1; step <= picked; step += 1) count = (count * (total - picked + step)) / step;
  return count;
}

export function signTest(wins, losses) {
  const total = wins + losses;
  let tail = 0;
  for (let successes = 0; successes <= Math.min(wins, losses); successes += 1) tail += chooseCount(total, successes);
  return Math.min(1, (2 * tail) / 2 ** total);
}

export const present = (value) => typeof value === 'number' && Number.isFinite(value);
export const sum = (values) => (values.every(present) ? values.reduce((total, value) => total + value, 0) : null);
export const mean = (values) => (values.length === 0 || sum(values) === null ? null : sum(values) / values.length);

export function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

export const BOOTSTRAPS = 10000;

function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const geometricMean = (ratios) => Math.exp(ratios.reduce((total, ratio) => total + Math.log(ratio), 0) / ratios.length);

export function bootstrapInterval(ratios) {
  const random = seededRandom(1);
  const estimates = [];
  for (let round = 0; round < BOOTSTRAPS; round += 1) {
    estimates.push(geometricMean(ratios.map(() => ratios[Math.floor(random() * ratios.length)])));
  }
  estimates.sort((a, b) => a - b);
  return [estimates[Math.floor(0.025 * (BOOTSTRAPS - 1))], estimates[Math.ceil(0.975 * (BOOTSTRAPS - 1))]];
}
