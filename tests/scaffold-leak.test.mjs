import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkScaffoldLeak } from '../scripts/checks/scaffold-leak.mjs';
import { checkOutcome } from './check-outcome.mjs';

const GIT = 'git -c user.name="Jane Doe" -c user.email=user@example.com';
const ANSWER = 'export const answer = computeTheAnswer(input);';

const scaffold = (extra = '') => `#!/usr/bin/env bash
set -euo pipefail
git init -q
mkdir -p src
echo "export const input = 1;" > src/a.js
${extra}
git add -A
${GIT} commit -q -m "chore: initial commit"
`;

const solution = (line = ANSWER) => `#!/usr/bin/env bash
set -euo pipefail
echo '${line}' >> src/a.js
git add -A
${GIT} commit -q -m "fix: solve"
`;

const files = (cases) => Object.fromEntries(Object.entries(cases).flatMap(([name, parts]) => Object.entries(parts).map(([file, text]) => [`evals-cost/${name}/${file}`, text])));
const run = (cases) => checkOutcome(checkScaffoldLeak, files(cases));

test('a scaffold that holds none of its solution passes', () => {
  const result = run({ one: { 'scaffold.sh': scaffold(), 'solution.sh': solution() } });
  assert.equal(result.ok, true, result.detail);
});

test('a scaffold that leaves the answer in a file fails naming the case, line and file', () => {
  const result = run({ one: { 'scaffold.sh': scaffold(`echo '${ANSWER}' > NOTES.md`), 'solution.sh': solution() } });
  assert.equal(result.ok, false);
  assert.match(result.detail, /one scaffold leaks "export const answer = computeTheAnswer\(input\);" in file NOTES\.md/);
});

test('a scaffold that committed the answer and then removed it fails naming git history', () => {
  const history = `echo '${ANSWER}' > gone.txt
git add -A
${GIT} commit -q -m "chore: draft"
git rm -q gone.txt`;
  const result = run({ one: { 'scaffold.sh': scaffold(history), 'solution.sh': solution() } });
  assert.equal(result.ok, false);
  assert.match(result.detail, /one scaffold leaks .* in git history/);
});

test('an added line shorter than 20 characters is not an answer', () => {
  const result = run({ one: { 'scaffold.sh': scaffold('echo "let x = 1;" > NOTES.md'), 'solution.sh': solution('let x = 1;') } });
  assert.equal(result.ok, true, result.detail);
});

test('a scaffold that does not run fails naming the case', () => {
  const result = run({ broken: { 'scaffold.sh': '#!/usr/bin/env bash\nexit 3\n', 'solution.sh': solution() } });
  assert.equal(result.ok, false);
  assert.match(result.detail, /broken scaffold\.sh did not run \(exit 3/);
});

test('twins with one scaffold are checked once, with the solution of the plain case', () => {
  const result = run({
    one: { 'scaffold.sh': scaffold(), 'solution.sh': solution() },
    'one-orchestrate': { 'scaffold.sh': scaffold() }
  });
  assert.equal(result.ok, true, result.detail);
});

test('a scaffold with no solution.sh fails naming the case', () => {
  const result = run({ lone: { 'scaffold.sh': scaffold() } });
  assert.match(result.detail, /lone has no solution\.sh/);
});

test('a repository with no scaffold inspects nothing and fails', () => {
  const result = checkOutcome(checkScaffoldLeak, { 'README.md': 'x\n' });
  assert.equal(result.ok, false);
  assert.match(result.detail, /inspected nothing/);
});

test('a line the solution only moves to another file is not an answer', () => {
  const moved = scaffold(`echo '${ANSWER}' >> src/a.js`);
  const result = run({ one: { 'scaffold.sh': moved, 'solution.sh': `#!/usr/bin/env bash
set -euo pipefail
grep -v 'computeTheAnswer' src/a.js > src/a.tmp && mv src/a.tmp src/a.js
echo '${ANSWER}' > src/b.js
git add -A
${GIT} commit -q -m "refactor: move"
` } });
  assert.equal(result.ok, true, result.detail);
});
