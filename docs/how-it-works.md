# How bossy picks a model

The boss is your session. `/bossy:orchestrate` runs its own turn on Sonnet 5.5 at medium effort; later turns run on the model you started the session with.
A model switch rewrites the prompt cache: at 50k tokens of context, a switch to Sonnet costs about $0.20, a cache read $0.005.
An effort switch keeps the cache, so bossy keeps the boss on one model and varies the workers.
Its routing rules sit in its own prompt, so picking a model costs no extra prompt per request.

## Small jobs stay with the boss

The boss asks three questions:

1. Is the fix unknown?
2. Is there no test that proves it?
3. Does it change over 40 lines?

With at most one yes and 40 lines or fewer, it does the job itself.
Judgment work, and anything touching auth, secrets, security or stored data, goes to a worker.

## The first pick for a worker

Find, read, web and check jobs start from the [start table](../scripts/lib/routes.json).
For build and diagnose jobs the boss runs [`scripts/route.mjs`](../scripts/route.mjs) with what it knows about the task.
The first matching rule sets the model:

| Rule | When | Model | Lowest pick |
|---|---|---|---|
| R1 | the result is judged on quality (design, review, planning) | Opus | Opus medium |
| R2 | it touches auth, secrets or stored data | Opus | Opus medium |
| R3 | the cause is unknown and no test proves the fix | Opus | Opus medium |
| R4 | the exact edit is given or a script makes it, and a test proves it | Haiku | Haiku low |
| R5 | everything else | Sonnet | Sonnet low |

Effort starts at low and goes up one step for each of: over 3 files or 40 lines, 3 or more modules, no full proof, an unknown cause, a risky area, and each earlier failure.
Haiku and Sonnet stop at high; only Opus reaches xhigh.

Ten example jobs and their picks:

| Job | Pick |
|---|---|
| Fix a typo | Haiku low |
| Rename across 30 files | Haiku medium |
| Add a test for existing code | Sonnet low |
| Fix a bug that has a failing test | Sonnet medium |
| Build a feature over 3 modules | Sonnet high |
| Change auth | Opus medium |
| Fix a bug with no repro | Opus high |
| Find why something is slow | Opus high |
| Design an API | Opus high |
| Migrate stored data | Opus xhigh |

## When a worker fails

If the model was too weak, the task moves one step up the ladder, from Haiku low to Opus xhigh.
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
