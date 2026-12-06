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

<table>
<tr>
<td align="center" width="33%"><h3>{{cost_saved}} cheaper</h3><sub>vs bare Claude Code, Opus 5.5 high, {{cases}} cases, {{runs}} runs each</sub></td>
<td align="center" width="33%"><h3>{{senior_tokens_saved}} fewer Senior tokens</h3><sub>vs bare Claude Code, Opus 5.5 high, {{cases}} cases, {{runs}} runs each</sub></td>
<td align="center" width="33%"><h3>{{pass_bossy}} vs {{pass_bare}}</h3>runs passing every check<br><sub>vs bare Claude Code, Opus 5.5 high, {{cases}} cases, {{runs}} runs each</sub></td>
</tr>
</table>

<img src="site/demo.svg" alt="Terminal demo: bossy does a small rename itself, {{demo_saved}} cheaper than bare Claude Code, then hands a dark mode toggle to the Intern (Haiku), the Junior (Sonnet) and the Senior (Opus), who passes it" width="640">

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

Every number below comes from our own runs, and every run stays in the table.

| Who | Setup | Result |
|---|---|---|
| bossy, our own run | Opus 5.5 high as the bare arm, {{cases}} cases, {{runs}} runs each, list prices, {{date}} | {{cost_saved}} cheaper; all tokens {{tokens_change}}, time {{time_change}} |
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

What the numbers do not show: they cover tasks up to a few files and no large refactors, they are our own runs on list prices (not your bill), and a case set this size can hide a loss on a task type we did not try. A cheaper run is not a better run, which is why the pass count sits next to it. Against bare Sonnet the saving is small: on 4 cases bossy cost about 5% to 40% more than bare Sonnet at the same passes (2 runs each), so most of the saving is Sonnet doing the work instead of Opus.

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

Same task, same checks, {{demo_saved}} cheaper in the demo above, with {{senior_tokens_saved}} fewer tokens on the Senior tier.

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
- **Claim savings it has not measured.** Only the cases in the table above are measured. bossy spends more tokens and time in total than bare Claude Code, because each worker is a new session; the saving is the price per token.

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
