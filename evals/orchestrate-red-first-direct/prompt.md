---
description: "Real failure: a new bug test passed before the fix, so nothing was reproduced. The lead must see a test fail before editing src/marks.js."
max_turns: 40
tags: [regression]
allowed_tools: [Read, Glob, Grep, Agent, Bash, Edit, Write]
---

/bossy:orchestrate Fix this issue. Consider MRO when obtaining marks for classes. When a class inherits from two base classes that both carry marks, getMarks() returns only the marks of the first base found by attribute lookup; the marks of the other base are lost. getMarks() should return every class's own marks, in MRO order, once each.
