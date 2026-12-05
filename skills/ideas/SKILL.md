---
name: ideas
description: "Generates ideas on any question and judges them apart against what already exists. Use when the user says 'give me ideas' or asks for options on a problem. Not for design options on code."
argument-hint: "question"
disable-model-invocation: true
allowed-tools: Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/rules.mjs")
---

# Ideas

**Judge ideas apart from the one who wrote them.** The writer favours its own ideas. A scout maps what exists, two generators write without seeing each other, and a judge who wrote none scores the ideas against the best existing answer.

## Run

1. Take the question from `$ARGUMENTS` or the request, else ask once, and after the question ask nothing. When the argument is a `docs/notes/` path, the question is "<Goal line>: what does it still miss or could it do better, beyond the decisions in <path>?" Set `RUN=<scratch>/ideas-<short ascii slug of the question>`.
2. In one message, start three fresh Sonnet helpers. Give each the question word for word, `RUN` and its file name; each replies `DONE` or `BLOCKED <reason>`, then its path.
   - **Scout** (`exo:researcher`, medium effort, `Sources: web` first). It does not answer the question; it writes `existing` with Goal, Constraints, What makes an idea good here (3 to 5 criteria), What already exists (one line and a link each, from 3 or more searches) and Best existing answer.
   - **Generators A and B** (`general-purpose`, high effort). Each writes `ideas-a` or `ideas-b` with `## Scaffold` and `## Ideas`.
     - The scaffold lists 10 obvious ideas, 5 assumptions, 8 candidates per angle, the dropped ones with reasons, and the 3 kept, each with its strongest objection and one rewrite.
     - `## Ideas` holds the 3 rewrites as `### <ID> <title>`, two or three sentences each, naming no angle.
     - A takes the angles "list as many ideas as you can" and "borrow from an unrelated field", IDs I1 to I3.
     - B takes the angles "flip the assumptions" and "avoid the obvious", IDs I4 to I6.
3. When all three return, start the **Judge** on Opus, a different model than the writers (`exo:researcher`, high effort, `Sources: web` first). It reads `existing` and only the `## Ideas` sections, writes only `judge`, and scores as [references/judging.md](references/judging.md) says.
4. Rerun a failed helper once. When it fails again, stop and name the step.
5. Reply with the top 3 (title, score, strong or not, one line each) and the path of `judge`. Do not read or edit the helpers' files: they are the evidence.

```text
1. Price by the hour of use: 17 of 20, strong. Judge: <scratch>/ideas-pricing/judge
```

Next: `exo:spec`, when an idea becomes a change.

!`node "${CLAUDE_PLUGIN_ROOT}/scripts/rules.mjs"`
