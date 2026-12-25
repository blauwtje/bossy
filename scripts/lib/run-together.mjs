import { spawn } from 'node:child_process';

function start([command, ...args], stdio) {
  const child = spawn(command, args, { stdio, shell: process.platform === 'win32' && command === 'npm' });
  const chunks = [];
  child.stdout?.on('data', (chunk) => chunks.push(chunk));
  child.stderr?.on('data', (chunk) => chunks.push(chunk));
  const finished = new Promise((resolve) => {
    child.on('error', (error) => resolve({ isPassed: false, output: `${command} did not start: ${error.message}\n` }));
    child.on('close', (code) => resolve({ isPassed: code === 0, output: Buffer.concat(chunks).toString('utf8') }));
  });
  return finished;
}

export async function runTogether(shown, held) {
  const running = [start(shown, 'inherit'), start(held, ['ignore', 'pipe', 'pipe'])];
  const [first, second] = await Promise.all(running);
  process.stdout.write(first.output + second.output);
  return first.isPassed && second.isPassed;
}
