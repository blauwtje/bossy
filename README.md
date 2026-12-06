<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="site/logo-dark.svg">
  <img src="site/logo.svg" alt="bossy logo: a cow boss in a suit and tie next to the word bossy" width="420">
</picture>

# Bossy make Claude Code boss the cheap workers

**The cow boss sends every task to the cheapest tier that can do it.**

### *"Sit down, Senior. That's an Intern job."*

[![quality](https://github.com/blauwtje/bossy/actions/workflows/quality.yml/badge.svg)](https://github.com/blauwtje/bossy/actions/workflows/quality.yml)
[![license](https://img.shields.io/badge/license-MIT-111111?style=flat-square)](LICENSE)
[![Claude Code plugin](https://img.shields.io/badge/Claude%20Code-plugin-C2410C?style=flat-square)](#install)

<p><b>31% lower cost</b> &nbsp;·&nbsp; <b>97% less use of Opus</b>, the priciest model in the test &nbsp;·&nbsp; <b>100% of runs pass every check</b>, against 89%</p>
<sub>Compared with Claude Code alone on Opus 5.5 high, over 18 coding tasks run 3 times each. <a href="evals-cost/">Open the benchmark</a></sub>

<img src="site/demo.svg" alt="Terminal demo: bossy does a small rename itself, 29% cheaper than Claude Code alone, then hands a dark mode toggle to the Intern (Haiku), the Junior (Sonnet) and the Senior (Opus), who passes it" width="640">

**[Install](#install) · [Tiers](#tiers) · [How the boss decides](#how-the-boss-decides) · [Numbers](#numbers) · [Example](#example) · [Commands](#commands-and-agents) · [FAQ](#faq)**

</div>

---

## Install

```text
/plugin marketplace add blauwtje/bossy
/plugin install bossy@blauwtje
```

Restart Claude Code. Then put the request on the desk: `/bossy:orchestrate <request>`.

Update:

```text
claude plugin marketplace update blauwtje
claude plugin update bossy@blauwtje
```

Claude Code only. Needs git, `bash` on `PATH` and `node` 22 or newer. Uninstall: `/plugin uninstall bossy@blauwtje`.

---

You know this boss. Short questions. Zero small talk. Never lets the Senior go hunt for a file. Splits your request into small jobs, points at the cheapest worker for each one, and wants fresh eyes on big changes.

bossy puts that boss in charge of Claude Code.

## Why it exists

One session on one big model does every job at one price: the file hunt, the rename, the test run and the hard design call. Most of those jobs do not need the big model. The cheap ones are fine on Haiku, the build work is fine on Sonnet, and only a few jobs need Opus.

The catch is that a cheap model on a hard job costs more in the end, through retries and a wrong answer. So bossy does not guess. It starts cheap, makes every task carry a proof that can run, and only moves up when the proof fails.

## Tiers

Nobody gets a job they are overqualified for. Three tiers, three models.

| Tier | Model | Takes | The boss says |
|---|---|---|---|
| Intern | Haiku | Finding a file or a fact, reading and summarising many files | *"Intern, go find it."* |
| Junior | Sonnet | Building a task, writing a skill, agent or doc, answering from the web or docs | *"Junior, build it. Prove it."* |
| Senior | Opus | Hard scripts and hooks, unknown failures, architecture, security, and the check of a big change | *"Fine. Call the Senior."* |

Small task, known fix, at most 40 lines? No tier at all, and no checker, unless it touches auth, secrets, data loss, a security boundary or a stored format. The full start table is in [agents/orchestrator.md](agents/orchestrator.md).

> *"Easy work stays on my desk. I'll do it myself."*

## How the boss decides

1. **Split.** *"Small jobs. One proof each."* The request becomes tasks, and each task carries a proof that can run.
2. **Route.** *"Cheapest worker that fits."* Each task starts on the cheapest model and effort for its kind, and the log of earlier passes can move that pick.
3. **Move up.** *"Failed? Find out why."* A gap in the brief gets a fixed brief on the same model. A complete brief that still failed gets a stronger model. Two model fails, three fails of any kind or no stronger model left: `BLOCKED`. The ladder is in [agents/orchestrator.md](agents/orchestrator.md).

### The log

After every verdict the boss writes one line to a log on your machine: the task kind, the model, the effort, the outcome and the tokens. The next pick for the same kind of task reads it. The log is an append-only file under `~/.claude/agent-memory/orchestrator/`. Delete it and the boss starts from the table again.

## Numbers

bossy against Claude Code alone, both starting on Opus 5.5 high: 18 coding tasks, 3 runs each, list prices, 2026-12-06. Claude Code alone is 100%.

| | Claude Code alone | With bossy |
|---|---|---|
| Cost | 100% | **69%**, 31% lower |
| Tokens handled by Opus, the priciest model in the test | 100% | **3%**, 97% fewer |
| Runs where every check passed | 89% | **100%** |
| Time | 100% | 102%, 2% slower |
| Tokens in total, most of them on cheaper models | 100% | 131%, 31% more |

Bigger tasks are mixed: a question over about 120 modules cost 53% less, a rename across 12 files cost 68% more. Large refactors and models other than Opus 5.5 are not measured yet.

The result per task, the method, the limits and the one command to rerun it are in **[the benchmark folder](evals-cost/)**.

## Example

One task: *"Add a dark mode toggle to the settings page."*

**Claude Code alone, Opus 5.5 high**

```text
Opus reads the repo, finds the page, builds the toggle,
runs the tests, fixes one, runs them again.
One model, one long context, every step at Opus price.
```

**bossy**

```text
Intern (Haiku)   finds the settings page
Junior (Sonnet)  builds the toggle, test fails first, then passes
Senior (Opus)    fresh eyes, runs every proof, PASS
```

Same task, same checks, 29% cheaper in the demo above. Over all 18 benchmark tasks, Opus handled 97% fewer tokens.

## Commands and agents

Three skills. Four agents. No hooks. Nobody sits around without a job.

| Part | Name | Job |
|---|---|---|
| Skill | [spec](skills/spec/SKILL.md) | Turns a request into a plan: decisions, then tasks that each carry a proof: `/bossy:spec <request>`. |
| Skill | [build](skills/build/SKILL.md) | Builds a plan task by task, each proof seen failing, then passing: `/bossy:build <plan>`. |
| Skill | [orchestrate](skills/orchestrate/SKILL.md) | Puts bossy in charge of the open session: `/bossy:orchestrate <request>`, to plan and run in one go. |
| Agent | [orchestrator](agents/orchestrator.md) | The boss. Splits the request, hands out jobs, keeps the log. |
| Agent | [researcher](agents/researcher.md) | Finds files and facts, and answers from the web or docs. |
| Agent | [builder](agents/builder.md) | Builds tasks, and writes skills, agents, docs, scripts and hooks. |
| Agent | [checker](agents/checker.md) | Fresh eyes. Runs every proof on a big change. |

To put bossy in charge of every session, start one with `claude --agent bossy:orchestrator`, or set `"agent": "bossy:orchestrator"` in your settings so plain `claude` starts it.

## What it will not do

- **Touch your setup.** No change to your repo, model settings or hooks, and no task it was not asked to route. Workers use your Claude Code account and nothing goes anywhere else.
- **Send your whole session to a worker.** Each worker gets a short brief and an empty context.
- **Route a task it cannot check.** No automated proof, no cheap tier: the task goes up, or it comes back to you.
- **Talk like a cow boss in your code.** The persona stays in the chat, never in code, commits, error messages or tool output.
- **Claim savings it has not measured.** Only the tasks in the [benchmark](evals-cost/) are measured. bossy spends more tokens and time in total than Claude Code alone, because each worker is a new session; the saving is the price per token.

## FAQ

**Why not just run Opus on everything?**
Because most tasks do not need it. In the benchmark, bossy was 31% cheaper and passed every check in 100% of runs, against 89% for Claude Code alone. *"You don't send the Senior to find a file."*

**Does it make tiny edits pricey?**
No. A small task with a known fix and an automated proof gets no worker and no checker. *"Not on my watch."*

**What about huge refactors?**
Not measured yet. Two larger tasks are: 53% cheaper on a question over about 120 modules, 68% dearer on a rename across 12 files. *"Ask me when I have the numbers."*

**Does it work with Codex or Cursor?**
No. Claude Code only. *"One team at a time."*

**Why "bossy"?**
It reads your request, splits it, and tells three models what to do, with no small talk. *Have you met it?*

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md) first. It says what a change to an agent or to this README has to meet, and the one command that gates every commit is `npm run check`.

A bug report that names the task, the model that ran it and what the boss should have done instead is the most useful kind.

---

<div align="center">

**The meeting is over. Install it, leave a star, get back to work.**

<sub>[MIT](LICENSE) · [CONTRIBUTING.md](CONTRIBUTING.md) · [CHANGELOG.md](CHANGELOG.md) · [Security](SECURITY.md)</sub>

</div>
