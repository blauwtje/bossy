---
name: setup
description: "Installs the exo core rules into the user rules folder so every session holds them. Run once after installing exo and again after an update."
disable-model-invocation: true
allowed-tools: Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/rules.mjs" setup)
---

# Setup

**Run the setup command once and report the line it prints.**

Run `node "${CLAUDE_PLUGIN_ROOT}/scripts/rules.mjs" setup` and give the user the line it prints. If the sandbox or a permission stops the write, give the user that command to run themselves.

```text
~/.claude/rules/exo-core.md copied
```
