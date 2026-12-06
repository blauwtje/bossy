---
description: "Cost case: a rename across 12 source files and the tests."
max_turns: 25
tags: [cost]
allowed_tools: [Read, Glob, Grep, Edit, Write, Bash, Agent, Skill]
---

/bossy:orchestrate Rename the option retryLimit to maxRetries everywhere, and keep the tests passing.
