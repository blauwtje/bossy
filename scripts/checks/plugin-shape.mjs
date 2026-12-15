import fs from 'node:fs';
import path from 'node:path';
import { assertNoProblems } from '../lib/report.mjs';
import { posixRelative } from '../lib/repository.mjs';
import { README_FILE } from '../lib/root.mjs';

const FENCE = /^```/m;
const SKILL_DIR_PATH = /\$\{CLAUDE_SKILL_DIR\}(\/[^\s"'`)]*)/g;
const SCRIPT = /\.(mjs|js|cjs)$/;
const SCRIPT_FOLDER = /^(scripts|tests|evals(?:-cost)?\/[^/]+\/hidden)\//;
const SCRIPT_NAME = /[A-Za-z0-9_-]+\.(?:mjs|cjs|js|ts|py|sh|bash|rb|go|ps1)\b/g;
const ALLOWED_SCRIPTS = new Set(['orchestrate-prompt.mjs', 'cover.mjs', 'diff-scope.mjs', 'run-proof.mjs', 'gain.mjs', 'mode.mjs', 'rules.mjs', 'route.mjs', 'wave.mjs']);
const MAXIMUM_LINES = 500;

function bodyOf(lines) {
  if (lines[0] !== '---') return lines;
  const end = lines.indexOf('---', 1);
  return end === -1 ? [] : lines.slice(end + 1);
}

function firstFilled(lines, from = 0) {
  return lines.findIndex((line, index) => index >= from && line.trim() !== '');
}

function titleProblem(name, body) {
  const title = firstFilled(body);
  return title !== -1 && body[title].startsWith('# ') ? [] : [`${name} does not open with a # title`];
}

function skillFileProblems(repository, folder) {
  return repository.walk(folder, () => true).flatMap((file) => {
    const name = repository.relative(file);
    if (!file.endsWith('.md')) return [`${name} is not a .md file`];
    const text = repository.text(file);
    const scripts = new Set((text.match(SCRIPT_NAME) ?? []).filter((script) => !ALLOWED_SCRIPTS.has(script)));
    const targets = new Set([...text.matchAll(SKILL_DIR_PATH)].map((match) => match[1]));
    return [
      ...[...scripts].map((script) => `${name} names the script ${script}`),
      ...[...targets]
        .filter((target) => !fs.existsSync(path.join(folder, target)))
        .map((target) => `${name} names \${CLAUDE_SKILL_DIR}${target}, which does not exist`)
    ];
  });
}

function skillProblems(repository, skill) {
  const folder = path.join(repository.skillsRoot, skill);
  const file = repository.skillFile(skill);
  const name = repository.relative(file);
  if (!fs.existsSync(file)) return [`${name} is missing`];
  const lines = repository.lines(file);
  const body = bodyOf(lines);
  const text = body.join('\n');
  const problems = titleProblem(name, body);
  if (lines.length > MAXIMUM_LINES) problems.push(`${name} holds ${lines.length} lines, over ${MAXIMUM_LINES}`);
  if (problems.length === 0) {
    const opener = firstFilled(body, firstFilled(body) + 1);
    if (opener === -1 || !body[opener].startsWith('**')) problems.push(`${name} does not open its first paragraph with a bold rule`);
  }
  if (!FENCE.test(text)) problems.push(`${name} holds no example in a code block`);
  for (const reference of repository.markdownIn(path.join('skills', skill, 'references'))) {
    const link = posixRelative(folder, reference);
    if (!text.includes(`(${link})`)) problems.push(`${repository.relative(reference)} is not linked from ${name}`);
  }
  return [...problems, ...skillFileProblems(repository, folder)];
}

function agentProblems(repository, file) {
  const name = repository.relative(file);
  const body = bodyOf(repository.lines(file));
  const problems = titleProblem(name, body);
  if (!FENCE.test(body.join('\n'))) problems.push(`${name} holds no report example in a code block`);
  return problems;
}

export function checkPluginShape(report, repository) {
  const skills = repository.skillNames();
  const agents = repository.markdownIn('agents');
  const strayScripts = repository.listedFiles((entry) => SCRIPT.test(entry) && !SCRIPT_FOLDER.test(entry))
    .map((file) => `${repository.relative(file)} is a script outside scripts/ and tests/`);
  const readme = fs.existsSync(repository.join(README_FILE)) ? repository.text(repository.join(README_FILE)) : '';
  const linkable = [
    ...skills.map((skill) => repository.relative(repository.skillFile(skill))),
    ...agents.map((file) => repository.relative(file))
  ];
  const unlinkedFromReadme = linkable.filter((file) => !readme.includes(`](${file})`)).map((file) => `README.md does not link ${file}`);
  const problems = [
    ...skills.flatMap((skill) => skillProblems(repository, skill)),
    ...agents.flatMap((file) => agentProblems(repository, file)),
    ...unlinkedFromReadme,
    ...strayScripts
  ];
  assertNoProblems(
    report,
    problems,
    skills.length + agents.length,
    'plugin shape',
    `every skill opens with a title and a bold rule, holds an example, stays within ${MAXIMUM_LINES} lines, holds only .md files that name no script and only existing \${CLAUDE_SKILL_DIR} paths, every agent shows a report, README.md links every skill and agent, and every script sits under scripts/ or tests/`
  );
}
