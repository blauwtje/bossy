---
description: "Held-out case: a failure from a real session."
max_turns: 40
tags: [heldout]
allowed_tools: [Read, Glob, Grep, Edit, Write, Bash, Agent, Skill]
---

/bossy:orchestrate The modules in our batch-options project each read their settings through the old readOption helper and then fix up the type themselves, each with its own fallback. I want typed helpers instead, named getNumber, getBool, getList and getString, exported from the options module next to readOption, which has to stay. Each takes the options object and a key, and the ones that need it take more, so a module can keep its own fallback. Please switch every module in the modules folder over to them, so that no module calls readOption any more. Each module has to behave exactly as it does today, both when an option is set and when it is not, including how it treats values like '1', 'true', an empty string or a list with spaces. The tests we have must keep passing.
