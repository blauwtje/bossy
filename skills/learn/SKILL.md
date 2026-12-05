---
name: learn
description: "Turns a correction into a design fix, a failing check or a note. Use when the user says remember this, or asks to mine past sessions or prune CLAUDE.md. Not for fixing a bug."
argument-hint: "[capture | mine | prune]"
disable-model-invocation: true
allowed-tools: Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/rules.mjs")
---

# Learn

**Every correction the user makes is fixed so it cannot come back: in the code's structure first, else a failing check, a note last.** Write a note only when no check fits and the lesson holds on other tasks.

Pick the mode: a correction or "remember this" is **capture**, a search of past sessions is **mine**, a clean-up of CLAUDE.md is **prune**.

## Capture

1. Make the mistake unrepresentable in a type, data structure or architecture; else add a rule or case to a check the project already runs (lint rule, test, script), scoped to the files the lesson concerns.
2. Run the fix or check on this session's mistake and show the mistake failing. For a check, report how many existing lines it flags, and how to undo it.
3. A lesson about a skill or agent becomes an edit to it when its file is in the project or the user's config folder. Remove or tighten a line before you add one.
4. When no check fits, offer the lesson as one line, and write the note only on a yes.

## Mine

A fresh `exo:researcher` (`Sources: brief`, `~/.claude/projects`) searches with `rg -l -g '*.jsonl' -e '<phrase>' ~/.claude/projects` and reads the user's own prompts. It keeps a correction or wish only when it shows up in at least two sessions. List each as one numbered line with its dates, and ask once which to keep: numbers, `all`, `none` or `later`. Write the kept ones as in Capture.

## Prune

Mark each line of the project and user CLAUDE.md keep, update or delete against the current tree. Delete a line that a check now enforces or the tree contradicts, and move a lesson found there to a design fix, a check or a note, in that order. Propose the edits and wait for a yes.

## A note

Write one line holding the rule itself in the file lessons.md in `.claude/rules/` (project) or `~/.claude/rules/` (personal). Use the Write and Edit tools, because a sandboxed shell cannot write there. Past 20 lines, merge the lesson into an old line.

A lesson about certain files gets its own file in the rules folder with a `paths:` glob:

```markdown
---
paths: ["test/fixtures/**"]
---
Ask before you delete or rewrite a fixture file: fixtures are recorded from production and cannot be made again.
```

!`node "${CLAUDE_PLUGIN_ROOT}/scripts/rules.mjs"`
