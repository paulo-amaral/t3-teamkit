<div align="center">

# t3-teamkit

**A complete AI dev team in [T3 Code](https://github.com/pingdotgg/t3code), from one command.**

Product, design, engineering, QA and security agents that work together on the subscriptions you already pay for: Claude, ChatGPT and Gemini.

[![CI](https://github.com/paulo-amaral/t3-teamkit/actions/workflows/ci.yml/badge.svg)](https://github.com/paulo-amaral/t3-teamkit/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Node 20.12+](https://img.shields.io/badge/node-20.12%2B-brightgreen.svg)](package.json)

[Quick start](#quick-start) · [Teams](#pick-a-team) · [Move from OpenBot](#move-from-openbot-to-t3-code) · [Best practices](docs/best-practices.md) · [Worktrees](docs/worktrees.md) · [Português](README.pt-BR.md)

<img src="assets/team-in-t3-code.png" alt="Five groups in the T3 Code sidebar, with Engineering and Quality expanded and QA checking guest checkout" width="900">

<em>Simulated workspace with the 14 agents from the <code>full</code> template. The lead shares the original request with QA for review.</em>

</div>

## Quick start

You need [T3 Code](https://github.com/pingdotgg/t3code) open, Node 20.12 or newer, and at least one of Claude, ChatGPT or Gemini signed in.

```sh
npx github:paulo-amaral/t3-teamkit
```

Answer a few questions and the team is in your sidebar. Then write to **👑 Lead · start here**.

<img src="assets/wizard.gif" alt="The t3-teamkit wizard: pick a team, pick subscriptions, link a code folder, create the agents" width="760">

Want to look first? Add `--dry-run` to any command. It shows the plan and changes nothing.

## Why use it

- **Nobody grades their own work.** With two or more subscriptions, the model that reviews never comes from the provider that wrote the code. Leads are instructed to pass on your exact request. Reviewers check it first and ask for it if missing.
- **Permissions come first.** Before it creates agents, the wizard checks if they would get full access to your computer, and offers Auto. With `--yes`, it only warns and keeps the current setting.
- **A plan runs out, work goes on.** `switch --to codex` moves only the paused agents, conversations included. Run it again later to bring them home.
- **It moves your OpenBot agents.** Names, groups, instructions, models, folders, skills and routines. OpenBot is only read.
- **Your team is a file.** `team.json` can be reviewed, versioned and shared like code.
- **Safe to run twice.** It creates what is missing and never overwrites the instructions you edited.
- **No fork, no server, no account.** It uses T3 Code's own `t3` command.

## How the team works

```mermaid
flowchart LR
  You(["You<br/>one request"]) --> Lead["👑 Lead<br/>scope, order, evidence"]
  Lead --> Plan["🎯 Product · 🎨 Design · 📐 Architect"]
  Plan --> Build["💻 Frontend · 🔌 Backend<br/>📊 Data · 🐛 Bug Fixer"]
  Build --> Check["🦉 QA · 🔐 Security<br/><b>another provider</b>"]
  Check -- "fails" --> Build
  Check -- "passes" --> Lead
  Lead --> Done(["One answer, with proof"])
  Build -.- W["Own git worktree per agent"]
  Lead -.- M["Shared MCP tools"]
```

Every group is a T3 Code project. Every agent is a thread with its own instructions file, model and folders. The lead finds the others by name and delegates with T3 Code's built-in tools.

| Work | First choice | Without it |
|---|---|---|
| Lead, product, architecture | Claude Opus | GPT Astra, then Gemini |
| Code | GPT Astra | Claude Sonnet, then Gemini |
| Review | A provider that did not write the code | Same provider, with a warning |
| Design, research | Gemini | Claude Sonnet, then GPT |
| Terminal | GPT Terra | Claude Sonnet, then Gemini |

Models live in one file, [`src/models.js`](src/models.js). Any provider in T3 Code works in a team file, OpenCode and local models included: [see how](docs/team-file.md#models).

## Pick a team

| Template | Agents | Best for |
|---|---|---|
| `full` | 14 | A product from idea to release |
| `lean` | 4 | One subscription, or your first team |
| `discovery` | 5 | Testing an idea before you build it |
| `maintenance` | 5 | Bugs, security and releases for code you already have |
| `proposals` | 5 | Consulting: tenders, terms of reference, invoices |

```sh
npx github:paulo-amaral/t3-teamkit create --template lean --providers claude,codex --folder ~/code/my-app
```

Prefer names to roles? `--names animals` gives you Otter, Falcon and Owl. `--names space` gives you Atlas, Nova and Orion.

## Move from OpenBot to T3 Code

```sh
npx github:paulo-amaral/t3-teamkit openbot
```

<img src="assets/openbot-import.png" alt="Importing eight OpenBot agents with their groups and models into T3 Code" width="640">

| Moves | Does not move |
|---|---|
| Names, roles and sidebar folders | Chat history |
| Instructions, from the app and from `AGENTS.md` | Connected accounts and passwords |
| Model, provider and effort | Avatars |
| Extra folders and custom skills | Built-in `openbot-*` skills |
| Memories, only if you say yes | Routines start as a list to recreate |

OpenBot imports keep their instructions. To assign review duties, import with `--files-only`, set `"kind": "review"` on reviewers and `"lead": true` on the lead in `team.json`, then run `t3-teamkit apply ./my-agents/team.json --root ./new-team` using your export path and an empty destination. Existing agent files are preserved.

Text that looks like a key or token is replaced before it is written. Full guide: [OpenBot to T3 Code](docs/openbot-to-t3-code.md).

## Check your setup

```sh
npx github:paulo-amaral/t3-teamkit doctor --fix
```

<img src="assets/doctor.png" alt="t3-teamkit doctor checking permissions, sleep, providers and settings" width="760">

It finds the settings that hurt long-lived agents. Two examples: T3 Code gives new threads **full access** to your computer by default, and it moves quiet threads out of the sidebar after a few days. You pick what to change, and it keeps a backup.

## All commands

| Command | What it does |
|---|---|
| `t3-teamkit` | Opens the wizard |
| `create` | Builds a team from a template |
| `apply <team.json>` | Creates or updates a team from a file |
| `openbot` | Moves your OpenBot agents |
| `switch <folder> --to codex` | Uses only the plans you have left |
| `export <folder>` | Writes one shareable file, with your edits |
| `doctor [--fix]` | Checks your T3 Code setup |

Run `npx github:paulo-amaral/t3-teamkit --help` for every option.

## Learn the setup

- [T3 Code best practices for agent teams](docs/best-practices.md)
- [Git worktrees with several agents and many repositories](docs/worktrees.md)
- [Move from OpenBot to T3 Code](docs/openbot-to-t3-code.md)
- [The team file](docs/team-file.md)

## Questions

**Does it cost anything?** The kit is free. Agents use your own Claude, ChatGPT and Google plans, inside their limits.

**How many agents can work at the same time?** All 14 can exist. Let two or three work at once on a laptop. The doctor gives a number for your memory.

**Does it send my data anywhere?** No. It has no telemetry and makes no network calls. T3 Code and your model providers have their own policies.

**Does it work on Windows and Linux?** CI runs on Linux and macOS. Windows is untested: reports are welcome.

**How do I remove a team?** Remove its projects in T3 Code under Settings > Projects, then delete the team folder.

## Contribute

New templates are the easiest first contribution: one JSON file. See [CONTRIBUTING.md](CONTRIBUTING.md).

If this saved you an afternoon, a ⭐ helps other people find it.

## Credits

The one-prompt, many-providers setup was sharpened by the article [How I run my life with T3 Code](https://medium.com/@unicodeveloper/how-i-run-my-life-with-t3-code-1cdfa745614f) by @unicodeveloper. Icons by [Lucide](https://lucide.dev). Prompts by [Clack](https://github.com/bombshell-dev/clack).

This is an independent project. It is not affiliated with T3 Code, OpenBot, Anthropic, OpenAI or Google. Screenshots show a sample team with sample answers.

[MIT](LICENSE) © Paulo Amaral
