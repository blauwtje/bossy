import fs from 'node:fs';
import { fail } from './fail.mjs';

export function readUsage(files) {
  const runs = [];
  const metas = [];
  for (const file of files) {
    let usage;
    try {
      usage = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (error) {
      fail(`cannot read ${file}: ${error.message}`);
    }
    if (!Array.isArray(usage.runs) || (usage.runs.length === 0 && !usage.meta?.cases?.length)) fail(`${file} has no runs`);
    runs.push(...usage.runs);
    metas.push({ ...usage.meta, arms: new Set(usage.runs.map((run) => run.arm)), covered: [...new Set([...(Array.isArray(usage.meta?.cases) ? usage.meta.cases : []), ...usage.runs.map((run) => run.case)])] });
  }
  return { runs, metas };
}

function checkCaseHashes(metas) {
  const seen = new Map();
  const unknown = new Set();
  for (const meta of metas) {
    const hashes = meta.caseHashes !== null && typeof meta.caseHashes === 'object' ? meta.caseHashes : {};
    for (const name of meta.covered) {
      if (typeof hashes[name] !== 'string') unknown.add(name);
      else seen.set(name, new Set([...(seen.get(name) ?? []), hashes[name]]));
    }
  }
  const differing = [...seen].filter(([, hashes]) => hashes.size > 1).map(([name]) => name).sort();
  if (differing.length > 0) fail(`case hashes differ between usage files, so the runs are not the same cases and are not pooled: ${differing.join(', ')}`);
  return [...unknown].sort();
}

export function unknownCasesLine(metas) {
  const unknown = checkCaseHashes(metas);
  return unknown.length === 0 ? [] : [`Case versions unknown (no hash in the usage file): ${unknown.join(', ')}`];
}
