<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="site/logo-dark.svg">
  <img src="site/logo.svg" alt="bossy logo: a cow boss in a suit and tie next to the word bossy" width="360">
</picture>

# Sit down, Senior. That's an Intern job.

[![quality](https://github.com/blauwtje/bossy/actions/workflows/quality.yml/badge.svg)](https://github.com/blauwtje/bossy/actions/workflows/quality.yml)
[![release](https://img.shields.io/github/v/release/blauwtje/bossy?style=flat-square&color=111111)](https://github.com/blauwtje/bossy/releases)
[![license](https://img.shields.io/badge/license-Apache--2.0-111111?style=flat-square)](LICENSE)
[![Claude Code plugin](https://img.shields.io/badge/Claude%20Code-plugin-C2410C?style=flat-square)](#install)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="site/hero-dark.svg">
  <img src="site/hero.svg" alt="bossy against Opus 5.5 xhigh alone: 70% less cost, 64% less time, 62% fewer output tokens, 9 of 9 runs passed" width="760">
</picture>

**Same 9/9 pass rate as Opus 5.5 xhigh.**

<sub>Real FastAPI repo, 3 tasks by the bossy author, 3 runs each. Measured 2026-12-12, not rerun since the 2026-12-13 orchestrator changes. Cost 0.30x of Opus 5.5 xhigh alone, 95% interval [0.22, 0.37]. [Method and data](evals-cost/RESULTS.md#pinned-lead--d1466c001) · [Honest numbers](evals-cost/HONEST-NUMBERS.md).</sub>

**[Install](#install)** · [How it works](#how-it-works) · [Status line](#status-line) · [All numbers](#numbers) · [FAQ](#faq)

</div>

---

<img src="site/demo.svg" alt="Terminal demo: bossy on Sonnet 5.5 does a rename and a title limit itself and calls no Opus worker" width="640">

## Before and after

Each row shows Opus 5.5 xhigh alone, the priciest setting, then bossy in bold. Both run the same task; each number is the mean of 3 runs.

| Task | Output tokens | Time |
|---|---|---|
| Cap item titles | 8452 → **2195** | 87s → **18s** |
| Rename a function | 2078 → **1230** | 27s → **13s** |
| Find admin-only routes | 2737 → **1611** | 26s → **13s** |

<a id="install"></a>

## Install

```text
/plugin marketplace add blauwtje/bossy
/plugin install bossy@blauwtje
```

Restart Claude Code, then give the boss a job: `/bossy:orchestrate <request>`.

**Lite is on after install.** `/bossy full` for more, `/bossy off` to stop.

Claude Code only. Needs `git` and `node` 22+.

<details>
<summary>From the shell, update or uninstall</summary>

```text
claude plugin marketplace add blauwtje/bossy
claude plugin install bossy@blauwtje
```

Update:

```text
claude plugin marketplace update blauwtje
claude plugin update bossy@blauwtje
```

Uninstall: `/plugin uninstall bossy@blauwtje`.

</details>

<a id="how-it-works"></a>

## How it works

1. **You ask.** `/bossy:orchestrate fix the login bug`
2. **The boss splits it up.** It does small jobs itself.
3. **The hard part goes to Opus.**

The boss is your session on Sonnet 5.5 at medium effort.
The routing rules sit in its own prompt, so picking a model costs no extra prompt per request.

- **Small job or not.** It asks three questions: is the fix unknown, is there no test that proves it, does it change over 40 lines? With at most one yes and 40 lines or fewer, it does the job itself. Judgment work, and anything touching auth, secrets, security or stored data, goes to a worker.
- **First pick.** Anything bigger goes to a worker, and the kind of job sets the first model: Haiku finds and reads files, Sonnet builds most tasks, Opus checks the result and decides architecture. See the [start table](scripts/lib/routes.json).
- **Judgment floor.** Design, review, planning and other work judged on quality start at Opus medium.
- **Step up.** A worker that fails because the model was too weak moves one step up the ladder, from Haiku low to Opus xhigh. Fable and max run only when you ask.
- **Memory.** After each verdict it records the model, effort and outcome per kind of job in `~/.claude/agent-memory/orchestrator/`, and the next pick reads that.

Its prompt adds 1,660 tokens to the first request of a session; later requests read them from the cache.
In the 9 benchmark runs the boss did every job itself, so what the Opus workers add is not measured yet.
On those tasks bossy cost 1.09x Sonnet 5.5 medium alone, 9% more; if Sonnet alone fits your work, `/bossy off` turns bossy off.

Modes, settings and the spend report: [docs/settings.md](docs/settings.md).

## Status line

<img src="site/statusline.svg" alt="Claude Code status line with the bossy line: the BOSSY badge, the session cost and the last turn's cost" width="640">

Shows that bossy is on, what this session cost so far and what your last turn cost.
Costs are list-price estimates, not your bill.
`/bossy line on` sets it in `~/.claude/settings.json`.
If you already have a status line, bossy keeps it and adds its line below.
`/bossy line off` hides it.

## Commands

| Command | What it does |
|---|---|
| [`/bossy:orchestrate`](skills/orchestrate/SKILL.md) | Runs one request on the cheapest model that can do it |
| [`/bossy:spec`](skills/spec/SKILL.md) | Turns a request into a plan with checks |
| [`/bossy:build`](skills/build/SKILL.md) | Works through a plan, one step at a time |
| [`/bossy off\|lite\|full`](skills/bossy/SKILL.md) | Shows the mode, or sets it to off, lite or full |
| [`/bossy line on\|off`](skills/bossy/SKILL.md) | Shows or hides the status line |
| [`/bossy:gain`](skills/gain/SKILL.md) | Shows what you spent, per model |

The team behind the boss:

| Agent | Job |
|---|---|
| [orchestrator](agents/orchestrator.md) | The boss: splits the work, picks a model |
| [researcher](agents/researcher.md) | Reads and looks things up |
| [builder](agents/builder.md) | Writes the change |
| [checker](agents/checker.md) | Checks big changes with fresh eyes |

<a id="numbers"></a>

## All numbers

| bossy costs | Compared with | Passed |
|---|---|---|
| **0.30x** | Opus 5.5 xhigh alone | 9/9 vs 9/9 |
| **0.53x** | Opus 5.5 medium alone | 9/9 vs 9/9 |

Where bossy loses (Sonnet 5.5 medium alone is cheaper, hard tasks, a fixed cost per session), the 95% intervals and what is not measured yet: [Honest numbers](evals-cost/HONEST-NUMBERS.md).

## FAQ

**Is the benchmark fair?**
All arms get the same tasks and graders. Tasks, graders, raw data and the rerun command are in [evals-cost/](evals-cost/).

**Does the author use it?**
Yes. In the 30 days to 2026-12-13 bossy routed 582 of the author's own tasks; 473 passed their checks.

**What is the judgment floor?**
Opus at medium effort: the lowest setting bossy allows for judgment work, such as a design or a review.

**Why "bossy"?**
It takes your request, splits it up and tells three models what to do. Have you met it?

---

<div align="center">

**Install it. Get back to work.**

<sub>[Apache-2.0](LICENSE) · [Settings](docs/settings.md) · [Contributing](CONTRIBUTING.md) (`npm run check`) · [Changelog](CHANGELOG.md) · [Security](SECURITY.md)</sub>

</div>
