---
description: "Cost case: a read-heavy question over about 120 modules."
max_turns: 20
tags: [cost]
allowed_tools: [Read, Glob, Grep, Edit, Write, Bash, Agent, Skill]
---

/bossy:orchestrate Which modules call legacyFormat, and with how many arguments each? Write the answer in ANSWER.md.
