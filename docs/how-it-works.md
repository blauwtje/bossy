# How bossy picks a model

The boss is your session on Sonnet 5.5 at medium effort.
Its routing rules sit in its own prompt, so picking a model costs no extra prompt per request.

## Small jobs stay with the boss

The boss asks three questions:

1. Is the fix unknown?
2. Is there no test that proves it?
3. Does it change over 40 lines?

With at most one yes and 40 lines or fewer, it does the job itself.
Judgment work, and anything touching auth, secrets, security or stored data, goes to a worker.

## The first pick for a worker

The kind of job sets the first model:

| Job | Model |
|---|---|
| Find or read files | Haiku |
| Build most tasks | Sonnet |
| Check the result, decide architecture | Opus |

The full list is the [start table](../scripts/lib/routes.json).
Design, review, planning and other work judged on quality start at Opus medium, the judgment floor.

## When a worker fails

If the model was too weak, the task moves one step up the ladder, from Haiku low to Opus xhigh.
Fable and max run only when you ask.

After each verdict the boss records the model, effort and outcome per kind of job in `~/.claude/agent-memory/orchestrator/`.
The next pick reads that.

## What it costs

Its prompt adds 1,660 tokens to the first request of a session; later requests read them from the cache.
In the 9 benchmark runs the boss did every job itself, so what the Opus workers add is not measured yet.
On those tasks bossy cost 1.09x Sonnet 5.5 medium alone, 9% more.
If Sonnet alone fits your work, `/bossy off` turns bossy off.
More in [Honest numbers](../evals-cost/HONEST-NUMBERS.md).
