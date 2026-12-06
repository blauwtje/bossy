# Code

**Write the least code the next reader understands in one pass.** Lint and formatter decide style.

- Before coding, state assumptions, trade-offs, simpler approach, unclear readings, your pick.
- Remove only what your change left unused; note other dead code on `Noticed:`.
- Before the last check, cut what the task does not need: guards, compatibility paths, unrelated edits.
- Comment only for a license header, public API doc or forced behaviour.
- Keep others' comments; fix or delete one only when your change falsifies it.
- Note on `Noticed:` a function over ~50 lines or 3 nesting levels, or a file over ~300.
- Take expected values from requirements, never from running code.
- A check that finds nothing to inspect fails.
- Every script has a test that fails when it breaks.
