# The team file

One JSON file describes a team. Start from a template: `t3-teamkit create --template lean --files-only`, then edit `team.json`.

```json
{
  "$schema": "https://raw.githubusercontent.com/paulo-amaral/t3-teamkit/main/schema/team.schema.json",
  "name": "Acme Shop",
  "root": "~/T3 Teams/acme-shop",
  "rules": ["Ask before you deploy."],
  "groups": [
    {
      "name": "Engineering", "icon": "code-xml", "color": "blue",
      "folders": ["~/code/acme-shop"],
      "agents": [
        {
          "name": "Backend", "emoji": "🔌", "role": "APIs",
          "kind": "build", "model": "codex:strong",
          "mission": "Implement business rules and APIs.",
          "does": ["Endpoints and tests."],
          "output": ["Pull request and test results."],
          "never": ["Do not deploy."],
          "skills": ["./skills/bug-triage"]
        }
      ]
    }
  ]
}
```

| Field | Meaning |
|---|---|
| `root` | Folder for instructions and icons. Not your code folder |
| `folders` | Code or documents to link to the group |
| `lead` | `true` for the agent that delegates |
| `kind` | `think`, `build`, `review`, `research`, `design`, `write` or `ops`. Used with `--providers` to choose a model |
| `instructions` | Your own Markdown. It replaces `mission`, `does` and `output` |
| `skills` | Folders with a `SKILL.md`, relative to this file |

`t3-teamkit icons` lists icons, colors and models.

## Models

Short form: `claude:strong`, `codex:balanced`, `gemini:fast`.

Full form, for any provider that T3 Code has, such as OpenCode or a local model behind it:

```json
"model": { "provider": "opencode", "model": "lmstudio/your-model", "options": {} }
```

`provider` is the provider instance id in T3 Code. See the ids of a running thread with `t3 thread configure <thread id>`.

## Running it again

`apply` creates missing groups and agents and refreshes the roster in `AGENTS.md`. It never changes `agents/*.md` files that exist, and it never deletes.
