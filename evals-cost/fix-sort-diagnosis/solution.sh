#!/usr/bin/env bash
set -euo pipefail
cat > src/sortUtil.js <<'JS'
export function byScoreDesc(a, b) {
  return b.score - a.score;
}

export function rankByScore(players) {
  return [...players].sort(byScoreDesc);
}
JS
cat >> test/report.test.js <<'JS'

test('equal scores keep the data order in both views', () => {
  const tied = [
    { name: 'Ann', score: 5 },
    { name: 'Bob', score: 5 },
    { name: 'Cy', score: 5 },
  ];
  assert.deepEqual(leaderboard(tied), ['1. Ann (5)', '2. Bob (5)', '3. Cy (5)']);
  assert.deepEqual(topThree(tied), ['Ann', 'Bob', 'Cy']);
});
JS
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "fix(sort): stable comparator for equal scores"
