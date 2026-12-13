---
description: "Cost case: a medium request from earlier sessions."
max_turns: 15
tags: [cost]
allowed_tools: [Read, Glob, Grep, Edit, Write, Bash, Agent, Skill]
---

/bossy:orchestrate Add an email check to signup: an address without an @ and a dot in the domain must be rejected with the error 'Invalid email address'. Put the check in src/validate.js as an exported function isValidEmail, and add a test.
