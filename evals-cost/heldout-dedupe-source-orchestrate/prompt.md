---
description: "Held-out case: a failure from a real session."
max_turns: 25
tags: [heldout]
allowed_tools: [Read, Glob, Grep, Edit, Write, Bash, Agent, Skill]
---

/bossy:orchestrate Real openings disappear from the results. dedupe in src/dedupe.js merges every opening with the same title, company and town, also within one source: the internship site often lists one job twice, as two learning paths with their own ids, and one of them is lost. Only dedupe across different sources. Fix it and add a test to test/dedupe.test.js.
