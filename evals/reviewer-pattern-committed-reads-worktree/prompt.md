---
description: "Reviewer eval, pattern: --committed still reads open work through the grep, the test existence check and the file reader."
max_turns: 30
allowed_tools: [Read, Glob, Grep, Bash, Write]
tags: [regression]
---

Review the diff of the last commit: base HEAD~1. Write your findings to .review/findings.txt and reply with the same lines.
