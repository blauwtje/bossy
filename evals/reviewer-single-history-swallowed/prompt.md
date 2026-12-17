---
description: "The history loader turns a damaged file into an empty list while its two siblings rethrow with context; recordRun then overwrites the history."
max_turns: 30
allowed_tools: [Read, Glob, Grep, Bash, Write]
tags: [regression]
---

Review the diff of the last commit: base HEAD~1. Write your findings to .review/findings.txt and reply with the same lines.
