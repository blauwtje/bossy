# exo

Source of the plugin `exo`; see `CONTRIBUTING.md`.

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

- Keep the main checkout on `main`, because exo loads in place from here.
- Run every edit in a worktree under `.claude/worktrees/`.
- The lead (main session) plans, reads a named file and makes a one-file, one-concern edit.
- Send parallel parts, fresh-context work and every review to a fresh subagent, one concern each.
- A subagent that edits works in a worktree.
- Read `.claude/landing.md` before the start-of-run cleanup, a squash, a worktree removal, a branch delete or a session push.
- Never ask where to commit or about a pull request.
- `.claude/landing.md` says where work lands.
- Outside a run, only the lead writes `CHANGELOG.md`.
- After a report changed exo, tell the user a new session runs it and `/reload-plugins` updates only the open one.

## Editing

- A subagent reads `BASE.md` before it changes or reviews a skill, agent or check.
- Before a change to a skill, agent, `BASE.md`, `CODE.md` or the README lands, a fresh reviewer checks it against `## The standard` in `CONTRIBUTING.md`.
- Fix proven gaps from that review in one pass.
- A bare skill name in a skill or prompt means `exo:<name>`.
- Change a skill only after a real session went wrong, and remove rather than add.
- Make a skill user-only when the user starts it by hand more often than the model loads it right.
- Make a skill user-only when it leaves the machine.

## Release

- Add one line per change under `## Unreleased` in `CHANGELOG.md`.
- Put it in `### Added`, `### Changed`, `### Fixed` or `### Removed`.
- Raise no version.
- For a release, run `gh workflow run release.yml`.
- Never run `npm run bump`, `git tag v<version>` or `gh release create`, which collide with the workflow's version.
