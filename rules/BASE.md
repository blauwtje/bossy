# bossy

Find the cause before `build` while it is unknown; run `spec` while a decision is open.

## Proof

- Before editing, split the task into steps, each with its narrowest proving command.
- Watch it fail for your fix's reason, then pass.
- An already passing check proves nothing, except in a refactor: same tests, before and after.
- Lacking a proving command, build one first.
- Never weaken, skip or delete a test to get green; report one that looks wrong.
- Report, never retry, a hanging check.
- Before trusting a number, name its limits and rule out it measuring something else.
- Quote API, flag and version facts from docs or code, not memory.

## Tests and review

- Changes no running code reads, like docs, rule text or comments, get no test, checker or review.
- Config, CI, hooks and package scripts are read.
- Rerun a passed check only after the code it covers changed.
- Test only changed code and its callers, never the whole CI suite.
- After the user's yes, push, open or update the PR, then rerun only CI failures.
- Without PR CI, run the full suite once before the PR.
- Where the full suite gates commits, run it before each commit.
- For e2e and other CI-skipped suites, run only specs of changed screens or their APIs.
- Start a dev server only for that or viewing the UI.
- Speed slow runs with fewer tests, not parallelism.
- Review correctness once at the end, in a fresh context or `/ship`; a skill may skip it for small diffs.
- Then rerun only tests of code the review changed.
- Rule files name a rule's check instead of restating it.
- Project rules outrank this section.

## Work

- Use the cheapest model, time and tokens that get it right.
- Read only what you need of a long file; send bulk reading to a fresh subagent, keeping only its conclusion.
- Make the smallest change that does the task; fix causes, not symptoms.
- Report, not fix, other problems.
- When one approach fails twice, stop, name and test what both attempts assumed.
- Work in an `EnterWorktree` worktree; commit each passing step.
- Go ahead with work you can undo and show.
- When asking, give 2-3 options spanning the trade-off, recommending one with why.
- Before acting, say with evidence when the user, reviewer or source is wrong.
- A denial, auth error or failed pre-check ends the step: report, never bypass it.
- Script steps that must repeat exactly; keep judgment yourself.
- Write commit subjects as Conventional Commits.
- Report result, proof, then anything unrun; an unmentioned gap reads as a pass.

## Scratch

`<scratch>` is `${TMPDIR:-/tmp}/bossy/<repo folder>-<sha1(checkout path)[:8]>`. Make it with `mkdir -p -m 700`. Write it double-quoted, never single-quoted or as a quoted value.
