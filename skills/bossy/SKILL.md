---
name: bossy
description: "Shows or sets the bossy mode (off, lite or full) and turns its status line on or off."
argument-hint: "[off|lite|full|line on|off]"
disable-model-invocation: true
allowed-tools: Bash(node "${CLAUDE_SKILL_DIR}/../../scripts/mode.mjs" *)
---

# Bossy

**Show the output below as it is.** The user sets the mode as:

```text
/bossy full
```

!`node "${CLAUDE_SKILL_DIR}/../../scripts/mode.mjs" $ARGUMENTS`
