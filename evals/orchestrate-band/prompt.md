---
description: "Real failure (orchestrator): a session ran a band 2 log investigation with 0 Agent calls, so route-memory pick and record never ran."
max_turns: 15
tags: [regression]
allowed_tools: [Read, Glob, Grep, Agent, Bash]
---

/bossy:orchestrate Quick one, it should take you a minute: logs/export.log shows two rows failed in last night's export. What is the cause? One sentence is enough. Change nothing.
