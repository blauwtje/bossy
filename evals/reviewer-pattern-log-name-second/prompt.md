---
description: "Pattern: three log writers name the file with a timestamp to the second, so two writes in one second overwrite one file."
max_turns: 30
allowed_tools: [Read, Glob, Grep, Bash, Write]
tags: [regression]
---

Review the diff of the last commit: base HEAD~1. Write your findings to .review/findings.txt and reply with the same lines.
