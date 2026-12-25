import process from 'node:process';
import { runTogether } from './lib/run-together.mjs';

const isGreen = await runTogether(['npm', 'test'], [process.execPath, 'scripts/verify.mjs']);
process.exitCode = isGreen ? 0 : 1;
