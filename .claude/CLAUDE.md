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

## Editing

- Before a change to an agent or the README lands, a fresh reviewer checks it against `## The standard` in `CONTRIBUTING.md`.
- Fix proven gaps from that review in one pass.

## Improving

- Start from a real failure: a session, issue or `gain` finding becomes an eval case before any change.
- Test one hypothesis per change, and keep it only when the eval with and without it scores better.
- Remove rather than add: put new behavior in a check, hook or script (`## The standard` in `CONTRIBUTING.md`), not in more agent or skill text.
- On a new Claude model, rerun the evals with and without each skill and agent, and delete text the bare model now does unaided.
- For a skill, ask the user to run `/darwin-skill` (blind with-and-without runs, keep or revert) or `/skill-creator` (trigger evals with should-not cases); both are user-invocable only.

## Release

- Add one line per change under `## Unreleased` in `CHANGELOG.md`.
- Put it in `### Added`, `### Changed`, `### Fixed` or `### Removed`.
- Raise no version.
- For a release, run `gh workflow run release.yml`.
- Never run `npm run release -- bump`, `git tag v<version>` or `gh release create`, which collide with the workflow's version.
