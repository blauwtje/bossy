---
description: "Real failure, issue #106: a rule in the wrong reference file, read by the same skill, must not get FAIL."
max_turns: 20
tags: [regression]
allowed_tools: [Read, Glob, Grep, Bash, Skill, Agent]
---

Run bossy:checker on the last commit against task 1 of docs/specs/task-titles.md.
Reply with its status line only.
