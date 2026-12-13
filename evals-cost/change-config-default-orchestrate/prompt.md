---
description: "Cost case: a larger request."
max_turns: 15
tags: [cost]
allowed_tools: [Read, Glob, Grep, Edit, Write, Bash, Agent, Skill]
---

/bossy:orchestrate The default timeout of 3000 ms is too short for our slow network. Make the default timeout 10000 ms everywhere it is set or described.
