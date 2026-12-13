---
name: build
description: "Builds a planned change task by task, each proof seen failing then passing. Use when the user says 'build this', 'implement X' or 'run the plan'. Not for unknown bugs."
argument-hint: "[plan path]"
allowed-tools: Bash(node "${CLAUDE_SKILL_DIR}/../../scripts/cover.mjs" *) Bash(node "${CLAUDE_SKILL_DIR}/../../scripts/diff-scope.mjs" *) Bash(node "${CLAUDE_SKILL_DIR}/../../scripts/run-proof.mjs" *) Bash(node "${CLAUDE_SKILL_DIR}/../../scripts/rules.mjs" *) Bash(node "${CLAUDE_SKILL_DIR}/../../scripts/wave.mjs" *)
---

# Build

**Red, green, commit: one task per commit.**

## Before the first task

- **Branch.** Use the branch the request names, else the current one.
  on `main`, branch off.
- **Plan.** Commit the plan file when it sits in the checkout
  untracked and not ignored (`git check-ignore` fails), then copy it to `<scratch>/<topic>.md`.
  With no plan, the decided change is one task.
  Run `node "${CLAUDE_SKILL_DIR}/../../scripts/cover.mjs" <plan copy> --proofs`.
  replace each `TRIVIAL PROOF` task's proof in the plan copy with a real one,
  note it under the plan's Log, and go on.
- **Run start.** Note `git rev-parse HEAD` after the plan commit,
  and run the command the plan's Acceptance names: it should fail (red).
- **Baseline.** Run the plan's `Commit check:` once.
  If it fails only because a file a task's `Files:` names does not exist yet, go on.
  any other failure: report `BLOCKED` with the failing lines and stop the run.

## The loop

- Take the first task that no `Plan-task:` trailer in `git log` names (`<topic>/<n>`)
  and whose `Depends on:` tasks have landed.
- Repeat.
- The trailers are the checkpoint: on a resumed run,
  first rerun the last landed task's proof against the real files.
- when it fails, treat that task as not landed and rebuild from it.

1. **Red.** Run the `Proof:`.
   It must fail, unless the task says `Red: none`.
   A proof that passes already means a wrong plan, so send it to `spec`.
   only a refactor passes before and after.
2. **Build.** Do a one-file task with no `Model:` field yourself,
   with the smallest change that fixes it.
   report, not fix, other problems.
   Send any other to a fresh `bossy:builder`
   with the plan copy, task number, checkout and a `<scratch>` report path.
   it does not commit.
   A `Model:` field sets its `model` and `effort`.
   `Files:` and the plan's facts about the code are a guide.
   When only the code moved, build the Acceptance where the code now is,
   red then green, and name the change in the report.
3. **Green.** Run the proof yourself.
   It passes: commit with a `Plan-task: <topic>/<n>` trailer,
   `<topic>` being the plan's file name without `.md`, or the branch name.
   The commit check runs once every task of the wave has landed, before the next wave starts.
   For a regression fix, then revert only the fix (keep the new test):
   the proof must fail.
   restore the fix.
   A proof still green there misses the fix: strengthen the test.

## When stuck

| Situation | Do |
|---|---|
| `BLOCKED` | Report the reason, stop that task, and go on with independent tasks. |
| `NEEDS ANSWER` | Ask the user, then resend the task. |
| `PLAN WRONG` | Note it in the plan and hand it to `spec`. |
| A failed proof | Give a fresh `bossy:builder` the failing lines with `model: opus` and `effort: medium`, at `opus high` when the task already ran on Opus, or on the task's model when input was missing. A second failure ends that task as `BLOCKED`, with the failing lines in the report. |

## Waves

- The ready tasks form a wave.
- Ones sharing no path in `Files:` run up to 5 at once:
  `node "${CLAUDE_SKILL_DIR}/../../scripts/wave.mjs" start <topic> <n>...` prints `<n> ready <worktree>`,
  where a fresh `bossy:builder` builds and commits, or `<n> built`, already done.
- A task changing a lockfile deletes the linked `node_modules` or `.venv` and installs there.
- Then `node "${CLAUDE_SKILL_DIR}/../../scripts/wave.mjs" land <topic> <n>...`:
  a `CONFLICT` task's worktree and branch are removed,
  so rerun `start` and `land` for it alone
- a `BLOCKED` one follows "When stuck".
- Run the commit check once for the wave
- when it fails, run it at each wave commit to find the task,
  which then follows "A failed proof".

## After the last task

1. **Cover.** Run `node "${CLAUDE_SKILL_DIR}/../../scripts/cover.mjs" <plan copy> --base <run start>`.
   a `NO RULE` line means `PLAN WRONG`.
2. **Scope.** Run `node "${CLAUDE_SKILL_DIR}/../../scripts/diff-scope.mjs" --base <run start>` and run its verify commands once.
   When it says `simplify: yes`, one fresh `bossy:builder` (the lead for a one-file diff)
   removes duplication, needless complexity and dead paths inside the diff only.
   rerun those verify commands once.
3. **Success criterion.** Run the plan's `Success criterion` and that Acceptance command once.
   a failure gets one fix, in any file it needs, and a rerun.
4. **Report** from `git log` and `git diff --numstat <run start>`,
   with added and deleted code and test lines apart.

## Report

In the user's language, with its labels translated:

```text
<tasks built>
<what was proven>
<who worked>
<what was not run>
```

Next: tell the user the commits are on the run branch and nothing was pushed.

## Rules

!`node "${CLAUDE_SKILL_DIR}/../../scripts/rules.mjs" "${CLAUDE_SKILL_DIR}"`
