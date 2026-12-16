---
name: orchestrate
description: "Starts the orchestrator's lead loop in this session: build clear work directly, ask open choices, route the rest to the cheapest model above the judgment floor."
disable-model-invocation: true
allowed-tools: Bash(bossy diff-scope *) Bash(bossy orchestrate-prompt *) Bash(bossy route *) Bash(bossy route-memory *) Bash(bossy rules *) Skill(bossy:spec) Skill(bossy:build)
---

# Orchestrate

**Lead this session as the orchestrator below until the user's request is done.**
The user starts it as:

```text
/bossy:orchestrate add a dark mode toggle to the settings page
```

The request is: $ARGUMENTS

!`bossy orchestrate-prompt ${CLAUDE_SESSION_ID}`
