---
name: build
description: "Builds an existing plan file task by task, each proof seen failing then passing. Use when the user says 'run the plan' or 'build the plan'. Not without a plan."
argument-hint: "[plan path]"
allowed-tools: Bash(bossy diff-scope *) Bash(bossy rules *) Bash(bossy run-proof *)
---

# Build

**Red, green, commit: one task per commit.**

## Before the first task

- **Branch.** Use the branch the request names, else the current one; on `main`, branch off.
- **Plan.** Commit the plan file when it sits in the checkout untracked and not ignored (`git check-ignore` fails).
   - With no plan file, change nothing and tell the user to run `/bossy:orchestrate <request>`.
   - When the plan has no tasks, write its Acceptance as `### Task <n>: <title>` tasks with `Files:` and `Proof:` in the plan file; with no Acceptance, ask the user.
   - Commit a tracked plan file that you changed here.
- **Run start.** Note `git rev-parse HEAD` after the plan commit, and run the command the plan's Acceptance names: it should fail (red).
   - Save that HEAD and `git status --porcelain -uall` as `<scratch>/<topic>-start.txt`, and delete it whenever the run ends, also on `BLOCKED`.
   - If it exists and its HEAD is in `git log`, an earlier run was cut off: use its HEAD and list.
   - Then ask the user about each changed file that neither that list nor the next task's `Files:` names.
   - What it lists is the user's: never undo, simplify or commit it.
   - Name your files in every commit: `git add` a new one, then `git commit -- <files>`.
   - In a file the start list names, commit only your own lines another way, and ask the user before you change theirs.

## The loop

- Take the first task that no `Plan-task:` trailer in `git log` names (`<topic>/<n>`) and whose `Depends on:` tasks have landed.
- On a resumed run, first rerun the proofs of the last 5 landed tasks; a task that fails counts as not landed.

1. **Red.** Run the `Proof:`.
   - It must fail on the missing behaviour, unless the task says `Red: none`.
   - It is `PLAN WRONG` when it passes already, except on a refactor or `Red: none`, or fails on a missing script, path or command.
   - A test, script or other file the task itself still has to write is not missing.
2. **Build.** Do the task yourself, with the smallest change that fixes it.
   - Report, not fix, other problems.
   - Send it to a fresh `bossy:builder` only when its `Model:` names a heavier model than yours; ignore the effort.
   - Give a builder the plan path, task number, checkout and a `<scratch>` report path; it does not commit.
   - A `Model:` field sets the builder's `model` and `effort`.
   - `Files:` and the plan's facts about the code are a guide.
   - When only the code moved, build the Acceptance where the code now is, red then green, and name the change in the report.
3. **Green.** Run the proof yourself.
   - It passes: run the plan's `Commit check:` once, fix what this task broke and rerun the proof and the check, and name an older failure in the report.
   - Then commit with a `Plan-task: <topic>/<n>` trailer, `<topic>` being the plan's file name without `.md`, or the branch name.
   - For a regression fix, then revert only the fix (keep the new test): the proof must fail; restore the fix.
   - A proof still green there misses the fix: strengthen the test.

## When stuck

On `BLOCKED`, `NEEDS ANSWER`, `PLAN WRONG` or a failed proof: [references/stuck.md](references/stuck.md).

## After the last task

- When a command in steps 2 to 4 fails, fix what this run broke once, in any file, commit and rerun it.
- If it fails again, report `BLOCKED` with those lines.
- Leave a failure this run did not cause, and name it in the report.

1. **Outside the plan.** A file this run changed outside every task's `Files:` is a note, not a stop: name it and why in the report.
   - Undo its change, and commit that, only when no Acceptance line needs it.
2. **Scope.** Run `bossy diff-scope --base <run start> --committed --out <scratch>/scope.json`.
   - Add `--solo` if you built every task and no proof needed a fix.
   - On `simplify: yes`, do the steps on that line once, yourself, only in what this run changed; commit that and rerun the command.
   - Run its verify commands once.
3. **Review.** On `review: run <model>/<effort>`, start a fresh `bossy:reviewer` at that pair with only the scope file, its `base` and **Reply:** `<scratch>/review.md`.
   - Fix each bug it reports in what this run changed, its test red first, unless you run its input and get the right result.
   - After a fix, rerun the scope's verify commands.
   - Review once per run.
4. **Success criterion.** Run the plan's `Success criterion` and that Acceptance command once.
5. **Commit** what this run changed since the last task, but not the unfinished files of a `BLOCKED` task: name those in the report.
   - `git status --porcelain -uall` then lists only those files and the paths in `<topic>-start.txt`.
6. **Report** from `git log` and `git diff --numstat <run start> HEAD`, with added and deleted code and test lines apart.

## Report

In the user's language, with its labels translated:

```text
<tasks built>
<what was proven>
<who worked>
<what was not run>
```

Next: say the commits are on the run branch, not pushed.

## Rules

!`bossy rules`
