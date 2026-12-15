import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { quoteWord } from './shell-quote.mjs';

const NOISY_COMMANDS = ['npm test', 'npm run test', 'npm run build', 'node --test', 'npx vitest', 'npx jest', 'pytest', 'cargo test', 'cargo build', 'go test', 'go build'];
const HEAD_COMMANDS = ['git diff'];
const SHELL_OPERATOR = /[|;&><`\n]|\$\(/;
const RUN_PROOF = fileURLToPath(new URL('../run-proof.mjs', import.meta.url));
export const DEFAULT_TIMEOUT_MS = Number(process.env.BASH_DEFAULT_TIMEOUT_MS) || 120000;
const RUN_PROOF_HEADROOM_SECONDS = 5;

const startsWithAny = (command, prefixes) => prefixes.some((prefix) => command === prefix || command.startsWith(prefix + ' '));

export function trimmedInput(input) {
  if (input === null || typeof input !== 'object' || input.run_in_background === true) return null;
  const command = typeof input.command === 'string' ? input.command.trim() : '';
  const isHead = startsWithAny(command, HEAD_COMMANDS);
  if (SHELL_OPERATOR.test(command) || !(isHead || startsWithAny(command, NOISY_COMMANDS))) return null;
  const seconds = Math.floor((Number(input.timeout) || DEFAULT_TIMEOUT_MS) / 1000) - RUN_PROOF_HEADROOM_SECONDS;
  if (seconds < 1) return null;
  return { ...input, command: `node ${quoteWord(RUN_PROOF, false)} --log${isHead ? ' --head' : ''} --timeout ${seconds} -- ${quoteWord(command, false)}` };
}
