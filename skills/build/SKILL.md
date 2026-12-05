---
name: build
description: "Builds a planned change task by task, each proof seen failing then passing, and reviews it once. Use when the user says 'build this', 'implement X' or 'run the plan'. Not for unknown bugs."
argument-hint: "[plan path]"
allowed-tools: Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/rules.mjs")
---

# Build

**Red, green, commit: one task per commit.** A task is done when its proof failed before the change and passes after.

## Before the first task

- **Branch.** Use the branch the request names, else the current one; on `main`, branch off.
- **Plan.** Commit the plan file when it sits in the checkout untracked and not ignored (`git check-ignore` fails), then copy it to `<scratch>/<topic>.md`. With no plan, the decided change is one task.
- **Baseline.** Run the plan's `Commit check:` once. If it fails already, hand that bug to `exo:diagnose`.

## The loop

Take the first task that no `Plan-task:` trailer in `git log` names (`<topic>/<n>`) and whose `Depends on:` tasks have landed. Repeat.

1. **Red.** Run the `Proof:`. It must fail, unless the task says `Red: none`. A proof that passes already means a wrong plan: send it to `exo:spec`.
2. **Build.** Do a one-file task yourself. Send a larger one to a fresh `exo:builder` with the plan copy, task number, checkout and a `<scratch>` report path; it does not commit. A `Model:` field sets its `model` and `effort`. `Files:` and the plan's facts about the code are a guide. When only the code moved, build the Acceptance where the code now is, red then green, and name the change in the report.
3. **Green.** Run the proof and the commit check yourself. Both pass: commit with a `Plan-task: <topic>/<n>` trailer, `<topic>` being the plan's file name without `.md`, or the branch name.

## When stuck

| Situation | Do |
|---|---|
| `BLOCKED` | Report the reason, stop that task, and go on with independent tasks. |
| `NEEDS ANSWER` | Ask the user, then resend the task. |
| `PLAN WRONG` | Note it in the plan and hand it to `exo:spec`. |
| A failed proof | Give a fresh builder the failing lines with `model: opus` and `effort: medium`, at `opus high` when the task already ran on Opus, or on the task's model when input was missing. A second failure goes to `exo:diagnose`. |

## Parallel tasks

Ready tasks sharing no path in `Files:` run up to 5 at once; others run singly.

1. Per task, run `git worktree add <scratch>/wt-<n> -b <topic>-<n>` from the run branch. Install the dependencies there when the proof needs them, and run red there.
2. Send each task to its own fresh `exo:builder` in one message, with its worktree as checkout.
3. For each `DONE`, run the proof and the commit check there, then commit.
4. On the run branch, `git cherry-pick` each commit and run the commit check. On a conflict, run `git cherry-pick --abort` and rebuild that task alone.
5. Run `git worktree remove` and `git branch -D` for each.

## After the last task

1. **Review once**, when the diff changes runtime behaviour. Skip it when `git diff --shortstat <start>..HEAD`, `<start>` being the commit the first task started on, shows at most 3 files and 40 insertions plus deletions, and the change crosses no security boundary or stored format; the report then says `Review: skipped, small diff`. Else run the `code-review` skill on the branch diff at level `medium`, or `high` when the plan crosses a security boundary or a stored format. For each finding, a builder writes a failing test, then fixes it. Ask the user about a finding that reverses a plan decision or Acceptance line, instead of fixing it. Drop a finding nobody can reproduce.
2. **Success criterion.** Run the plan's `Success criterion` once; a failure gets one fix and rerun.
3. **Report** from `git log` and `git diff --stat`.

## Report

```text
Built 4 of 5 tasks on feat/csv-export. Task 5 is blocked: it needs the delimiter choice.
Proof: each landed task failed before and passes after.
Review: 2 findings, both fixed.
Not run: the download button.
```

Next: tell the user to type `/ship low`, because the diff is already reviewed or has no runtime effect, or `/ship` after `Review: skipped, small diff`, unless they ruled out a push. With no runtime effect, the report says `Review: skipped, no runtime effect`.

!`node "${CLAUDE_PLUGIN_ROOT}/scripts/rules.mjs"`
