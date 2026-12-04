# Code

**Write the least code the next reader understands in one pass.** A deleted line is a gain. Lint and formatter decide style; these rules decide the rest.

## Think first

- Before coding, state your assumptions, trade-off, simpler approach and each unclear reading, and say which you take.
- Shape the data first: name its types and the one module that owns them.
- Keep each fact (constant, path, format) in one place and import it. Search before adding a helper or name; a copy drifts.

## Simple

- Add no feature, option, abstraction or error path nobody asked for.
- Give a function one job: it answers or changes state, not both.
- Inline a wrapper, adapter or pass-through with one caller.
- Give a caller that needs a flag its own function.
- Extract on the third copy, or sooner when the copies encode one rule.
- Write the plain version that is surely correct; optimise only what you measured.

## Surgical

- Trace every changed line to the request and match the style there; remove only what your change left unused. Report other dead code on a `Noticed:` line.

## Design

- Give a module a small interface that hides its inside, so callers know the least.
- Hold each rule in one type, table or state machine, not branches over callers, so an invalid state cannot be written.
- Check input once where it crosses a boundary (arguments, files, config, network) and trust it inside.
- Compute in pure functions, with input and output in a thin shell.
- Keep state small: return over mutate, local over module, derived over synced.
- Make an operation safe to run twice.
- Give each worker its own copy of shared state (a worktree or a file) before you add locks.
- Replace an API by moving every caller and deleting the old one in one change.
- Fit a new requirement in as if it had always been there.

## Errors

- Catch only where you can recover or add context. Otherwise throw with the operation and the bad value; never return `null` or `false` to mean failure, since a caller must then check it.
- Guard only a state that can happen, and fix an impossible one where it is produced.
- Word an error as the state you found: "session not found".

## Readability

- Name a thing by what it means, with one name everywhere and no made-up abbreviation or empty word (`data`, `info`, `tmp`, `handle`). Name a boolean as a question: `isEmpty`.
- Put the reason in a name, test or commit message. Write no comment except a license header, a public API doc or a note on behaviour an outside dependency forces. Keep a comment someone else wrote; fix or delete it only when your change makes it false.
- Use early returns and flat control flow. Report on a `Noticed:` line a function past about 50 lines or 3 levels of nesting, or a file past about 300 lines.

## Tests

- Take the expected value from the requirement, never from running the code.
- Assert what a caller can see, so a broken behaviour fails and a rewritten inside does not.
- Pick fixture values a wrong implementation cannot match by accident.
- A check that finds nothing to inspect fails; every script has a test that fails when it breaks.

## Before you report

Before the last check, delete from your diff what the task does not need: impossible guards, compatibility paths, unrelated edits, scratch files. If it is much longer than the problem, rewrite it shorter.
