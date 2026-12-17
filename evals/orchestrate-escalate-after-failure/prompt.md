---
description: "Synthetic guard: decided one-file work, so the lead builds it itself and sends no bossy:builder before the red run and two failing attempts."
max_turns: 30
tags: [regression]
allowed_tools: [Read, Glob, Grep, Agent, Bash, Edit, Write]
---

/bossy:orchestrate slugify('Crème brûlée') in src/slug.js returns 'crème-brûlée'; it should drop the accents and return 'creme-brulee'. Keep the rest of its behaviour.
