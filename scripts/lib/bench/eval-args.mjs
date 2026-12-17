import { groupArms, RUN_KEYS, SUFFIX } from './arms.mjs';
import { caseGlob, tagArgs } from './cases.mjs';

export const bareFolder = (options, arm) => (options.arm === 'leads' ? 'bare' : arm);

function evalCommand({ target, evalDir, model, outputDir, runs, jobs, cap, isOneArm, selection }) {
  return [
    'plugin', 'eval', target, '--eval-dir', evalDir, '--scaffold', '--trust-plugin', '--no-publish', '--keep-temp',
    '--model', model, '--allow-tools', 'Bash', 'Edit', 'Write', 'Agent', 'Skill',
    '--output-dir', outputDir, '--runs', runs, '-j', jobs, '--max-cost-usd', cap,
    ...(isOneArm ? ['--ablation', 'none'] : []),
    ...selection
  ];
}

export function evalArgs(options, outputDir, target) {
  const glob = caseGlob(options);
  return evalCommand({
    target: target ?? '.', evalDir: target === null ? options['eval-dir'] : 'bare', model: options.model, outputDir,
    runs: options.runs, jobs: options.jobs, cap: options['max-cost-usd'], isOneArm: RUN_KEYS[options.arm] === 'with',
    selection: [...tagArgs(options), ...(glob === null ? [] : ['--case', glob])]
  });
}

export function groupArgs(options, { arm, name, dir }, target, budget) {
  const isBossy = groupArms(options)[arm].hasPlugin;
  return evalCommand({
    target: isBossy ? '.' : target, evalDir: isBossy ? options['eval-dir'] : bareFolder(options, arm), model: groupArms(options)[arm].model, outputDir: dir,
    runs: '1', jobs: '1', cap: String(Math.floor(budget * 10000) / 10000), isOneArm: isBossy,
    selection: ['--case', isBossy ? name + SUFFIX : name]
  });
}
