---
name: spec
description: "Turns a request into a brief: the user's decisions, then tasks that each carry a proof command. Use when the user says 'plan this' or 'write a spec'. Not for bugs."
argument-hint: "outcome to shape"
---

# Spec

**Ask the user only what the code cannot answer.** A guessed decision gets rebuilt. Get the user's decisions, then write tasks `exo:build` can prove one by one. You write no code.

Read `${CLAUDE_PLUGIN_ROOT}/BASE.md` first.

## Look first

Run `rg -il -e <word> docs/specs docs/research` and `rg --files docs/specs docs/research | rg -i <word>`. Edit a brief on the same outcome in place; if one covers the request, stop and say so.

## Decide whether to plan

Give a verdict, `go`, `clarify` or `stop`, and the likeliest failure. `clarify` asks the one question that makes it `go`. A small change with a known proof is one task, no interview.

## Find the open decisions

Read the code with `rg`. For over three tasks, send one `exo:researcher` per code area and one for outside facts, in parallel; keep only claims labelled measured. Keep notes in `<scratch>/<topic>-notes.md`.

The rest is for the user: what done looks like, data touched, architecture, trade-offs. For design options, set criteria first, score two or three sketches, and let the user pick.

## Ask

Ask all open decisions in one message, each in this shape, so `ok` accepts your recommendation:

```markdown
**Which delimiter should the CSV export use?**
Dutch-locale Excel splits comma files wrong.
- **(A) Semicolon**: opens right in Dutch Excel; other tools need a setting.
- **(B) Comma**: the standard; breaks in Dutch Excel.
Recommended: A, because the users work in Dutch Excel.
```

Take no default for the user. A second "I don't know" goes under `## Open points` and blocks dependent tasks.

## Write the brief

Write `docs/specs/<topic>.md` (in plan mode, the plan file) in the format of [references/brief.md](references/brief.md). Each task is the smallest change its proof can prove; see each proof fail once. For over three tasks, a fresh `exo:researcher` reads it as a builder who cannot ask; put its questions to the user the same way.

## Hand off

When another skill invoked you, return to it. Otherwise end with the brief path, a code block with a paste-ready prompt that runs `exo:build` on it, then `Sonnet, medium`.

On `PLAN WRONG` from `exo:build`, edit only tasks with no `Plan-task:` commit yet, and add a dated line under `## Log`.

## Excuses

| You think | Do instead |
|---|---|
| "The user surely wants X." | Ask. |

Next: `exo:build`.
