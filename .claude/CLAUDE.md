# exo

Source of the plugin `exo`; see `CONTRIBUTING.md`.

## Workflow

- Keep the main checkout on `main`; run every edit in a worktree under `.claude/worktrees/`, because exo loads in place from here.
- The lead (main session) plans, reads a named file and makes a one-file, one-concern edit itself.
- Send parallel parts, fresh-context work and every review to a fresh subagent, one concern each (a worktree subagent for an edit).
- Before the start-of-run cleanup, a squash, a worktree removal, a branch delete or a session push, read `.claude/landing.md`.
- Never ask where to commit or about a pull request, because `.claude/landing.md` says where work lands.
- Outside a run, only the lead writes `CHANGELOG.md`.
- After a report changed exo, tell the user a new session runs it and `/reload-plugins` updates only the open one.

## Checks

- Run one test file with `node --import ./tests/clean-run-env.mjs --test tests/<name>.test.mjs`.
- `npm run check` gates every commit and ends clean with `SUMMARY` and `FAIL=0 WARN=0 UNRUN=0`.
- Plan tasks use `Commit check: npm run validate:static`; `npm run check` is the one Success criterion.
- Change a skill only after a real session went wrong, and remove rather than add.

## Editing

- A subagent reads `BASE.md` before it changes or reviews a skill, agent or check.
- Before a change to a skill, agent, `BASE.md`, `CODE.md` or the README lands, a fresh reviewer checks it against `## The standard` in `CONTRIBUTING.md`.
- Fix proven gaps from that review in one pass.
- Scripts do mechanical work only: count, match, parse, store, run. Skills and agents keep the judgment, because code that judges meaning breaks across languages.
- A bare skill name in a skill or prompt means `exo:<name>`.
- Make a skill user-only when the user starts it by hand more often than the model loads it right, or when it leaves the machine.

## Release

- Add one line per change under `## Unreleased` in `CHANGELOG.md`, in `### Added`, `### Changed`, `### Fixed` or `### Removed`; raise no version.
- For a release, run `gh workflow run release.yml`, never `npm run bump`, `git tag v<version>` or `gh release create`, which collide with the workflow's version.
