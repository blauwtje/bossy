import process from 'node:process';
import { scratchDirectory } from './lib/scratch.mjs';

const [flag] = process.argv.slice(2);
const scratch = scratchDirectory();

if (flag === '--scratch') {
  console.log(scratch);
} else {
  console.log([
    '- Never weaken, skip or delete a test to get green; report one that looks wrong.',
    '- Run each proof and check as `bossy run-proof [--timeout <s>] -- <command>` (60 s default); report, never retry, a hanging check (`TIMEOUT`); rerun a passed check only after the code it covers changed.',
    '- A denial or failed pre-check ends the step: report it.',
    '- Write to the user in the request\'s one language, never mixed; keep code and names.',
    `- \`<scratch>\` is \`${scratch}\`; write it double-quoted.`
  ].join('\n'));
}
