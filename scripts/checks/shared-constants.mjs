import { assertNoProblems } from '../lib/report.mjs';

const CONSTANT = /^(?:export )?const ([A-Z][A-Z0-9_]+) = (.+);$/;
const isScript = (file) => /^scripts\/.+\.mjs$/.test(file);

export function checkSharedConstants(report, repository) {
  const files = repository.listedFiles(isScript);
  const places = new Map();
  for (const file of files) {
    repository.lines(file).forEach((line, index) => {
      const [, name, value] = CONSTANT.exec(line) ?? [];
      if (!name) return;
      const definition = `${name} = ${value}`;
      places.set(definition, [...(places.get(definition) ?? []), `${repository.relative(file)}:${index + 1}`]);
    });
  }
  const problems = [...places].filter(([, found]) => found.length > 1)
    .map(([definition, found]) => `${found.join(' and ')} both define ${definition}; export it from one and import it in the other`);
  assertNoProblems(report, problems, files.length, 'shared constants', 'no one-line constant has the same name and value in two scripts');
}
