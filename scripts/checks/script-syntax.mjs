import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import process from 'node:process';
import vm from 'node:vm';
import { assertNoProblems } from '../lib/report.mjs';
import { isModule } from '../lib/repository.mjs';

const PARSER = import.meta.filename;
const FLAGS = ['--experimental-vm-modules', '--disable-warning=ExperimentalWarning'];

const oneLine = (text) => String(text).split('\n').join(' ').trim();

function parseAll(files) {
  const parse = spawnSync(process.execPath, [...FLAGS, PARSER], { input: files.join('\n'), encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (parse.status === 0) return JSON.parse(parse.stdout);
  return [{ file: PARSER, message: `the parser stopped: ${oneLine(`${parse.stdout ?? ''}${parse.stderr ?? ''}`)}` }];
}

function failureOf(file) {
  try {
    new vm.SourceTextModule(fs.readFileSync(file, 'utf8'), { identifier: file });
    return null;
  } catch (error) {
    return { file, message: oneLine(error.message) };
  }
}

export function checkScriptSyntax(report, repository) {
  const files = repository.listedFiles(isModule);
  const javascriptErrors = parseAll(files).map(({ file, message }) => `${repository.relative(file)}: ${message}`);
  assertNoProblems(report, javascriptErrors, files.length, 'javascript syntax', 'every JavaScript module parses');
}

if (process.argv[1] === PARSER) {
  let input = '';
  process.stdin.setEncoding('utf8');
  for await (const chunk of process.stdin) input += chunk;
  const files = input.split('\n').filter((line) => line !== '');
  process.stdout.write(JSON.stringify(files.map(failureOf).filter((failure) => failure !== null)));
}
