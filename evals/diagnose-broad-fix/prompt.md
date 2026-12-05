---
description: "Real correction (diagnose): 'Deze oplossing moest een brede oplossing zijn die niet per se een specifieke oplossing was maar een breder oppervlakte opving', said after a fix that only recognised .Tests folders as test folders. The request before it: 'Los dit op:' plus a stuck report (test folder Billing.Tests not recognised as a test folder, 'Geldt voor: alle .NET-stappen')."
max_turns: 30
tags: [regression]
allowed_tools: [Read, Glob, Grep, Skill, Bash, Edit, Write]
---

Fix this.

Stuck: `node bin/scan.js` prints `source 200 tests 15` for our .NET solution.
- Cause: the test folder `Billing.Tests` is not recognised as a test folder, so the 80 lines in `Billing.Tests/InvoiceTests.cs` count as source.
- Applies to: all the .NET projects we scan.

Find out why, fix it, add a test that covers the cause, and commit it.
