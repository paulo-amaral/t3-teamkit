# Move from OpenBot to T3 Code

You keep both apps during the move. `t3-teamkit` opens OpenBot's local database in read-only mode and writes to a new folder.

## Steps

1. Open T3 Code and sign in to your providers.
2. See the plan first:
   ```sh
   npx github:paulo-amaral/t3-teamkit openbot --dry-run
   ```
3. Do it:
   ```sh
   npx github:paulo-amaral/t3-teamkit openbot
   ```
4. Read the notes under **Check these**. They name every agent that needs your attention.
5. In T3 Code, turn on Settings > Labs > Boring sidebar.
6. Ask one agent for a small task before you trust the rest.

## How things map

| OpenBot | T3 Code |
|---|---|
| Sidebar folder | Project |
| Agent | Thread inside that project |
| Agent instructions, `AGENTS.md`, `IDENTITY.md`, `SOUL.md` | `agents/<name>.md` |
| Extra folder of an agent | Folder linked to the whole group |
| Skill | `.claude/skills` and `.agents/skills` in the group |
| Routine | An entry in `ROUTINES.md`, for you to schedule |
| Memory | "What you already know" in the agent's file, only if you agree |

## Two differences to know

- **Folders belong to the group.** In OpenBot each agent has its own list. In T3 Code every agent in a project can reach the folders of that project. Split a group in two if that matters.
- **Permission mode is a setting, not part of the agent.** An agent that was limited to its workspace in OpenBot is named in the notes. Set its mode in the thread.

## Only want the export?

```sh
npx github:paulo-amaral/t3-teamkit openbot --out ./my-agents --files-only
```

You get `team.json` and the skills. Recreate the team on any computer with `t3-teamkit apply ./my-agents/team.json`. The export can hold private instructions, so read it before you share it.

## Problems

| Message | Fix |
|---|---|
| OpenBot data was not found | Set `OPENBOT_DATA` to the folder that holds `openbot.db` |
| Use Node 22.13 or newer, or install sqlite3 | Node 20 has no SQLite. macOS already has the `sqlite3` command |
| No running T3 Code server | Open T3 Code and run the command again |

The database format is internal to OpenBot and can change. Checked with OpenBot's source of 30 December 2026.
