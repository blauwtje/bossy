import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './lib/root.mjs';

const DELEGATE = 'You are the lead from here on: route work only to bossy:builder, bossy:researcher and bossy:checker, and send each Agent call with run_in_background: false, so this session keeps its model.';
const FRONTMATTER = /^---\n[\s\S]*?\n---\n/;
const PLUGIN_PATH = /\$\{CLAUDE_PLUGIN_ROOT\}(\/[^\s`"']*)/g;

const agent = fs.readFileSync(path.join(ROOT, 'agents/orchestrator.md'), 'utf8').replaceAll('\r\n', '\n');
const body = agent.replace(FRONTMATTER, '').replace(PLUGIN_PATH, (_, rest) => `${ROOT}${rest}`);
process.stdout.write(`${body.trim()}\n\n${DELEGATE}\n`);
