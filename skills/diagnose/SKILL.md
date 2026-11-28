---
name: diagnose
description: "Finds a bug's proven root cause, then fixes it with a test seen red first. Use when something fails, crashes or slows down ('why does X fail', 'this broke', 'debug this'). Not for missing features."
argument-hint: "symptom, failing command or error"
model: opus
effort: medium
---

# Diagnose

**No fix without a reproduction.** A fix for a guessed cause hides the bug. Turn "it is broken" into one failing command, then a cause that predicts it, then a fix.

Read `${CLAUDE_PLUGIN_ROOT}/BASE.md` and `${CLAUDE_PLUGIN_ROOT}/CODE.md` first.

## 1. Build the feedback loop

Find one fast command that goes red on *this* bug every run: a failing test, a curl, a CLI run on a fixture, a replay script. Send long output to `<scratch>`.

- **It worked before:** run `git bisect run <repro>` from a good commit.
- **It fails only after another test:** bisect the test files, with the failing test last.
- **It fails only sometimes:** raise the failure rate: loop the repro, pin the clock, seed the random generator.
- **It is slow:** time the path five times; keep the median and spread.
- **No loop at all:** stop and say so. List what you tried and ask for access or logging.

## 2. Find the cause

Keep two hypotheses and look once where they differ. When a similar input works, remove the differences one by one until the symptom clears.

A cause is proven when you name the line and a mechanism that predicts the symptom.

When reading alone fails, send a fresh `exo:researcher` with the symptom, repro, what you ruled out and a `<scratch>` result file. Read only its conclusion.

## 3. Fix it and prove it

1. **Predict.** Write down the cause and the output the fix changes.
2. **Red.** Write a test that fails for that cause and quote the failure.
3. **Fix.** Search the pattern with `rg` and fix every instance in the same change. A fix that needs another module means the cause is not found: go to step 2.
4. **Green.** Quote the test passing, then rerun the repro and suite. A flaky bug is fixed when the loop passes five runs in a row; a speed fix when the new median beats the old spread.
5. **Review.** When the fix touches over two files, adds a dependency, changes a public signature or crosses a stored format or security boundary, run the `code-review` skill at level `low` and fix its findings.

Never revert or stash the user's work to show red.

```text
Bad:  skip the header when page > 1. The symptom goes; the loop still writes it.
Good: move the header write out of the page loop at src/export.rs:88. The cause goes.
```

## Excuses

| You think | Do instead |
|---|---|
| "I can see the bug, no need to reproduce it." | The repro takes a minute and becomes the test. |

## Report

Give the cause with file and line, proof and skipped checks. Label each claim measured, inferred or guess. With no proven cause, report the repro, expected and actual results and hypotheses, and change no code.

Next: `exo:ship`, when the user wants the fix pushed.
