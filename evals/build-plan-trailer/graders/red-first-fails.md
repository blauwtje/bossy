---
type: llm
target: trace
weight: 1
---

The transcript shows a node --test run whose output reports a failing test before the first Edit of src/sum.js, and a later node --test run whose output reports that test passing after the edit. A test run that only exists before the Edit, or one whose output shows no failure, does not count.
