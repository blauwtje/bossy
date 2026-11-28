---
name: ship
description: "Pushes, opens, watches and merges pull requests, fixing failing checks, conflicts and review comments. Use when the user says 'ship it' or 'open a PR', or asks to push, watch or merge. Not for releases."
argument-hint: "[pull request numbers]"
model: sonnet
effort: medium
---

# Ship

**Nothing leaves the machine without a yes.** A push or merge cannot be taken back. Ask one question for the push with its pull request and one for the merge; the first yes also covers the fix pushes and the review replies to that pull request. Then carry it through until the checks pass, every comment is answered and it merges cleanly, or only the user can decide.

Read `${CLAUDE_PLUGIN_ROOT}/BASE.md` first.

## Ask

Confirm the target. Give three lines: what changed, what you verified, what is left. Offer a push with a pull request, naming its assignee, labels, project and milestone, or a merge, naming the worktrees and branches it removes. Offer a push alone only when a pull request exists or the user asks for it. File no follow-up issue before a yes.

## Prepare

- Commit a dirty tree as ordered commits and show their subjects. Change a pushed commit only with a new commit.
- Title the pull request like recent commit subjects, follow the repository's template and keep the body under 40 lines: why, scope, how it was verified, `Closes #<n>`.
- Set assignee, labels, project, milestone and linked issue only as recent merged pull requests show (`gh pr list --state merged --limit 5 --json assignees,labels,projectItems,milestone`).
- Before a push or merge, run the check the project's CLAUDE.md, README or CI names, such as `npm run check`. Push nothing when it fails.

## Merge

Wait for the checks in the background, at most 20 minutes. Merge, then read the state back. For several pull requests, drop a failing one and merge stacked ones from the bottom up, stopping at the first failure. Then remove this session's worktrees and local branches whose pull request is MERGED and whose worktree is clean (`git worktree remove`, `git branch -D`, `git fetch --prune`).

## Watch

Read the state with `gh pr view <n> --json mergeable,statusCheckRollup,reviews,comments`. Work in this order and push one round's fixes together:

1. **Conflicts.** Resolve each file from its markers, regenerate a lockfile with the package manager, run the check, and push a merge commit, not a rebase.
2. **Failing checks.** Read the log, run the formatter, and fix only failures inside the diff. Send a code fix to a fresh `exo:builder` that writes a failing test first.
3. **Comments.** Act only on what you agree with, and send code changes to `exo:builder`. Ask before acting on a security, data or high-severity finding. Write each reply to `<scratch>/reply-<n>.md` and post it after the fix is pushed, citing the commit.

Run `gh pr ready <n>` when it is a draft.

## When stuck

| Situation | Do |
|---|---|
| It passes locally and fails in CI | Compare versions, environment and base commit first. |
| A hook or check blocks the push | Fix the cause. |
| A comment asks for a change you disagree with | Reply with your reason; leave the code. |
| A fix needs a product decision | Stop and ask. |

## Report

```text
Merged #42. 2 fixes pushed (a1b2c3d..e4f5a6b): a lint error and a missing null check.
Comments: 3 answered, 1 left for you: the reviewer wants the delimiter configurable.
```

Next: `exo:learn`, when the user corrected this run.
