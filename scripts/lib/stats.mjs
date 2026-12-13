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
