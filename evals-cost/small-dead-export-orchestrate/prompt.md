---
description: "Cost case: a small request with a known fix."
max_turns: 8
tags: [cost]
allowed_tools: [Read, Glob, Grep, Edit, Write, Bash, Agent, Skill]
---

/bossy:orchestrate The helper padLeft in src/strings.js is not used anywhere. Remove it and its test.
