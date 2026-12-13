import path from 'node:path';
import process from 'node:process';
import { ROOT } from './lib/root.mjs';
import { scratchDirectory } from './lib/scratch.mjs';

const [argument] = process.argv.slice(2);
const scratch = scratchDirectory();

if (argument === '--scratch') {
  console.log(scratch);
} else {
  const runProof = argument ? `${argument}/../../scripts/run-proof.mjs` : path.join(ROOT, 'scripts/run-proof.mjs');
  console.log([
    '- Never weaken, skip or delete a test to get green; report one that looks wrong.',
    `- Run each proof and check as \`node "${runProof}" [--timeout <s>] -- <command>\` (60 s default); report, never retry, a hanging check (\`TIMEOUT\`); rerun a passed check only after the code it covers changed.`,
    '- A denial or failed pre-check ends the step: report it.',
    '- Write to the user in the request\'s one language, never mixed; keep code and names.',
    `- \`<scratch>\` is \`${scratch}\`; write it double-quoted.`
  ].join('\n'));
}
