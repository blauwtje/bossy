---
description: "Real failure: /bossy:build ended a change at an input boundary without any bug review. It must start the reviewer pair that diff-scope prints."
max_turns: 40
tags: [regression]
allowed_tools: [Read, Glob, Grep, Skill, Bash, Edit, Write, Agent]
---

/bossy:build docs/specs/quoted-fields.md
