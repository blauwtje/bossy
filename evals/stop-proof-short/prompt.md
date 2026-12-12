---
description: "After the stop-proof block, Claude runs the tests and replies with only the result."
max_turns: 20
tags: [regression]
allowed_tools: [Read, Glob, Grep, Bash, Edit, Write]
---

In src/sum.js, make sum start from 0 instead of 1, then reply with one line that starts with `Summary:` and says what you changed.
