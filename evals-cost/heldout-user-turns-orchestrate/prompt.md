---
description: "Held-out case: a failure from a real session."
max_turns: 25
tags: [heldout]
allowed_tools: [Read, Glob, Grep, Edit, Write, Bash, Agent, Skill]
---

/bossy:orchestrate The cost per turn in the session report is too high. countUserTurns in src/turns.js drops a prompt the user typed again, like a second "ja" that has a new promptId, because it dedupes by text for the whole session; only the same prompt logged twice, with the same promptId, is a duplicate. It also counts compaction summaries ("This session is being continued from a previous conversation...", marked isCompactSummary) as user turns. Fix both and add tests to test/turns.test.js.
