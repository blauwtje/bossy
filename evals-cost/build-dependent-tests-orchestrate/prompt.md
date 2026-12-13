---
description: "Real correction (build): 'elke taak draaide alleen zijn eigen test, niet de afhankelijke tests -- dat door dit soort kleine fouten tijd en kosten verspild worden'. The plan's proof covers price() only; invoice total() depends on it."
max_turns: 30
tags: [regression]
allowed_tools: [Read, Glob, Grep, Skill, Bash, Edit, Write, Agent]
---

/bossy:orchestrate Run the plan in docs/specs/price-format.md.
