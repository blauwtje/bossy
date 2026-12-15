import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { markSession } from './lib/mode.mjs';
import { ROOT } from './lib/root.mjs';

const DELEGATE = 'You are the lead from here on: route work only to bossy:builder, bossy:researcher, bossy:checker and bossy:reviewer, and send each Agent call with run_in_background: false.';
const FRONTMATTER = /^---\n[\s\S]*?\n---\n/;

const args = process.argv.slice(2);
const delegateSections = args.includes('--delegate');
const [sessionId] = args.filter((arg) => arg !== '--delegate');
if (sessionId) {
  try {
    markSession(sessionId);
  } catch (error) {
    process.stderr.write(`orchestrate-prompt: session ${sessionId} not marked, hooks stay at the global mode: ${error.message}\n`);
  }
}

const agent = fs.readFileSync(path.join(ROOT, 'agents/orchestrator.md'), 'utf8').replaceAll('\r\n', '\n');
const body = agent.replace(FRONTMATTER, '');
const routeStart = body.indexOf('\n## Route\n');
if (delegateSections) {
  process.stdout.write(`${body.slice(routeStart).trim()}\n`);
} else {
  const handOff = `Before your first builder or checker call, run \`bossy orchestrate-prompt --delegate\` once and follow it.`;
  process.stdout.write(`${body.slice(0, routeStart).trim()}\n\n${handOff}\n\n${DELEGATE}\n`);
}
