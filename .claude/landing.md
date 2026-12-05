# Landing

## Start of run

- Push leftover `main` commits squashed, then `git pull --ff-only` and `git fetch --prune`.
- Remove each worktree and branch, local and remote, merged into `main` or marked `: gone]` in `git branch -vv`.
- Drop a run-branch stash once `main` has it; keep others.

## Land

- Squash: run `npm run check` once to a log, then `git merge --squash <branch>`.
- Commit the squash unpushed, with each branch `Evidence:` and `Proof:` line.
- Remove a worktree as the last command of its call.
- Then run `git branch -D <name>`.
- Session push, at session end or on request: run `git reset --soft origin/main`.
- Name that commit for the main change, with the top type (`feat`, then `fix`, then the rest).
- Body: a line per change and each `Evidence:`, `Proof:` and `Drops:` line.
- Push `main` directly.
