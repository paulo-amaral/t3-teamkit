# T3 Code best practices for agent teams

What we learned running named, long-lived agents in T3 Code. Items marked **auto** are done for you by `t3-teamkit`.

## Structure

1. **One project per group, one thread per agent.** T3 Code has no "agent" object. A project holds the group's folder, icon and instructions. A pinned or named thread is the agent. **auto**
2. **Turn on the grouped sidebar.** Settings > Labs > Boring sidebar (group by project). Each device has its own switch.
3. **Keep instructions in files, not in the chat.** `AGENTS.md` says who is in the group. `agents/<name>.md` holds one role. Fixing a file fixes every future session. **auto**
4. **Keep each role short.** Mission, what it owns, what it returns, limits. If a file passes two pages, move the reference material to a skill or to `docs/`.
5. **Use unique titles.** The lead finds agents by thread title. **auto**

## Models and plans

6. **Let a different provider review.** Models from one family tend to miss the same things. Give the reviewer your original request too, so it can catch work that solved the wrong problem. **auto**
7. **Save the strongest model for decisions and review.** Writing, terminal work and quick edits run well on a mid-size model. **auto**
8. **Have a second provider before you need it.** When a plan hits its limit, run `t3-teamkit switch <folder> --to codex`. Threads keep their conversation.
9. **Start a new task with a clean context.** Long threads cost more on every turn. Use `/clear`, then say "Read agents/backend.md again".

## Parallel work

10. **One worktree per agent that writes code.** Two agents in one checkout overwrite each other. Builders are told to work in their own worktree. See [Worktrees](worktrees.md). **auto**
11. **Two or three agents at a time on a laptop.** More makes all of them slower. `doctor` suggests a number.
12. **Do not let agents poll a pull request.** `watch_pull_request` waits without using tokens and wakes the agent on a failed check, a conflict or a review. **auto**

## Safety

13. **Use Auto, not Full access.** T3 Code starts new threads with Full access unless you change it. `t3-teamkit` checks this before it creates agents and offers Auto. With `--yes` it only warns, so run `doctor --fix` first. Agents you already have keep their mode.
14. **Never paste a secret in a chat.** Agents call `request_secret` and T3 Code shows you a private card. **auto**
15. **Linked folders are not a wall.** They tell the agent where to work. The permission mode decides what it can do. Keep client data out of projects that do not need it.
16. **Check your contracts.** What an agent reads goes to that agent's model provider. Keep confidential work on providers you are allowed to use.
17. **Approve new devices.** `doctor --fix` turns on a code for each new phone or browser.

## Tools

18. **Add each MCP server once.** Settings > Tools lists the servers that your agents already have and shares them with every provider.
19. **Give write tools only to the agents that need them.** Mail, calendar and deployment tools belong to a project, not to the whole computer.
20. **Give research agents live search.** A model that answers from memory is confidently out of date.

## Remote work

21. **Use T3 Connect to reach your computer from the phone.** Sign in to the same account on both.
22. **A sleeping computer cannot answer.** On a Mac that stays plugged in: `sudo pmset -c sleep 0`. A closed lid still sleeps without an external display.
23. **Turn on phone notifications.** Then you only look when an agent needs a decision.
24. **Need it all day, every day?** Run T3 Code on a machine that never sleeps, with `t3 service install`.

## Routines worth having

Ask an agent in its own thread, for example "Schedule this every weekday at 9:00".

| Agent | Prompt |
|---|---|
| 👑 Lead | List open pull requests and stuck tasks. Tell me the one decision that unblocks the most work. |
| 🐛 Bug Fixer | Read issues opened since yesterday. Reproduce the worst one and report the cause. Do not fix it yet. |
| 🔐 Security | Every Monday, check dependencies for known vulnerabilities. Report only what affects us. |
| 📚 Docs | On Friday, draft release notes from merged pull requests. |

## Privacy

T3 Code sends limited usage events by default. Choose the level in Settings > General > Privacy & telemetry, or set `T3CODE_TELEMETRY_ENABLED=false` on the host.

## Sources

- [T3 Code user docs](https://github.com/pingdotgg/t3code/tree/main/docs/user)
- [How I run my life with T3 Code](https://medium.com/@unicodeveloper/how-i-run-my-life-with-t3-code-1cdfa745614f), @unicodeveloper

Checked against T3 Code 0.1.18.
