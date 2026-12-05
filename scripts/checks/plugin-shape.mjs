import fs from 'node:fs';
import { assertNoProblems } from '../lib/report.mjs';
import { README_FILE } from '../lib/root.mjs';

const FENCE = /^```/m;
const SCRIPT = /\.(mjs|js|cjs)$/;
const SCRIPT_FOLDER = /^(scripts|tests|evals\/[^/]+\/hidden)\//;

function bodyOf(lines) {
  if (lines[0] !== '---') return lines;
  const end = lines.indexOf('---', 1);
  return end === -1 ? [] : lines.slice(end + 1);
}

const firstFilled = (lines) => lines.findIndex((line) => line.trim() !== '');

function titleProblem(name, body) {
  const title = firstFilled(body);
  return title !== -1 && body[title].startsWith('# ') ? [] : [`${name} does not open with a # title`];
}

function agentProblems(repository, file) {
  const name = repository.relative(file);
  const body = bodyOf(repository.lines(file));
  const problems = titleProblem(name, body);
  if (!FENCE.test(body.join('\n'))) problems.push(`${name} holds no report example in a code block`);
  return problems;
}

export function checkPluginShape(report, repository) {
  const agents = repository.markdownIn('agents');
  const strayScripts = repository.listedFiles((entry) => SCRIPT.test(entry) && !SCRIPT_FOLDER.test(entry))
    .map((file) => `${repository.relative(file)} is a script outside scripts/ and tests/`);
  const readme = fs.existsSync(repository.join(README_FILE)) ? repository.text(repository.join(README_FILE)) : '';
  const linkable = agents.map((file) => repository.relative(file));
  const unlinkedFromReadme = linkable.filter((file) => !readme.includes(`](${file})`)).map((file) => `README.md does not link ${file}`);
  const problems = [
    ...agents.flatMap((file) => agentProblems(repository, file)),
    ...unlinkedFromReadme,
    ...strayScripts
  ];
  assertNoProblems(
    report,
    problems,
    agents.length,
    'plugin shape',
    'every agent opens with a title and shows a report, README.md links every agent, and every script sits under scripts/ or tests/'
  );
}
