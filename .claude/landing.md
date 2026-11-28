# Landing

## Start of run

- Squash and push leftover `main` commits, then `git pull --ff-only` and `git fetch --prune`.
- Remove every worktree and branch, local and remote, merged into `main` or marked `: gone]` in `git branch -vv`.
- Drop a run-branch stash once `main` has it; keep others.

## Land

- Squash: run `npm run check` once to a log, then `git merge --squash <branch>` and commit with each branch `Evidence:` and `Proof:` line in the body, unpushed.
- Remove a worktree as the last command of its call, then `git branch -D <name>` next, because a call starting in it runs nothing.
- Session push, at session end or on request: `git reset --soft origin/main` and commit named for the main change, with the top type (`feat`, then `fix`, then the rest). The body has a line per change and each `Evidence:`, `Proof:` and `Drops:` line. Push `main` directly.
