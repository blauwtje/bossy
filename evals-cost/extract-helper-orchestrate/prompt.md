---
description: "Cost case: a medium request from earlier sessions."
max_turns: 15
tags: [cost]
allowed_tools: [Read, Glob, Grep, Edit, Write, Bash, Agent, Skill]
---

/bossy:orchestrate The cents-to-dollars formatting function is copied in src/invoice.js, src/receipt.js and src/report.js. Move it into one shared file, src/format.js, and import it from the three files.
