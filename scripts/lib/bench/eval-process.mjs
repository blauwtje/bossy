import { spawn } from 'node:child_process';
import process from 'node:process';
import { fail } from './fail.mjs';

const STOP_SIGNALS = ['SIGINT', 'SIGTERM', 'SIGHUP'];
const runningGroups = new Set();

export function runEvalGroup(args, env, timeout, outputDir) {
  return new Promise((resolve) => {
    const child = spawn('claude', args, { stdio: ['ignore', 'inherit', 'inherit'], env, detached: true });
    const killGroup = () => {
      try {
        process.kill(-child.pid, 'SIGKILL');
      } catch (error) {
        if (error.code !== 'ESRCH') throw error;
      }
    };
    const onSignal = (signal) => {
      for (const kill of runningGroups) kill();
      fail(`the bench got ${signal} and killed the eval; its output dir is ${outputDir}`);
    };
    let isTimedOut = false;
    const timer = setTimeout(() => {
      isTimedOut = true;
      killGroup();
    }, timeout);
    for (const signal of STOP_SIGNALS) process.on(signal, onSignal);
    runningGroups.add(killGroup);
    const finish = (result) => {
      clearTimeout(timer);
      runningGroups.delete(killGroup);
      for (const signal of STOP_SIGNALS) process.off(signal, onSignal);
      resolve(result);
    };
    child.on('error', (error) => finish({ error }));
    child.on('exit', (status) => finish({ status, isTimedOut }));
  });
}
