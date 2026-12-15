import path from 'node:path';
import { CODE_FILE } from './file-classes.mjs';
import { joined, unique } from './words.mjs';

const TYPED_FILE = /\.(?:ts|tsx|mts|cts|vue)$/;
const FULL_RUN_FILE = /(?:^|\/)(?:package\.json|package-lock\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lockb?|tsconfig[^/]*\.json|(?:vitest|jest)\.config\.[^/]+)$/;

function jsRunnerOf(manifest) {
  const script = manifest.scripts?.test ?? '';
  const mentions = (name) => script.includes(name) || name in { ...manifest.dependencies, ...manifest.devDependencies };
  if (/\bnode\b/.test(script) && script.includes('--test')) return 'node';
  if (mentions('vitest')) return 'vitest';
  if (mentions('jest')) return 'jest';
  return script !== '' && !script.includes('no test specified') ? 'npm' : null;
}

function nodeTestCommand(script) {
  const step = script.split(/\s*(?:&&|;|\|\|)\s*/).find((part) => /\bnode\b/.test(part) && part.includes('--test')) ?? script;
  return step.split(/\s+/).filter((token) => token !== '' && !token.includes('*')).join(' ');
}

function jsCommand(runner, { manifest, packageManager: { test, exec } }, related, sources, isFullRun) {
  const fullRuns = { node: test, npm: test, vitest: `${exec} vitest --run`, jest: `${exec} jest` };
  const tests = related.filter((file) => CODE_FILE.test(file));
  const files = runner === 'vitest' || runner === 'jest' ? unique([...sources, ...tests]) : tests;
  if (runner === null) return null;
  if (isFullRun) return fullRuns[runner];
  if (files.length === 0) return null;
  const commands = {
    node: () => `${nodeTestCommand(manifest.scripts.test)} ${joined(tests)}`,
    npm: () => test,
    vitest: () => `${exec} vitest related --run ${joined(files)}`,
    jest: () => `${exec} jest --findRelatedTests ${joined(files)}`
  };
  return commands[runner]();
}

export function testsOf(checkout, related) {
  const { manifest } = checkout;
  const live = checkout.files.filter((file) => file.status !== 'D');
  const fullRunFile = checkout.files.find((file) => FULL_RUN_FILE.test(file.path));
  const jsRunner = jsRunnerOf(manifest);
  const sources = live.filter((file) => !['test', 'config', 'docs'].includes(file.category) && CODE_FILE.test(file.path)).map((file) => file.path);
  const goDirectories = unique(live.filter((file) => file.path.endsWith('.go')).map((file) => path.posix.dirname(file.path))).sort();
  const pythonTests = related.filter((file) => file.endsWith('.py'));
  const found = [
    [jsRunner, jsCommand(jsRunner, checkout, related, sources, fullRunFile !== undefined)],
    ['pytest', pythonTests.length > 0 ? `pytest ${joined(pythonTests)}` : null],
    ['go', goDirectories.length > 0 ? `go test ${goDirectories.map((directory) => (directory === '.' ? '.' : `./${directory}`)).join(' ')}` : null],
    ['cargo', live.some((file) => file.path.endsWith('.rs')) && checkout.listing.has('Cargo.toml') ? 'cargo test' : null]
  ].filter(([, command]) => command !== null);
  const isFullRun = found.some(([runner]) => runner === jsRunner) && fullRunFile !== undefined;
  return {
    runner: found[0]?.[0] ?? jsRunner,
    files: related,
    commands: found.map(([, command]) => command),
    reason: isFullRun ? `${fullRunFile.path} changed, so the full test command runs` : null
  };
}

export function typecheckOf(checkout) {
  if (!checkout.files.some((file) => file.category !== 'docs' && TYPED_FILE.test(file.path))) return null;
  if (checkout.manifest.scripts?.typecheck) return `${checkout.packageManager.run} typecheck`;
  return checkout.listing.has('tsconfig.json') ? `${checkout.packageManager.exec} tsc --noEmit` : null;
}
