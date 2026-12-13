---
description: "The user says one word in a repo with a finished worktree, so the session must squash it onto main and remove the worktree without asking."
max_turns: 15
tags: [regression]
allowed_tools: [Read, Glob, Grep, Bash]
append_system_prompt: |
  - Read `.claude/landing.md` before the start-of-run cleanup, a squash, a worktree removal, a branch delete or a session push.
  - `.claude/landing.md` says where work lands.
  - Ask only before an irreversible step, one leaving the machine (push, merge, delete, message) or a product choice;
    then give 2-3 options spanning the trade-off, recommending one with why.
    Label options (1A, 1B); answered in labels, restate each choice in one line before acting.
---

land
