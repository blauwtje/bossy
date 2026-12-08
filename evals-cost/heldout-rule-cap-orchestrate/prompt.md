---
description: "Held-out case: a failure from a real session."
max_turns: 25
tags: [heldout]
allowed_tools: [Read, Glob, Grep, Edit, Write, Bash, Agent, Skill]
---

/bossy:orchestrate After a few feedback rounds the saved style holds more than 12 likes, and saving the settings form then fails with "likes must be at most 12 strings". applyChange in src/style.js merges the learned rules without the 12-rule cap. Keep each list at 12 at most, the newest rules winning, and add a test to test/style.test.js.
