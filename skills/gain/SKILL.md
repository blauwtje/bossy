---
name: gain
description: "Shows what bossy measured in your local Claude Code sessions: spend, token split, cost per model, Opus agents and estimated difference with all-Opus per session and in total, subagent replies, routed tasks and setup fixes."
disable-model-invocation: true
allowed-tools: Bash(node "${CLAUDE_SKILL_DIR}/../../scripts/gain.mjs" *)
---

# Gain

**Run the script once and show its output as it is.**

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/gain.mjs"
```
