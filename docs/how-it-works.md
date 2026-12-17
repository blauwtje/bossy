# How bossy picks a model

The boss is your session: `/bossy:orchestrate` runs on the model you started it with, and bossy varies only the workers.
Its routing rules sit in its own prompt, so picking a model costs no extra prompt per request.

## Why the boss keeps your model

Each model has its own prompt cache, so a switch reads the whole history uncached.
At 50k tokens of context the first turn after a switch to Sonnet costs about $0.20, against $0.01 for the cached read on Opus.
One small job after a switch from Opus to Sonnet costs more than staying, at every size of the open session:

| Context in the session | Extra cost of the switch |
|---|---|
| 20k, a fresh session | $0.01 to $0.03 |
| 50k | $0.06 to $0.13 |
| 100k | $0.16 to $0.30 |

This is an estimate: the tokens of the 9 benchmark runs repriced, with a 5-minute and a 1-hour cache.
So pick the model at the start (`claude --model sonnet --effort medium`) instead of switching halfway.

## Clear jobs stay with the boss

Which way the boss goes depends on your request.

1. If everything is decided and the job fits in one session, it writes failing tests, then builds and proves the work itself, without a plan.
2. If there's a choice only you can make, it asks you one question at a time and says which answer it would pick.
3. If the job won't fit in one session, lands in parts or has to be picked up later, it plans with `/bossy:spec` and builds with `/bossy:build`.

Changes to auth, secrets, security or data that can be lost still go to a worker.
The boss builds a stored format change itself. A reviewer checks it when it adds or deletes more than 40 lines or a path names a risk.
A boss below Opus also hands judgment work, such as a design or a review, to an Opus worker.

## The first pick for a worker

Find, read, web and check jobs start from the [start table](../scripts/lib/routes.json).
For build and diagnose jobs the boss runs `bossy route` ([`scripts/route.mjs`](../scripts/route.mjs)) with the kind, one domain and a word for each trait that holds.
The call is `bossy route "<kind>" <domain> [trait ...]`, and [`routes.json`](../scripts/lib/routes.json) is the one source of the kinds, domains, traits, rules and ladder.
The traits are judgment, unknown-cause, no-proof, big, coupled, mechanical and failed, and `failed` repeats once per earlier failure.
Spec runs it at plan time for each task a builder will run and writes `Model: <model> <effort> <rule>`, so build makes no route call.
The first matching rule sets the model:

| Rule | When | Model | Lowest pick |
|---|---|---|---|
| R1 | the result is judged on quality (design, critique, planning) | Opus | Opus medium |
| R6 | the domain is security or data, the exact edit is given, a test proves it and the cause is known | Opus | Opus low |
| R2 | the domain is security or data | Opus | Opus medium |
| R3 | the cause is unknown and no test proves the fix | Opus | Opus medium |
| R4 | the exact edit is given or a script makes it, and a test proves it | Haiku | Haiku low |
| R5 | everything else | Sonnet | Sonnet low |

Risk comes from the domain: security and data are the risky domains.
Effort starts at low and goes up one step for each of: over 3 files or 40 lines, 3 or more modules, no full proof, an unknown cause and each earlier failure.
Risk adds no step, because it already picks the model and the lowest pick.
bossy stops Haiku and Sonnet at high by choice, because a stronger model is the next step; only Opus goes to xhigh.

Example jobs and their picks:

| Job | Pick |
|---|---|
| Fix a typo | Haiku low |
| Rename across 30 files | Haiku medium |
| Add a test for existing code | Sonnet low |
| Fix a bug that has a failing test | Sonnet medium |
| Build a feature over 3 modules | Sonnet high |
| Change auth | Opus medium |
| Make a precise, tested edit in auth | Opus low |
| Fix a bug with no repro | Opus high |
| Find why something is slow | Opus high |
| Design an API | Opus high |
| Migrate stored data, no test, over 3 files | Opus high |

A backend bug with an unknown cause and no test counts two steps, so it gets Opus high under R3, not Opus medium.

## The bug review

Next to the checker, which asks whether the work is done, a [reviewer](../agents/reviewer.md) looks only for bugs.
`bossy diff-scope` reads the diff and prints the reviewer's model and effort, so the boss makes no choice.
When one session built the change, no proof needed a fix and no stored format changed (`--solo`), the reviewer only runs if the change touches a risk path, has no tests or changes more than 400 lines of code.
In that case tested money code counts as no risk path.
The model follows the risk that the file paths show: Opus when a path names a boundary (auth, secrets, security, input, stored data or money), Sonnet elsewhere.
The effort follows the size, with the points above: over 3 code files or 40 code lines, 3 or more folders, no test that covers it.

| Change | Review |
|---|---|
| Docs; or, outside a boundary, renames nobody imports or at most 40 source lines added and 40 deleted | none |
| Over 40 lines, mostly tests | Sonnet low |
| Over 40 code lines with a test | Sonnet medium |
| The same without a test, or in 3 or more folders | Sonnet high |
| A small change in auth | Opus medium |
| Over 40 code lines in auth without a test | Opus high |
| The same in 3 or more folders | Opus xhigh |

On one 12-file diff with 8 known bugs, 2 runs each, Sonnet high found 5 and 4 and Opus medium found 4 and 5, at 2.6 times the cost.
Two runs on one diff show no gain from Opus, so ordinary changes get the cheaper Sonnet.
On 6 small diffs, 1 run each, Sonnet low found the same known bugs as Sonnet high.

## When a worker fails

If the model was too weak, the task moves one step up the ladder: Haiku low, medium, high, Sonnet low, medium, high, Opus low, medium, high, xhigh.
A step up from a model's highest effort goes to the next model's medium, so Haiku high goes to Sonnet medium and Sonnet high goes to Opus medium, skipping Opus low.
A step down goes to the previous pair, so Opus medium goes to Opus low.
Fable and max run only when you ask.

After each verdict the boss records the model, effort, outcome and rule in `~/.claude/agent-memory/orchestrator/`.
Two model failures at a rule's pick in 90 days move its next pick one step up.
Five passes with a full proof and no model failure in 30 days move it one step down, never below the rule's lowest pick.

## What it costs

Its prompt adds 1,660 tokens to the first request of a session; later requests read them from the cache.
In the 9 benchmark runs the boss did every job itself, so what the Opus workers add is not measured yet.
On those tasks bossy cost 1.09x Sonnet 5.5 medium alone, 9% more.
If Sonnet alone fits your work, `/bossy off` turns bossy off.
More in [Honest numbers](../evals-cost/HONEST-NUMBERS.md).
