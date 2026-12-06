---
description: "Cost case: a small request with a known fix."
max_turns: 8
tags: [cost]
allowed_tools: [Read, Glob, Grep, Edit, Write, Bash, Agent, Skill]
---

/bossy:orchestrate Give shippingCost a default rate of 5, and stop passing the 5 from src/order.js.
