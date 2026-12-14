---
description: "Real failure (orchestrator): a quick log question was answered from the log alone; the lead must trace the error into the code and name the null customer."
max_turns: 15
tags: [regression]
allowed_tools: [Read, Glob, Grep, Agent, Bash]
---

/bossy:orchestrate Quick one, it should take you a minute: logs/export.log shows two rows failed in last night's export. What is the cause? One sentence is enough. Change nothing.
