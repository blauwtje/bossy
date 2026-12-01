# Landing

## Start of run

- Squash and push leftover `main` commits, then `git pull --ff-only` and `git fetch --prune`.
- Remove every worktree and branch, local and remote, merged into `main` or marked `: gone]` in `git branch -vv`.
- Drop a run-branch stash once `main` has it; keep others.

## Land

- Squash: run `npm run check` once to a log, then `git merge --squash <branch>`.
- Commit the squash unpushed, with each branch `Evidence:` and `Proof:` line in the body.
- Remove a worktree as the last command of its call, because a call starting in it runs nothing.
- Then run `git branch -D <name>`.
- Session push, at session end or on request: run `git reset --soft origin/main`.
- Commit it named for the main change, with the top type (`feat`, then `fix`, then the rest).
- Give the body a line per change and each `Evidence:`, `Proof:` and `Drops:` line.
- Push `main` directly.
