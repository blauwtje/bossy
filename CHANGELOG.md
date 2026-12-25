# Changelog

Versions follow [Semantic Versioning](https://semver.org/spec/v2.0.0.html). A
skill's trigger, a skill or agent name, and the `bossy:` namespace are the public
surface: renaming or removing one is a breaking change, adding one is a minor
release, and a body rewrite that keeps the trigger is a patch.
Start the line of a breaking change with `Breaking:`.

## Unreleased

### Added

- Eval case `orchestrate-escalate-after-failure` fails when the lead calls a builder before the red test run and two failing attempts; Sonnet 5.5 medium passed 3 of 3 at $0.27.
- `npm run bench -- --arm leads` compares bossy on an Opus and on a Sonnet lead with Opus and Sonnet alone, all at effort medium. On the 9 heldout cases bossy on Sonnet passed 16 of 18 like Sonnet 5.5 medium alone, at $3.91 against $2.29.
- 15 eval cases `evals/reviewer-*` test whether the reviewer reports one repeated bug as one line, a single bug once, and a clean diff as `CLEAN`.

### Changed

- `npm run check` runs the tests and the verifier side by side with six test files at once: 62.2 s to 24.3 s, median of 3 interleaved pairs on a 15-core Mac.
- A skill may set `model` and `effort` when it has `context: fork`, since it then runs as a subagent; without fork the check still rejects them.
- Every agent must set `maxTurns`; the orchestrator now stops after 100 turns and returns partial output.
- The orchestrator no longer lists `Poll`, which is no Claude Code tool.
- Bench case `large-find-callers` adds a re-export and a 3-argument caller, so one Grep no longer answers it.
- The builder and researcher drop their batch and no-narration lines; on 2 cases (Sonnet 5.5 medium, 2 runs) bossy passed 4 of 4 at $0.41 without them against 3 of 4 at $0.57 with them.
- The orchestrator says a decided job of any size is built directly, instead of naming the removed 40-line limit.
- The reviewer now gives one line per cause and lists every place a repeated mistake occurs on that line. On the held-out cases (Opus 5.5 medium, 4 runs each), the repeated-bug score rose from 3 of 8 to 8 of 8 at the same cost of $0.060 per run.
- `/bossy:orchestrate` now builds a decided job itself when it fits in one session, without a plan and without the old 40-line limit. It asks you when a choice is yours, and only plans work that outlasts the session. In eval case `heldout-build-split-big-batch`, that line limit had sent the work to 6 helpers, which ran into the 300 s limit after spending $0.81.
- `/bossy:orchestrate` builds a change to a stored format itself instead of sending it to a builder and checker. A reviewer checks it above 40 added or deleted lines or on a risk path; a smaller one gets no second look. Auth, secrets, data loss and security still go to workers.
- When one session built a change and no proof needed a fix (`bossy diff-scope --solo`), a bug review only runs if the change touches a risk path, has no tests or changes more than 400 lines of code. Tested money code no longer counts as a risk path there.
- The orchestrator agent can now run skills, and it leads on Sonnet at effort medium. On the 9 heldout cases (2 runs each, 2026-12-17) an Opus 5.5 medium lead passed 15 of 18 at $7.64, a Sonnet 5.5 medium lead 16 of 18 at $3.91.
- `/bossy:spec` hands off its build prompt for the same session and no longer tells you to switch to Sonnet, since a model switch reads the whole history uncached.
- When bossy caps a helper's Bash call at 120 s, the helper is now told so and to run longer work in the background.
- A release no longer skips the numbers used before the restart, so 1.1.0 and 2.0.0 can come again.
- Route memory reads a kind name as it stands. A kind name that no longer exists gets the default route from `pick`, an error from `next`, and no floor from a saved correction.
- The bench counts only `Agent` calls, because Claude Code no longer writes `Task` calls.
- `/bossy:build` no longer stops on a file outside the plan: it names the file in the report. Eval case: `build-file-outside-plan`.
- `/bossy:build` repairs a wrong task in the plan file itself and asks you only when the Acceptance is wrong. Eval case: `build-unrunnable-plan`.
- `/bossy:build` simplifies before the review, reruns the checks after a review fix, commits those fixes, and leaves changes you already had alone, also in a file you both changed.
- `/bossy:build` judges only its own commits with the new `bossy diff-scope --committed`, so your open work no longer starts a review or a simplify pass. Eval case: `build-review-pair`, passed 1 of 1 on Sonnet 5.5.
- `/bossy:spec` runs each proof once while planning.
- `/bossy:build` does a task itself unless the plan names a heavier model. Eval case: `build-model-field`.
- `bossy diff-scope` asks for a simplify pass only above 40 added code lines, no longer for each new file.
- `bossy diff-scope` counts fees, prices, discounts, refunds, uploads and webhooks as a boundary, and style files and input components no longer.
- The README puts `/bossy:orchestrate` first as the one command you need and shows what bossy gains per task size. Where it did no better than Sonnet 5.5 high alone is in `evals-cost/HONEST-NUMBERS.md`.

### Fixed

- Eval case `build-red-first` no longer fails a run that saw the test fail through `tail`, fixed `src/sum.js` with `sed -i`, or showed the green run only through `bossy run-proof`; an empty run still fails. On Sonnet 5.5, 3 saved runs that the old grader failed now pass, and 3 new runs passed 3 of 3 at $0.29.
- `npm run bench` turns off npm's update check in each eval, which the eval sandbox blocked as a network call to registry.npmjs.org.
- `npm run bench` puts the folder of global Node packages on the eval PATH, so `npm` and `npx` run inside the eval sandbox instead of failing with `Cannot find module`.
- The honest numbers page no longer says bossy's runs made no Agent and no Opus calls: in the 2026-12-17 heldout runs the Sonnet lead started workers in 7 of 18 runs, Opus ones in 3.
- `/bossy:build` picks up a run that was cut off at its first start commit, so the last review also covers the tasks built before the break.
- `bossy diff-scope` sees the boundary word after an abbreviation, as in `JWTAuth.ts` and `CSVUpload.ts`.
- `bossy diff-scope` no longer counts a style source map or a `.json` token file with a design word in its path, such as `tokens.css.map` and `theme.tokens.json`, as auth; `tokens.json` and `access-tokens.json` still count.
- `/bossy:build` says what to do when a check after the last task fails: one fix and a rerun, then `BLOCKED`.
- `/bossy:build` reruns the last 5 proofs when it resumes.
- A builder no longer calls the plan wrong on a `Red: none` task whose proof already passes, and reports a finished read-only diagnosis as `DONE`.

### Removed

- The orchestrator's tier-name line (Intern, Junior, Senior) and the check that required it: nothing read those names.
- `/bossy:build` no longer builds tasks side by side, and `bossy wave` is gone: no measured run gained from it. It now runs the plan's `Commit check:` before each task's commit.
- `bossy cover` is gone: spec runs each proof, and build names a file outside the plan in its report.
- `/bossy:build` reads the plan file itself instead of a copy, and no longer stops when the plan's `Commit check:` already fails before the first task.
- `/bossy:spec` reads the code itself and no longer starts a helper per code area or one that rereads the plan.
- Breaking: `/bossy:build` only runs an existing plan file and no longer starts on 'build this' or 'implement X'. Give work without a plan to `/bossy:orchestrate`.
- `/bossy:gain --details` drops the subagent runs line and `BOSSY_TELEMETRY`, because nothing writes that log any more.
- A hook can no longer return an error text or an exit code, because no bossy hook did.
- The gate no longer searches for a tier name that bossy stopped using.
- The site drops three style rules that no element used.

## 1.0.1 - 2026-12-15

### Highlights

- **The version numbers start again at 1.0.1.** **bossy itself works the same as 6.0.0.** **Update as usual with `claude plugin update bossy@blauwtje`.**

### Changed

- The version numbers and this changelog start again after 6.0.0; the first number is 1.0.1, because 1.0.0 was used in November.
- A release raises the first number only for a line under `## Unreleased` that starts with `Breaking:`; before, every `### Removed` heading did, so one removed internal check gave 6.0.0.

### Fixed

- `package-lock.json` names the license Apache-2.0, as `LICENSE` does; it still said MIT.
