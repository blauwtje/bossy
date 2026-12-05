---
name: diagnose
description: "Finds a bug's proven root cause, then fixes it with a test seen red first. Use when something fails, crashes or slows down ('why does X fail', 'this broke', 'fix this'). Not for missing features."
argument-hint: "symptom, failing command or error"
model: opus
effort: high
allowed-tools: Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/rules.mjs")
---

# Diagnose

**No fix without a reproduction.** A fix for a guessed cause hides the bug.

## 1. Build the feedback loop

Find one fast command that goes red on *this* bug every run: a failing test, a curl, a CLI run on a fixture, a replay script. Send long output to `<scratch>`.

- **It worked before:** run `git bisect run <repro>` from a good commit.
- **It fails only after another test:** bisect the test files, with the failing test last.
- **It fails only sometimes:** raise the failure rate: loop the repro, pin the clock, seed the random generator.
- **It is slow:** time the path five times; keep the median and spread.
- **No loop at all:** stop and say so. List what you tried and ask for access or logging.

## 2. Find the cause

Keep two hypotheses and look once where they differ. Write each hypothesis you test and its result to `<scratch>/hypotheses.md`, and test none twice. When a similar input works, remove the differences one by one until the symptom clears.

A cause is proven when you name the line and a mechanism that predicts the symptom.

When reading alone fails, send a fresh `exo:researcher` (`Sources: repo`, plus `docs` when a dependency is suspect) with `model: opus` and `effort: high`, with the symptom, repro, what you ruled out and a `<scratch>` result file.

## 3. Fix it and prove it

1. **Predict.** Write down the cause and the output the fix changes.
2. **Red.** Write a test that fails for that cause and quote the failure.
3. **Fix.** Fix the cause for the whole class of input the report names, not only its example: list the other forms that class takes, such as each naming convention or locale, and cover them in the test. Search the pattern with `rg` and fix every instance of that cause in the same change. A fix that needs another module means the cause is not found: go to step 2.
4. **Green.** Quote the test passing, then rerun the repro and the tests of the changed code and of the code that calls it. A flaky bug is fixed when the loop passes five runs in a row; a speed fix when the new median beats the old spread.
5. **Review.** When the fix touches over 3 files or over 40 insertions plus deletions, adds a dependency, changes a public signature or crosses a stored format or security boundary, run the `code-review` skill at level `low` and fix its findings.

Never revert or stash the user's work to show red.

```text
Bad:  skip the header when page > 1. The symptom goes; the loop still writes it.
Good: move the header write out of the page loop at src/export.rs:88. The cause goes.
```

## Report

Give the cause with file and line. Label each claim measured, inferred or guess. With no proven cause, report the repro, expected and actual results and hypotheses, and change no code.

Next: tell the user to type `/ship` when they want the fix pushed.

!`node "${CLAUDE_PLUGIN_ROOT}/scripts/rules.mjs"`
