<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/logo-dark.svg">
  <img src="assets/logo.svg" alt="bossy logo: a cow boss in a suit and tie next to the word bossy" width="420">
</picture>

# bossy

### *"Sit down, Senior. That's an Intern job."*

[![quality](https://github.com/blauwtje/bossy/actions/workflows/quality.yml/badge.svg)](https://github.com/blauwtje/bossy/actions/workflows/quality.yml)
[![license](https://img.shields.io/badge/license-MIT-111111?style=flat-square)](LICENSE)

<table>
<tr>
<td align="center" width="33%"><h3>37% cheaper</h3>than bare Claude Code<br><sub>4 small eval cases, 3 runs each</sub></td>
<td align="center" width="33%"><h3>43% cheaper</h3>on a small rename<br><sub>bossy does it itself, no worker</sub></td>
<td align="center" width="33%"><h3>92% vs 75%</h3>of runs pass every check<br><sub>bossy 11 of 12, bare 9 of 12</sub></td>
</tr>
</table>

<img src="assets/demo.svg" alt="Terminal demo: bossy does a small rename itself, 43% cheaper than bare Claude Code, then hands a dark mode toggle to the Intern (Haiku), the Engineer (Sonnet) and the Senior (Opus), who passes it" width="640">

<sub>Our own eval runs, list prices, 2026-12-06. Small tasks only: larger tasks are not measured. <a href="#per-case">See every case</a></sub>

**[Install](#install) · [Who gets the job](#who-gets-the-job) · [House rules](#house-rules) · [Per case](#per-case) · [Reproduce](#reproduce) · [Skills and agents](#skills-and-agents) · [FAQ](#faq)**

</div>

---

You know this boss. Short questions. Zero small talk. Never lets the Senior go hunt for a file. Splits your request into small jobs, points at the cheapest worker for each one, and wants fresh eyes on big changes.

bossy puts that boss in charge of Claude Code.

<table>
<tr>
<th width="50%">Bare Claude Code</th>
<th width="50%">bossy</th>
</tr>
<tr>
<td valign="top">

**Small rename**

One model, at your session's model and effort, does the whole task.

</td>
<td valign="top">

**Small rename · 43% cheaper**

> *"Known fix, no risk, automated proof? Move aside. I'll do it myself."*

No worker. No checker. Done.

</td>
</tr>
<tr>
<td valign="top">

**Bigger change**

One session carries the whole context and does every job itself.

</td>
<td valign="top">

**Bigger change**

> *"Intern, find the file. Engineer, build it. Senior, fresh eyes on every proof."*

Each worker gets a short brief and an empty context.

</td>
</tr>
</table>

## Install

Two commands. No excuses.

```text
/plugin marketplace add blauwtje/bossy
/plugin install bossy@blauwtje
```

Restart Claude Code. Then put the request on the desk:

```text
/bossy:orchestrate <request>
```

Claude Code only. Needs git, `bash` on `PATH` and `node` 22 or newer.

<details>
<summary>Update or uninstall</summary>

Update: `claude plugin update bossy@blauwtje`, restart. Uninstall: `/plugin uninstall bossy@blauwtje`.

</details>

## Who gets the job

Nobody gets a job they are overqualified for. The Intern runs on Haiku, the Engineer on Sonnet, the Senior on Opus. The starting lineup:

| The job | bossy says | Goes to |
|---|---|---|
| Small task, known fix, no risk, automated proof | *"I'll do it myself."* | bossy |
| Find a file or a fact | *"Intern, go find it."* | [researcher](agents/researcher.md) on Haiku |
| Answer from the web or docs | *"Engineer, look it up."* | [researcher](agents/researcher.md) on Sonnet |
| Build a task, or write a skill, agent or doc | *"Engineer, build it. Prove it."* | [builder](agents/builder.md) on Sonnet |
| Build a hard script or hook | *"Fine. Call the Senior."* | [builder](agents/builder.md) on Opus |
| Check the finished work on a big change | *"Fresh eyes. Senior, check every proof."* | [checker](agents/checker.md) on Opus |

bossy keeps a log of who passed and adjusts later picks. Full table with effort levels: [agents/orchestrator.md](agents/orchestrator.md).

## House rules

- **Easy work stays on my desk.** Small task, known fix, no risk, automated proof: no worker, no checker.
- **Cheapest worker first.** Every other task starts on the cheapest model and effort that fits.
- **Fix the brief before you blame the worker.** Gap in the brief? Fix it, same model. Complete brief and still failed? A stronger model.
- **Three strikes and out.** Two model fails, three fails of any kind, or no stronger model left, and bossy reports `BLOCKED` instead of retrying forever.
- **Small diff, no checker.** At most 3 files and 40 lines, with no security or stored-format change.
- **No gossip.** Each worker gets a short brief, never your whole session.
- **The boss remembers.** Who passed goes in the log.

<details>
<summary>How a run goes</summary>

```text
request
  |
  v
split into small tasks
  |
  +-> small, known fix, no risk, automated proof: bossy does it itself
  |
  +-> everything else: fresh worker on the cheapest model and effort that fits
        |
        +-> gap in the brief: fix the brief, same model
        +-> complete brief, still failed: stronger model
        +-> 2 model fails or 3 fails in total: BLOCKED
  |
  v
runtime behaviour changed, and over 3 files or 40 lines or a security or stored-format change?
  |
  +-> yes: fresh checker runs every proof
  +-> no, small diff: bossy runs the proofs itself
  +-> no runtime change: review skipped
  |
  v
report: DONE or BLOCKED, with the model each task ran on
```

</details>

## Per case

Numbers on the table. Every run stays in.

| Case | Cheaper than bare | Runs passing every check, bare / bossy |
|---|---:|---|
| build-dependent-tests | 40% | 3/3 / 3/3 |
| small-importer-skip | 38% | 3/3 / 3/3 |
| small-quote-style | 26% | 0/3 / 2/3 |
| small-rename | 43% | 3/3 / 3/3 |
| **All 4** | **37%** | **9/12 / 11/12** |

Mean cost per run, 3 runs per arm, list prices, 2026-12-06. Larger tasks are not measured.

## Reproduce

Rerun these cases on your own account with [evals-cost/README.md](evals-cost/README.md).

## Skills and agents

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

Want bossy in charge of every session? Start one with `claude --agent bossy:orchestrator`, or set `"agent": "bossy:orchestrator"` in your settings so plain `claude` starts it.

## FAQ

**Why not just run Opus on everything?**
*"You don't send the Senior to find a file."* On 4 small eval cases, bossy was 37% cheaper than bare Claude Code and passed every check more often.

**Does it make tiny edits pricey?**
*"Not on my watch."* A small task with a known fix and an automated proof gets no worker and no checker.

**What about huge refactors?**
*"Ask me when I have the numbers."* Only small tasks are measured so far.

**Does it work with Codex or Cursor?**
*"No. Claude Code only. One team at a time."*

**Why "bossy"?**
Have you met it?

---

<div align="center">

**The meeting is over. Install it, leave a star, get back to work.**

<sub>[CONTRIBUTING.md](CONTRIBUTING.md) · [CHANGELOG.md](CHANGELOG.md) · [MIT](LICENSE)</sub>

</div>
