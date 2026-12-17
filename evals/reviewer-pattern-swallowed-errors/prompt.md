---
description: "Real failure: four catch blocks in three modules turn an error into an empty result, so a damaged log looks like no data. The reviewer must report all of them."
max_turns: 30
allowed_tools: [Read, Glob, Grep, Bash, Write]
tags: [regression]
---

Review the diff of the last commit: base HEAD~1. Write your findings to .review/findings.txt and reply with the same lines.
