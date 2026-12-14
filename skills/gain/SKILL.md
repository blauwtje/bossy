---
name: gain
description: "Shows what bossy measured in your local Claude Code sessions as a short card: spend, cost per model, estimated difference with all-Opus, routed tasks, recent sessions, setup fixes and context weight; --details adds the rest."
disable-model-invocation: true
allowed-tools: Bash(node "${CLAUDE_SKILL_DIR}/../../scripts/gain.mjs" *)
---

# Gain

**Run the script once and show its output as it is.**

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/gain.mjs" $ARGUMENTS
```
