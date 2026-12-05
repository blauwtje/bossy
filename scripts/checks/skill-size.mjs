import path from 'node:path';
import { assertNoProblems } from '../lib/report.mjs';
import { isFile } from '../lib/repository.mjs';

const MAXIMUM_LINES = 500;
const ALLOWED_SCRIPTS = new Set(['rules.mjs', 'orchestrate-prompt.mjs']);
const SCRIPT_NAME = /[A-Za-z0-9_-]+\.(?:mjs|cjs|js|ts|py|sh|bash|rb|go|ps1)\b/g;

function problemsOf(repository, skill) {
  const files = repository.walk(path.join(repository.skillsRoot, skill), () => true);
  const skillFile = repository.skillFile(skill);
  const problems = [];
  if (isFile(skillFile)) {
    const count = repository.lines(skillFile).length;
    if (count > MAXIMUM_LINES) problems.push(`${repository.relative(skillFile)} holds ${count} lines, over ${MAXIMUM_LINES}`);
  } else {
    problems.push(`${repository.relative(skillFile)} is missing`);
  }
  for (const file of files.filter((entry) => !entry.endsWith('.md'))) {
    problems.push(`${repository.relative(file)} is not a .md file`);
  }
  for (const file of files.filter((entry) => entry.endsWith('.md'))) {
    const names = new Set((repository.text(file).match(SCRIPT_NAME) ?? []).filter((name) => !ALLOWED_SCRIPTS.has(name)));
    for (const name of names) problems.push(`${repository.relative(file)} names the script ${name}`);
  }
  return problems;
}

export function checkSkillSize(report, repository) {
  const skills = repository.skillNames();
  const problems = skills.flatMap((skill) => problemsOf(repository, skill));
  assertNoProblems(
    report,
    problems,
    skills.length,
    'skill size',
    `every SKILL.md holds at most ${MAXIMUM_LINES} lines, every skill folder only .md files and names no script`
  );
}
