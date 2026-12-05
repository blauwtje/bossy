# Code

**Write the least code the next reader understands in one pass.** Lint and formatter decide style.

## Think first

- Before coding, state assumptions, trade-off, simpler approach, unclear readings and your pick.
- Shape the data first: types and one owning module.
- Define each fact (constant, path, format) once and import it.
- Search before adding a helper or name.

## Simple

- Add no unrequested feature, option, abstraction or error path.
- Give a function one job: answer or change state, not both.
- Inline a one-caller wrapper, adapter or pass-through.
- Give a caller needing a flag its own function.
- Extract on the third copy, or sooner when copies encode one rule.
- Write the plain, surely correct version; optimise only what you measured.
- Trace every changed line to the request; match local style.
- Remove only what your change left unused; report other dead code on a `Noticed:` line.
- Before the last check, cut what the task does not need: impossible guards, compatibility paths, unrelated edits, scratch files.
- Shorten a diff much longer than the problem.

## Design

- Give a module a small interface hiding its inside.
- Hold each rule in one type, table or state machine, not per-caller branches.
- Check input once at a boundary; trust it inside.
- Compute in pure functions inside a thin input-output shell.
- Keep state small: return over mutate, local over module, derived over synced.
- Make an operation safe to run twice.
- Give each worker its own copy of shared state before adding locks.
- Replace an API in one change: move every caller, delete the old one.
- Fit a new requirement in as if it was always there.

## Errors

- Catch only to recover or add context; otherwise throw naming operation and bad value.
- Never return `null` or `false` to mean failure.
- Guard only reachable states; fix an impossible one at its source.
- Word an error as the state found.

## Readability

- Name a thing by its meaning, one name everywhere.
- No made-up abbreviation or empty word (`data`, `info`).
- Name a boolean as a question: `isEmpty`.
- Put reasons in names, tests or commit messages.
- Comment only for a license header, public API doc or behaviour an outside dependency forces.
- Keep others' comments; fix or delete one only when your change makes it false.
- Use early returns and flat control flow.
- Report on a `Noticed:` line a function over ~50 lines or 3 nesting levels, or a file over ~300.

## Tests

- Take expected values from requirements, never from running code.
- Assert what a caller sees, not internals.
- Pick fixture values no wrong implementation matches by accident.
- A check that finds nothing to inspect fails.
- Every script has a test that fails when it breaks.
