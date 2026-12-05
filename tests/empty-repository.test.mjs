import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkAgentFrontmatter } from '../scripts/checks/agent-frontmatter.mjs';
import { checkMarkdownReferences } from '../scripts/checks/markdown-references.mjs';
import { checkPluginShape } from '../scripts/checks/plugin-shape.mjs';
import { checkScriptSyntax } from '../scripts/checks/script-syntax.mjs';
import { checkReviewLevel } from '../scripts/checks/review-level.mjs';
import { checkSkillFrontmatter } from '../scripts/checks/skill-frontmatter.mjs';
import { checkSkillSize } from '../scripts/checks/skill-size.mjs';
import { checkUnusedExports } from '../scripts/checks/unused-exports.mjs';
import { failures } from './check-outcome.mjs';

const CHECKS = {
  checkAgentFrontmatter,
  checkMarkdownReferences,
  checkPluginShape,
  checkReviewLevel,
  checkScriptSyntax,
  checkSkillFrontmatter,
  checkSkillSize,
  checkUnusedExports
};

for (const [name, check] of Object.entries(CHECKS)) {
  test(`${name} fails on a tree with nothing to inspect`, () => {
    const [failure, ...others] = failures(check, {});
    assert.match(failure.detail, /inspected nothing/);
    assert.equal(others.length, 0);
  });
}
