---
name: rules
description: "Loads the exo rules and code rules into the context. Preloaded by the builder, checker and researcher agents. Not called by the user."
user-invocable: false
allowed-tools: Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/rules.mjs")
---

# Rules

**Follow the rules below for the whole task.**

!`node "${CLAUDE_PLUGIN_ROOT}/scripts/rules.mjs"`

The output starts each part with a label:

```text
exo core rules, from ~/.claude/plugins/exo/rules/core.md:
exo rules, from ~/.claude/plugins/exo/BASE.md:
exo code rules, from ~/.claude/plugins/exo/CODE.md:
```
