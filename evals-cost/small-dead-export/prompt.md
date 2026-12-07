---
description: "Cost case: a small request with a known fix."
max_turns: 8
tags: [cost, bare]
allowed_tools: [Read, Glob, Grep, Edit, Write, Bash]
---

The helper padLeft in src/strings.js is not used anywhere. Remove it and its test.
