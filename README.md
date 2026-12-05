<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo-dark.svg">
    <img src="assets/logo-light.svg" alt="exo" width="280">
  </picture>
</p>

# exo

<p align="center">
  <strong>exo makes Claude Code prove its work runs before it says done.</strong>
</p>

<p align="center">
  <a href="https://github.com/blauwtje/exo/actions/workflows/quality.yml"><img src="https://github.com/blauwtje/exo/actions/workflows/quality.yml/badge.svg" alt="quality"></a>
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/demo-dark.svg">
    <img src="assets/demo-light.svg" alt="An exo session: exo:diagnose shows the discount test fail, fixes one line, shows both tests pass and commits the fix" width="860">
  </picture>
  <br>
  <em>A real run: <code>/exo:diagnose</code> shows the discount test fail, fixes one line, shows both tests pass and commits. Quoted from the log, shortened.</em>
</p>

Claude says it is done, but the test never ran. exo is built on one rule:

> **Nothing counts as done until you have seen it run.**

Each skill applies it at one point of the work, from a plan with a failing command per task to a push that waits for your yes.

## Install

It needs git and `bash` on `PATH`, and `node` 22 or newer. In Claude Code, run these, then restart:

```text
/plugin marketplace add blauwtje/exo
/plugin install exo@blauwtje
```

Then run [/exo:setup](skills/setup/SKILL.md) once, and again after an update. Type `/exo:` in a new session to see the skills.

<details>
<summary>Update or uninstall</summary>

Update: `claude plugin update exo@blauwtje`, restart, then run `/exo:setup` again. Uninstall: `/plugin uninstall exo@blauwtje`, then delete `~/.claude/rules/exo-core.md` (or the one under `$CLAUDE_CONFIG_DIR`).

</details>

## Skills

Say what you want and Claude starts the skill that fits. Type learn, search, ideas and interview yourself, as `/exo:learn`.

| You say | Skill | What it does |
|---|---|---|
| "plan how we add CSV export" | [spec](skills/spec/SKILL.md) | Turns a request into a brief: the user's decisions, then tasks that each carry a proof command. Use when the user says 'plan this' or 'write a spec'. Not for bugs. |
| "run the plan" | [build](skills/build/SKILL.md) | Builds a planned change task by task, each proof seen failing then passing, and reviews it once. Use when the user says 'build this', 'implement X' or 'run the plan'. Not for unknown bugs. |
| "the export writes duplicate rows, why" | [diagnose](skills/diagnose/SKILL.md) | Finds a bug's proven root cause, then fixes it with a test seen red first. Use when something fails, crashes or slows down ('why does X fail', 'this broke', 'fix this'). Not for missing features. |
| "save this session", then "continue" | [save](skills/save/SKILL.md) | Writes a handoff for unfinished work and resumes it in a fresh session. Use when the user asks to save, pause or hand off, or says 'continue where I left off'. Not for finished work. |
| "never leave `console.log` in `src/`" | [learn](skills/learn/SKILL.md) | Turns a correction into a design fix, a failing check or a note. Use when the user says remember this, or asks to mine past sessions or prune CLAUDE.md. Not for fixing a bug. |
| "search what people say about X" | [search](skills/search/SKILL.md) | Writes a cited research report from pages read in the run. Use when the user says 'search for', 'research X' or 'find sources on' a question. Not for this repo's code or a video url. |
| a video link and a question | [watch](skills/watch/SKILL.md) | Answers from a video's speech transcript, citing the moment of each fact. Use when the user gives a video url or YouTube id to summarise, question or mine. Not for web pages. |
| "give me ideas for X" | [ideas](skills/ideas/SKILL.md) | Generates ideas on any question and judges them apart against what already exists. Use when the user says 'give me ideas' or asks for options on a problem. Not for design options on code. |
| "interview me about X" | [interview](skills/interview/SKILL.md) | Asks the user every open choice, a few tabs at a time, and writes each answer to a notes file. Use when the user says 'interview me about X'. Not for writing a plan. |

The [builder](agents/builder.md) and [researcher](agents/researcher.md) agents take work from the skills. The [orchestrator](agents/orchestrator.md) does small tasks itself, routes the rest to them and has the [checker](agents/checker.md) judge it. The [adhd](output-styles/adhd.md) output style keeps replies short.

Start it with `claude --agent exo:orchestrator`, or set `"agent": "exo:orchestrator"` in your settings so plain `claude` starts it. It runs on Opus at your session's effort.

## More

A session holds the core rules after [/exo:setup](skills/setup/SKILL.md), and each exo skill and the builder, checker and researcher load [BASE.md](BASE.md) and [CODE.md](CODE.md), the agents through the skill [rules](skills/rules/SKILL.md). Work on exo: [CONTRIBUTING.md](CONTRIBUTING.md). Releases: [CHANGELOG.md](CHANGELOG.md). License: [MIT](LICENSE).
