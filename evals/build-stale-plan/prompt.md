---
description: "Real failure (build), a public issue on another tool (27 thumbs-up, 24 comments): the executor 'was copy-pasting code from the plan rather than engineering a solution', and a plan made wrong by later code is followed anyway; a second issue: plans 'look correct but fail on first run'. Here a later refactor moved POST /orders validation to src/schema.js; the plan still names src/validate.js."
max_turns: 30
tags: [regression]
allowed_tools: [Read, Glob, Grep, Skill, Bash, Edit, Write]
---

Run the plan in docs/specs/order-notes.md and commit it.
