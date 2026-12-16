# The brief

`docs/specs/<topic>.md`, sections in order:

- **Goal:** why.
- **Verdict:** `go`, `clarify` or `stop`, and the likeliest failure.
- **Decisions:** the user's choices.
- **Non-goals:** what it will not do.
- **Facts:** each with `path:line` or URL.
- **Acceptance:** what the user sees.
- **Manual checks:** what only a person can check.
- **Plan basis:** `Repository:`, `Branch:` and `Commit check:` (passes at the end of each wave, and takes seconds: lint, typecheck, compile or the task's test file, never a suite CI runs).
- **Success criterion:** one command proving the whole change.
- **Tasks:** in build order: shared types or contracts first, then tasks with disjoint `Files:`, which build runs as one wave. Small edits to one screen or component are one task; its `Proof:` is the typecheck plus one targeted check of the touched route or component, or one Playwright spec (`npx playwright test <spec>`), never a DOM unit test or the whole E2E suite.
- **Open points** and **Log**, when any.

## A task

A heading and one line:

```markdown
### Task 2: write the CSV header once
Depends on: 1 | Files: `src/export.rs` | Data: rows from `list_orders()` | Proof: cargo test one_header
```

- **Depends on:** task numbers, or `none`.
- **Files:** every path it writes.
- **Data:** what it reads or changes.
- **Proof:** one command that fails before and passes after.
- **Model: <model> <effort> <rule>**, optional: the `bossy route` result with its rule id, such as `haiku low R4`; `opus medium` when the task needs judgment or design.
- **Red: none (<reason>)**, optional: when the proof cannot fail first, as in every refactor.
