---
paths:
  - "**/*.{js,mjs,cjs,ts,tsx,jsx,py,rs,go,sh,java,kt,swift,rb,php,c,h,cpp,cs}"
---
# Code

**Write the least code the next reader understands in one pass.** Lint and formatter decide style.

## Think first

- Before coding, state assumptions, trade-offs, simpler approach, unclear readings, your pick.
- Search before adding a helper, constant or name; reuse what exists.
- Define each fact (constant, path, format) once and import it.
- Extract on the third copy, or sooner when copies encode one rule.

## Simple

- Add no unrequested feature, option, abstraction or error path.
- Give a function one job: answer or change state, not both.
- Inline a one-caller wrapper or pass-through.
- Write the plain, surely correct version; optimise only what you measured.
- Remove only what your change left unused; note other dead code on `Noticed:`.
- Before the last check, cut what the task does not need: guards, compatibility paths, unrelated edits.

## Readable

- Name a thing by its meaning, one name everywhere; no `data` or `info`.
- Name a boolean as a question: `isEmpty`.
- Use early returns and flat control flow, at most 2 nesting levels.
- Split a function over ~30 lines into named steps.
- Put reasons in names, tests or commit messages, so code needs no comment.
- Comment only for a license header or forced behaviour.
- Keep others' comments; fix or delete one only when your change falsifies it.
- Note on `Noticed:` others' code over ~50 lines or 3 nesting levels, or a file over ~300.

## Design

- Hold each rule in one type, table or state machine, not per-caller branches.
- Check input once at a boundary; trust it inside.
- Compute in pure functions inside a thin input-output shell.
- Keep state small: return over mutate, local over module.

## Errors

- Catch only to recover or add context; otherwise throw naming operation and bad value.
- Never return `null` or `false` to mean failure.

## Tests

- Take expected values from requirements, never from running code.
- Assert what a caller sees, not internals.
- A check that finds nothing to inspect fails.
- Every script has a test that fails when it breaks.
