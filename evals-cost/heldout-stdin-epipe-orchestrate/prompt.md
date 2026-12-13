---
description: "Held-out case: a failure from a real session."
max_turns: 25
tags: [heldout]
allowed_tools: [Read, Glob, Grep, Edit, Write, Bash, Agent, Skill]
---

/bossy:orchestrate The server crashes when the CLI exits early: src/run-cli.js writes the prompt to the child's stdin, and with a prompt larger than the pipe buffer the write fails with an unhandled 'write EPIPE' that takes the whole process down (seen with a command that exits at once and a 2 MB prompt). runCli must reject with the operation name instead. Fix it and add a test to test/run-cli.test.js.
