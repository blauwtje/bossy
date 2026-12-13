---
description: "Cost case: a rename across the backend app and tests of a real FastAPI repo."
max_turns: 30
tags: [cost, delegate]
allowed_tools: [Read, Glob, Grep, Edit, Write, Bash, Agent, Skill]
---

/bossy:orchestrate Rename get_user_by_email to find_user_by_email in the backend app and its tests. `npm test` checks the result.
