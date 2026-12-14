# bossy

Source of the plugin `bossy`; see `CONTRIBUTING.md`.

## Commands

```
node --import ./tests/clean-run-env.mjs --test tests/<name>.test.mjs  # one test file
npm run check  # full gate
npm run validate:static  # commit check
```

- `npm run check` gates every commit and ends clean with `SUMMARY` and `FAIL=0 WARN=0 UNRUN=0`.
- Plan tasks use `Commit check: npm run validate:static`.
- `npm run check` is the plan's one Success criterion.

## Workflow

- Keep the main checkout on `main`, because bossy loads in place from here.
- Run every edit in a worktree under `.claude/worktrees/`.
- The lead (main session) plans, reads a named file and makes a one-file, one-concern edit.
- Send parallel parts, fresh-context work and every review to a fresh subagent, one concern each.
- A subagent that edits works in a worktree.
- Read `.claude/landing.md` before the start-of-run cleanup, a squash, a worktree removal, a branch delete or a session push.
- Never ask where to commit or about a pull request.
- `.claude/landing.md` says where work lands.
- Outside a run, only the lead writes `CHANGELOG.md`.
- After a report changed bossy, tell the user a new session runs it and `/reload-plugins` updates only the open one.

## Format

- Write agent, skill, rule and `CLAUDE.md` text as one rule per line.
- Write each rule on one line, as short as possible; never wrap it onto indented lines.
- Keep each new or changed line under 40 words; the `line length` check fails a longer one.
- Name no other plugin, skill repo or person; the `other plugin names` check fails a plugin name.
- Turn a rule into a check, hook or test before writing it as text, then delete the text.
- Keep fixed text or data that two places need in one script or JSON file under `scripts/`.
- Call a script through `${CLAUDE_SKILL_DIR}` in a skill and `${CLAUDE_PLUGIN_ROOT}` in an agent.
- Add a check as `scripts/checks/<name>.mjs` that exports one `check<Name>` function, registered in `scripts/verify.mjs`.
- Test each script in `tests/<name>.test.mjs`.
- Make a failing check name the file and line and say what to do instead.
- Keep hook texts short; a message to the user is one line.
- Name the real failure in a case's `why:`, or write "synthetic, no failure on record".
- Build a case from `case.yaml`, `prompt.md`, `graders/` and, when it needs files, `scaffold.sh`.
- Grade with `tool_used`, `regex` or a file grader before an `llm` judge.
- Report a case's score with model and run count, before and after.
- Write a commit body as bullets, one change each.
- End it with `Evidence:` (seen failing) and `Proof:` (command and result) lines.
- Add a `Drops:` line for what was tried and left out.

## Editing

- Before a change to an agent or the README lands, a fresh reviewer checks it against `## The standard` in `CONTRIBUTING.md`.
- Fix proven gaps from that review in one pass.

## Improving

- Start from a real failure: a session, issue or `gain` finding becomes an eval case before any change.
- On a new Claude model, rerun the evals with and without each skill and agent, and delete text the bare model now does unaided.
- For a skill, ask the user to run blind with-and-without runs (keep or revert) or trigger evals with should-not cases.

## Release

- Add one line per change under `## Unreleased` in `CHANGELOG.md`.
- Put it in `### Added`, `### Changed`, `### Fixed` or `### Removed`.
- Raise no version.
- For a release, run `gh workflow run release.yml`.
- Never run `npm run release -- bump`, `git tag v<version>` or `gh release create`, which collide with the workflow's version.
