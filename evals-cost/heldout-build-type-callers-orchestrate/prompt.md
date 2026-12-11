---
description: "Held-out case: a failure from a real session."
max_turns: 40
tags: [heldout]
allowed_tools: [Read, Glob, Grep, Edit, Write, Bash, Agent, Skill]
---

/bossy:orchestrate In our price-catalog project every item has a price that is a plain number of dollars. I want the price to be an object instead, { amount, currency }, where amount is the number we have today and currency is a three-letter upper-case code; everything we have today is in USD. The makeItem factory must keep being exported and has to refuse a price that is still a bare number. Everything else in the project has to keep working with the new shape: functions that give back totals, averages or other numbers keep giving back plain numbers (the amounts), the CSV import and export keep their columns and treat every price as USD, and a price on an invoice line should read like 12.50 USD. The data we have saved has to load with the new shape too. The tests we have must keep passing, updated for the new shape.
