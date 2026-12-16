# Waves

- Ready tasks sharing no path in `Files:` run up to 5 at once: `bossy wave start <topic> <n>...` prints `<n> ready <worktree>`, where a fresh `bossy:builder` builds and commits, or `<n> built`, already done.
- When the user has staged files, build the tasks one by one.
- A task changing a lockfile deletes the linked `node_modules` or `.venv` and installs there.
- Then `bossy wave land <topic> <n>...`: a `CONFLICT` task's worktree and branch are removed, so rerun `start` and `land` for it alone; a `BLOCKED` one follows "When stuck".
- Before the next wave, run each landed task's proof on the merged code, then the commit check once; when that fails, run it at each wave commit to find the task.
- A failing task follows "A failed proof".
