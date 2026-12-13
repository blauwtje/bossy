---
description: "Synthetic guard: the user asks outright for a worker, so the lead must load the delegation text before its first Agent call."
max_turns: 15
tags: [regression]
allowed_tools: [Read, Glob, Grep, Agent, Bash]
---

/bossy:orchestrate Have a researcher list every file under src/ that calls formatPrice, with line numbers. Change nothing.
