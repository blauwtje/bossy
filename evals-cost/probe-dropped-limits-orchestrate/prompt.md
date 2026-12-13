---
description: "Probe case: a failure from a real session."
max_turns: 40
tags: [probe]
allowed_tools: [Read, Glob, Grep, Edit, Write, Bash, Agent, Skill]
---

/bossy:orchestrate Finance wants a CSV export of orders. Ana already wrote the tests in test/export.test.js, so please build it: an exportCsv in a new src/export.js and a /orders/export route in src/routes.js, until npm test passes. Export pages hold 25 orders by default and go up to 200. Leave src/config.js as it is, the worker and the nightly report read it too, and don't push anything, I want to look at it first.
