# Code

**Write the least code the next reader understands in one pass.** Every line costs reading, keeping and debugging, so a deleted line is a gain. The project's lint and formatter decide style; these rules decide the rest.

## Think first

- State your assumptions and the trade-off. With two readings, name both and ask instead of picking one silently.
- Shape the data first: name the types and the one module that owns them. The logic follows from the shape.
- Search the project before you add a helper or a name, because a second copy drifts.

## Simple

- Add no feature, option, abstraction or error path nobody asked for.
- Subtract before you add: delete dead code and needless layers first, then build on what is left.
- Inline a wrapper, adapter or pass-through with one caller.
- Give a caller that needs a flag its own function.
- Extract on the third copy, or sooner when the copies encode one rule.
- Write the plain version that is surely correct, and optimise only a path you measured.

## Surgical

- Trace every changed line to the request, in the style already there.
- Leave nearby code alone. Remove only what your change left unused, and report other dead code on a `Noticed:` line.

## Design

- Hold a rule in one type, table or state machine, not in branches spread over callers, so an invalid state cannot be written.
- Check input once where it crosses a boundary (arguments, files, config, network) and trust it inside.
- Compute in pure functions and keep input and output in a thin shell around them.
- Keep state small: return over mutate, local over module, derived over synced.
- Make an operation safe to run twice.
- Give each worker its own copy of shared state, such as a worktree or a file, before you add locks.
- Replace an API by moving every caller and deleting the old one in the same change.
- Fit a new requirement in as if it had been there from the start, not bolted on.

## Errors

- Catch only where you can recover or add context. Otherwise throw with the operation and the bad value, and never return `null` or `false` to mean failure.
- Guard only a state that can happen, and fix an impossible one where it is produced.
- Word an error as the state you found: "session not found".

Bad:

```js
function findUser(id) {
  try { return users.get(id) ?? null; } catch { return null; }
}
```

Good:

```js
function findUser(id) {
  const user = users.get(id);
  if (!user) throw new Error(`user not found: ${id}`);
  return user;
}
```

`Map.get` never throws, so the bad version turns "not found" into a null every caller must check.

## Readability

- Put the reason in a name, a test or the commit message. Write no comment unless an outside dependency forces one.
- Use early returns and flat control flow. Report on a `Noticed:` line a function past about 50 lines or 3 levels of nesting, or a file past about 300 lines.
- Write no em-dash; use a comma, a colon, a period or parentheses.

## Tests

- Take the expected value from the requirement, never from running the code.
- Assert what a caller can see, so a broken behaviour fails and a rewritten inside does not.
- Pick fixture values a wrong implementation cannot match by accident.

## Before you report

Read your diff once and delete what the task does not need: narrating comments, impossible guards, compatibility paths, unrelated edits and scratch files. When the diff is much longer than the problem, rewrite it shorter.
