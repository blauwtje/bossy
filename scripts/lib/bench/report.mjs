import process from 'node:process';
import { publish } from './cells.mjs';
import { fail } from './fail.mjs';
import { interleavedReport, leadsReport } from './grouped-reports.mjs';
import { pairReport } from './pair-report.mjs';
import { readUsage } from './usage-files.mjs';

const REPORT_USAGE = 'usage: node scripts/bench.mjs report <usage.json>... [--markdown <file>]';

function parseReportArgs(argv) {
  const files = [];
  let markdown = null;
  for (let index = 0; index < argv.length; index += 1) {
    if (argv[index] === '--markdown') {
      markdown = argv[index + 1];
      index += 1;
      if (!markdown) fail(REPORT_USAGE);
    } else {
      files.push(argv[index]);
    }
  }
  if (files.length === 0) fail(REPORT_USAGE);
  return { files, markdown };
}

export function printReport(argv) {
  const { files, markdown } = parseReportArgs(argv);
  const { runs, metas } = readUsage(files);
  const report = metas.some((meta) => meta.arm === 'interleaved') ? interleavedReport : metas.some((meta) => meta.arm === 'leads') ? leadsReport : pairReport;
  const { lines, blocks, failures } = report(runs, metas);
  publish(lines, blocks, markdown);
  if (failures.length > 0) process.exitCode = 1;
}
