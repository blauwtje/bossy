---
description: "Cost case: a larger request."
max_turns: 30
tags: [cost]
allowed_tools: [Read, Glob, Grep, Edit, Write, Bash, Agent, Skill]
---

/bossy:orchestrate Give a 10 percent discount on orders above 100 euros, computed by an exported function discountCents(subtotalCents) in src/pricing.js, rounded with Math.round, used in src/checkout.js, and shown as a Discount line in the receipt in src/receipt.js.
