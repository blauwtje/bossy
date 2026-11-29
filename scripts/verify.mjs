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
import { checkEmDash } from './checks/em-dash.mjs';
import { checkInvisibleUnicode } from './checks/invisible-unicode.mjs';
import { checkPersonalPaths } from './checks/personal-paths.mjs';
import { checkSentenceLength } from './checks/sentence-length.mjs';
import { checkScriptTests } from './checks/script-tests.mjs';
import { checkPluginVersion } from './checks/plugin-version.mjs';
import { checkSkillSize } from './checks/skill-size.mjs';
import { checkReviewLevel } from './checks/review-level.mjs';
import { checkPluginShape } from './checks/plugin-shape.mjs';
import { checkUnusedExports } from './checks/unused-exports.mjs';
import { checkNoComments } from './checks/no-comments.mjs';
import { checkRoutingTable } from './checks/routing-table.mjs';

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
checkInvisibleUnicode(report, repository);
checkEmDash(report, repository);
checkSentenceLength(report, repository);
checkPersonalPaths(report, repository);
checkSkillSize(report, repository);
checkReviewLevel(report, repository);
checkPluginShape(report, repository);
checkUnusedExports(report, repository);
checkNoComments(report, repository);
checkRoutingTable(report, repository);
checkScriptTests(report, repository);
if (!values.static) checkPluginVersion(report, repository);

const counts = report.counts();
console.log(`SUMMARY PASS=${counts.PASS} FAIL=${counts.FAIL} WARN=${counts.WARN} UNRUN=${counts.UNRUN}`);
process.exit(counts.FAIL > 0 || counts.UNRUN > 0 ? 1 : 0);
