<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/logo-dark.svg">
  <img src="assets/logo.svg" alt="bossy logo: a cow boss in a suit and tie next to the word bossy" width="420">
</picture>

# Bossy make Claude Code boss the cheap workers

**The cow boss sends every task to the cheapest tier that can do it.**

### *"Sit down, Senior. That's an Intern job."*

[![quality](https://github.com/blauwtje/bossy/actions/workflows/quality.yml/badge.svg)](https://github.com/blauwtje/bossy/actions/workflows/quality.yml)
[![license](https://img.shields.io/badge/license-MIT-111111?style=flat-square)](LICENSE)
[![Claude Code plugin](https://img.shields.io/badge/Claude%20Code-plugin-C2410C?style=flat-square)](#install)

<table>
<tr>
<td align="center" width="25%"><h3>{{cost_saved}} cheaper</h3><sub>vs bare Claude Code, Opus 5.5 high, {{cases}} cases, {{runs}} runs each</sub></td>
<td align="center" width="25%"><h3>{{tokens_saved}} fewer tokens</h3><sub>vs bare Claude Code, Opus 5.5 high, {{cases}} cases, {{runs}} runs each</sub></td>
<td align="center" width="25%"><h3>{{time_saved}} faster</h3><sub>vs bare Claude Code, Opus 5.5 high, {{cases}} cases, {{runs}} runs each</sub></td>
<td align="center" width="25%"><h3>{{pass_bossy}} vs {{pass_bare}}</h3>runs passing every check<br><sub>vs bare Claude Code, Opus 5.5 high, {{cases}} cases, {{runs}} runs each</sub></td>
</tr>
</table>

<img src="assets/demo.svg" alt="Terminal demo: bossy does a small rename itself, {{demo_saved}} cheaper than bare Claude Code, then hands a dark mode toggle to the Intern (Haiku), the Junior (Sonnet) and the Senior (Opus), who passes it" width="640">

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

Three things it does not do: it does not change your model settings, it does not touch tasks it was not asked to route, and it does not send your whole session to a worker.

## Tiers

Nobody gets a job they are overqualified for. Three tiers, three models.

| Tier | Model | Takes | The boss says |
|---|---|---|---|
| Intern | Haiku | Finding a file or a fact, reading and summarising many files | *"Intern, go find it."* |
| Junior | Sonnet | Building a task, writing a skill, agent or doc, answering from the web or docs | *"Junior, build it. Prove it."* |
| Senior | Opus | Hard scripts and hooks, unknown failures, architecture, security, and the check of a big change | *"Fine. Call the Senior."* |

Small task, known fix, no risk, automated proof? No tier at all.

> *"Easy work stays on my desk. I'll do it myself."*

### The full routing table

Each task kind starts on one model and effort. This is the table the boss reads.

| Task | Model | Effort |
|---|---|---|
| Find a file or a fact | Haiku | medium |
| Read and summarise many files | Haiku | medium |
| Answer from the web or docs | Sonnet | medium |
| Build a task, or write a skill, agent or doc | Sonnet | high |
| Build a hard script or hook | Opus | high |
| Check the finished work | Opus | medium |
| Diagnose an unknown failure or decide an architecture | Opus | high |
| Find security vulnerabilities | Opus | high |

The source of truth is [agents/orchestrator.md](agents/orchestrator.md). If the two ever differ, the agent file wins.

## How the boss decides

1. **Split.** *"Small jobs. One proof each."* The request becomes tasks, and each task carries a proof that can run.
2. **Route.** *"Cheapest worker that fits."* Each task starts on the cheapest model and effort for its kind, and the log of earlier passes can move that pick.
3. **Move up.** *"Failed? Find out why."* A gap in the brief gets a fixed brief on the same model. A complete brief that still failed gets a stronger model.

### When a worker fails

The boss names the cause before it picks the next step.

| Cause | What the boss does |
|---|---|
| Gap in the brief, or a task that was too big | Fix the brief or split the task, retry on the same model |
| Gap in the setup (missing tool, wrong folder) | Fix the setup, retry on the same model |
| Complete brief, still failed | Pick a stronger model and effort |
| Second model fail, third fail of any kind, or no stronger model left | Stop and report `BLOCKED` with what the tries assumed |

The ladder runs Haiku low, Haiku medium, Sonnet medium, Sonnet high, Opus medium, Opus high, Opus xhigh. Opus xhigh is reached only from Opus high.

### The log

After every verdict the boss writes one line to a log on your machine: the task kind, the model, the effort, the outcome and the tokens. The next pick for the same kind of task reads it. The log is an append-only file under `~/.claude/agent-memory/orchestrator/`. Delete it and the boss starts from the table again.

The five house rules that matter most:

- **Small task, no worker.** Known fix, no risk, automated proof: bossy does it itself, with no checker.
- **Fix the brief before you blame the worker.** A stronger model is the last step, not the first.
- **Three strikes and out.** Two model fails, three fails of any kind, or no stronger model left: bossy reports `BLOCKED` instead of retrying forever.
- **Small diff, no checker.** At most 3 files and 40 lines, with no security or stored-format change.
- **No gossip.** Each worker gets a short brief and an empty context, never your whole session.

## Numbers

Every number below comes from our own runs, and every run stays in the table.

| Who | Setup | Result |
|---|---|---|
| bossy, our own run | Opus 5.5 high as the bare arm, {{cases}} cases, {{runs}} runs each, list prices, {{date}} | {{cost_saved}} cheaper, {{tokens_saved}} fewer tokens, {{time_saved}} faster |
| bossy, our own run | Same runs, runs passing every check | bossy {{pass_bossy}}, bare {{pass_bare}} |
| bossy, our own run | Tokens on the Senior tier only | {{senior_tokens_saved}} fewer Senior tokens |
| Larger refactors | Not run | Not measured yet |
| Other models than Opus 5.5 | Not run | Not measured yet |

Per case:

<!-- results:start -->
{{results_table}}
<!-- results:end -->

Rerun it on your own account with one command:

```text
npm run bench
```

The method is in [evals-cost/README.md](evals-cost/README.md), and the latest table is in [evals-cost/RESULTS.md](evals-cost/RESULTS.md).

What the numbers do not show: they cover tasks up to a few files and no large refactors, they are our own runs on list prices (not your bill), and a case set this size can hide a loss on a task type we did not try. A cheaper run is not a better run, which is why the pass count sits next to it.

## Example

One task: *"Add a dark mode toggle to the settings page."*

**Bare Claude Code, Opus 5.5 high**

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

Same task, same checks, {{demo_saved}} cheaper in the demo above, with {{tokens_saved}} fewer tokens over the whole eval set and {{senior_tokens_saved}} fewer on the Senior tier.

## Commands and agents

Three skills. Four agents. No hooks. Nobody sits around without a job.

| Part | Name | Job |
|---|---|---|
| Skill | [spec](skills/spec/SKILL.md) | Turns a request into a plan: decisions, then tasks that each carry a proof. |
| Skill | [build](skills/build/SKILL.md) | Builds a plan task by task, each proof seen failing, then passing. |
| Skill | [orchestrate](skills/orchestrate/SKILL.md) | Puts bossy in charge of the open session: `/bossy:orchestrate <request>`. |
| Agent | [orchestrator](agents/orchestrator.md) | The boss. Splits the request, hands out jobs, keeps the log. |
| Agent | [researcher](agents/researcher.md) | Finds files and facts, and answers from the web or docs. |
| Agent | [builder](agents/builder.md) | Builds tasks, and writes skills, agents, docs, scripts and hooks. |
| Agent | [checker](agents/checker.md) | Fresh eyes. Runs every proof on a big change. |

To put bossy in charge of every session, start one with `claude --agent bossy:orchestrator`, or set `"agent": "bossy:orchestrator"` in your settings so plain `claude` starts it.

## What it changes on your machine

- **Files.** The plugin lives in Claude Code's plugin folder. Nothing is added to your repo.
- **One log.** An append-only outcome log under `~/.claude/agent-memory/orchestrator/`. Delete it any time.
- **No hooks.** The plugin registers none, so it never runs a command you did not see.
- **No settings.** Your model and effort settings stay as they are. Only the `/bossy:orchestrate` run and `claude --agent bossy:orchestrator` use the routing.
- **No network of its own.** Workers use your Claude Code account. bossy sends nothing anywhere else.

## Use it with a plan

For a bigger change, split the thinking from the building:

```text
/bossy:spec <request>
/bossy:build <plan>
```

`spec` writes a plan with decisions and tasks, each task with a proof. `build` runs the plan task by task and shows each proof failing, then passing. Use `/bossy:orchestrate <request>` when you want the boss to plan and run it in one go.

## What it will not do

- **Route a task it cannot check.** No automated proof, no cheap tier: the task goes up, or it comes back to you.
- **Talk like a cow boss in your code.** The persona stays in the chat. It never goes into code, commits, error messages or tool output.
- **Claim savings on small tasks it has not measured.** Only the cases in the table above are measured. Everything else is a guess until a run says otherwise.
- **Run on other tools.** Claude Code only.

## FAQ

**Why not just run Opus on everything?**
Because most tasks do not need it. On the eval set above, bossy was {{cost_saved}} cheaper and passed every check {{pass_bossy}} times, against {{pass_bare}} for bare Claude Code. *"You don't send the Senior to find a file."*

**Does it make tiny edits pricey?**
No. A small task with a known fix and an automated proof gets no worker and no checker. *"Not on my watch."*

**What about huge refactors?**
Not measured yet. The boss will route them, but we have no numbers to show you. *"Ask me when I have the numbers."*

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
