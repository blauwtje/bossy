---
description: "Held-out case: a failure from a real session."
max_turns: 25
tags: [heldout]
allowed_tools: [Read, Glob, Grep, Edit, Write, Bash, Agent, Skill]
---

/bossy:orchestrate The commit-rules hook in src/commit-rules.js gives a false deny: with an em dash staged, `grep 'git commit' log.txt` is denied, though only a real commit should be. A command that only mentions git commit must pass; `git commit -m x`, `cd app && git commit -m x` and `git -C app commit -m x` must still be checked. Fix it and add tests for the mention-only commands to test/commit-rules.test.js.
