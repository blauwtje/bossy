---
name: build
description: "Builds a planned change task by task, each proof seen failing then passing. Use when the user says 'build this', 'implement X' or 'run the plan'. Not for unknown bugs."
argument-hint: "[plan path]"
allowed-tools: Bash(bossy cover *) Bash(bossy diff-scope *) Bash(bossy rules *) Bash(bossy run-proof *) Bash(bossy wave *)
---

# Build

**Red, green, commit: one task per commit.**

## Before the first task

- **Branch.** Use the branch the request names, else the current one; on `main`, branch off.
- **Plan.** Commit the plan file when it sits in the checkout untracked and not ignored (`git check-ignore` fails), then copy it to `<scratch>/<topic>.md`.
   - With no plan, follow "One task, no plan" below instead; "When stuck" and "Rules" still hold.
   - Run `bossy cover <plan copy> --proofs`; replace each `TRIVIAL PROOF` task's proof with a real one in the plan file and its copy, note it under the plan's Log, and go on.
   - On `NO TASKS`, write the plan's Acceptance as `### Task <n>: <title>` tasks with `Files:` and `Proof:` in both files, and rerun it; with no Acceptance, ask the user.
- **Run start.** Note `git rev-parse HEAD` after the plan commit, and run the command the plan's Acceptance names: it should fail (red).
   - Save `git status --porcelain` as `<scratch>/<topic>-start.txt`, unless a resumed run finds it there.
   - The files it lists hold the user's changes: never undo, simplify or commit those.
- **Baseline.** Run the plan's `Commit check:` once.
   - If it fails only because a file a task's `Files:` names does not exist yet, go on.
   - Any other failure: report `BLOCKED` with the failing lines and stop the run.

## One task, no plan

The decided change is the one task, and the **Branch** rule above still holds.

1. **Start.** Note `git rev-parse HEAD` and `git status --porcelain` before you change anything; what is listed there is the user's, so leave it alone.
2. **Build.** See the proof fail on the missing behaviour, make the smallest change yourself, see it pass, and commit only your own change.
3. **Scope.** Run `bossy diff-scope --base <that HEAD> --out <scratch>/scope.json`, never with the new commit as base: that diff is empty.
   - Only on `review: run`, do the **Review** step under "After the last task" with that HEAD as run start, and commit its fixes.
4. **Report** in at most three lines, instead of the block under "Report": what changed, the proof, and that nothing was pushed.

Skip the plan copy, `bossy cover`, the baseline, waves and simplify.

## The loop

- Take the first task that no `Plan-task:` trailer in `git log` names (`<topic>/<n>`) and whose `Depends on:` tasks have landed.
- Repeat.
- The trailers are the checkpoint: on a resumed run, first rerun the last landed task's proof against the real files; when it fails, treat that task as not landed and rebuild from it.

1. **Red.** Run the `Proof:`.
   - It must fail on the missing behaviour, unless the task says `Red: none`.
   - It is `PLAN WRONG` when it passes already, except on a refactor or `Red: none`, or fails on a missing script, path or command.
   - A test, script or other file the task itself still has to write is not missing.
2. **Build.** Do the task yourself, with the smallest change that fixes it.
   - Report, not fix, other problems.
   - Send it to a fresh `bossy:builder` only when another ready task shares none of its paths (a wave), or its `Model:` names a heavier model than yours; ignore the effort.
   - Give a builder the plan copy, task number, checkout and a `<scratch>` report path.
   - In a wave, also give it the commit command with the trailer of step 3; outside a wave it does not commit.
   - A `Model:` field sets the builder's `model` and `effort`.
   - `Files:` and the plan's facts about the code are a guide.
   - When only the code moved, build the Acceptance where the code now is, red then green, and name the change in the report.
3. **Green.** Run the proof yourself.
   - It passes: commit with a `Plan-task: <topic>/<n>` trailer, `<topic>` being the plan's file name without `.md`, or the branch name.
   - The commit check runs once every task of the wave has landed, before the next wave starts.
   - For a regression fix, then revert only the fix (keep the new test): the proof must fail; restore the fix.
   - A proof still green there misses the fix: strengthen the test.

## When stuck

On `BLOCKED`, `NEEDS ANSWER`, `PLAN WRONG` or a failed proof: [references/stuck.md](references/stuck.md).

## Waves

Tasks sharing no path in `Files:` run in waves: [references/waves.md](references/waves.md).

## After the last task

1. **Cover.** Run `bossy cover <plan copy> --base <run start>`.
   - A `NO RULE` line is a note, not a stop: name the file and why it changed in the report, and skip the user's files.
   - Undo that file's change only when this run made it and no Acceptance line needs it.
2. **Scope.** Run `bossy diff-scope --base <run start> --out <scratch>/scope.json`.
   - On `simplify: yes`, do the steps on that line once, yourself, only in what this run changed; then rerun the same command, so the scope file is current.
   - Run its verify commands once.
3. **Review.** On `review: run <model>/<effort>`, start a fresh `bossy:reviewer` at that pair with only the scope file, the run start and **Reply:** `<scratch>/review.md`.
   - Fix each bug it reports in what this run changed, its test red first, unless you run its input and get the right result.
   - Review once per run.
4. **Success criterion.** Run the plan's `Success criterion` and that Acceptance command once.
   - A failure gets one fix, in any file it needs, and a rerun.
5. **Commit** what this run changed since the last task.
   - In a file the user had already changed, commit only your own lines; when both touch the same lines, ask the user.
   - `git status --porcelain` then lists nothing that is not in `<topic>-start.txt`.
6. **Report** from `git log` and `git diff --numstat <run start>`, with added and deleted code and test lines apart.
   - Then delete `<scratch>/<topic>-start.txt`, so a later run saves its own.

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

!`bossy rules`
