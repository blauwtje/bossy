import process from 'node:process';
import { parseArgs } from 'node:util';
import { ROOT } from './lib/root.mjs';
import { createReport } from './lib/report.mjs';
import { createRepository } from './lib/repository.mjs';
import { checkSkillFrontmatter } from './checks/skill-frontmatter.mjs';
import { checkAgentFrontmatter } from './checks/agent-frontmatter.mjs';
import { checkMarkdownReferences } from './checks/markdown-references.mjs';
import { checkPluginValidate } from './checks/plugin-validate.mjs';
import { checkScriptSyntax } from './checks/script-syntax.mjs';
import { checkScriptTests } from './checks/script-tests.mjs';
import { checkPluginVersion } from './checks/plugin-version.mjs';
import { checkPluginShape } from './checks/plugin-shape.mjs';
import { checkUnusedExports } from './checks/unused-exports.mjs';
import { checkSharedConstants } from './checks/shared-constants.mjs';
import { checkRoutingTable } from './checks/routing-table.mjs';
import { checkBenchNumbers } from './checks/bench-numbers.mjs';
import { checkScaffoldLeak } from './checks/scaffold-leak.mjs';
import { checkCaseOrigin } from './checks/case-origin.mjs';
import { checkPluginHooks } from './checks/plugin-hooks.mjs';
import { checkTextGrowth } from './checks/text-growth.mjs';
import { checkOtherPluginNames } from './checks/other-plugin-names.mjs';

const MINIMUM_NODE_MAJOR = 22;

const { values } = parseArgs({ options: { static: { type: 'boolean' } } });

const major = Number(process.versions.node.split('.')[0]);
if (major < MINIMUM_NODE_MAJOR) {
  console.error(`node ${process.versions.node} is too old; this verifier needs node ${MINIMUM_NODE_MAJOR} or newer`);
  process.exit(1);
}

const report = createReport();
const repository = createRepository(ROOT);

checkSkillFrontmatter(report, repository);
checkAgentFrontmatter(report, repository);
checkMarkdownReferences(report, repository);
checkPluginValidate(report, repository);
checkScriptSyntax(report, repository);
checkPluginShape(report, repository);
checkUnusedExports(report, repository);
checkSharedConstants(report, repository);
checkRoutingTable(report, repository);
checkBenchNumbers(report, repository);
checkScaffoldLeak(report, repository);
checkCaseOrigin(report, repository);
checkPluginHooks(report, repository);
checkScriptTests(report, repository);
checkOtherPluginNames(report, repository);
if (!values.static) {
  checkPluginVersion(report, repository);
  checkTextGrowth(report, repository);
}

const counts = report.counts();
console.log(`SUMMARY PASS=${counts.PASS} FAIL=${counts.FAIL} WARN=${counts.WARN} UNRUN=${counts.UNRUN}`);
process.exit(counts.FAIL > 0 || counts.UNRUN > 0 ? 1 : 0);
