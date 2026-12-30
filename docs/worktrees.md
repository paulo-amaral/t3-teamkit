# Git worktrees with several agents

A worktree is a second folder of the same repository, on its own branch. Two agents can change the same project at the same time and never overwrite each other.

## The rule

> One task = one thread = one worktree = one pull request.

```mermaid
flowchart LR
  I["Issue or idea"] --> L["👑 Lead"]
  L --> A["Thread: login<br/>worktree t3/login"]
  L --> B["Thread: invoices<br/>worktree t3/invoices"]
  A --> P1["Pull request 1"]
  B --> P2["Pull request 2"]
  P1 --> Q["🦉 QA and 🔐 Security"]
  P2 --> Q
  Q --> M["You merge"]
  M --> C["Thread settles<br/>worktree is removed"]
```

Your named agents hold the role. The worktree thread holds the task. Start the task thread in the **repository's** project and point it at the role:

> Read `~/T3 Teams/acme-shop/engineering/agents/backend.md` and follow it. Task: guest checkout, story 12. Open a pull request when tests pass.

Leads made with `t3-teamkit` already work this way.

## Set it up once

| Setting in T3 Code | Value | Why |
|---|---|---|
| Settings > Threads > Workspace | New worktree | Your own checkout stays yours |
| Settings > Worktrees > start point | The remote default branch | Agents start from the latest merged code |
| Settings > Worktrees > Branch naming | Semantic, or a prefix such as `t3/` | You can tell agent branches apart |
| Settings > Worktrees > Cleanup | On, for merged pull requests | Old worktrees fill the disk |
| Settings > Worktrees > Keep worktrees with local changes | **Any local files** | The default removes ignored files such as `.env` |
| Settings > Source control > Automatically pull | On | Clean checkouts stay current |

## Set it up in each repository

A new worktree has no `node_modules` and no `.env`, because Git does not track them. Add a `t3.json` to the repository root:

```json
{
  "$schema": "https://t3.codes/schema/t3.json",
  "defaultThreadEnvMode": "worktree",
  "scripts": [
    {
      "name": "Setup",
      "command": "npm ci && cp -n .env.example .env || true",
      "icon": "configure",
      "runOnWorktreeCreate": true,
      "async": false
    }
  ]
}
```

`async: false` makes the agent wait until the setup is done. Use test values in `.env.example`, never real keys.

## Before you start: commit your own work

A worktree starts from a branch, not from your unsaved changes. Files you changed and did not commit are **not** in it. Find them in all your repositories:

```sh
find ~/code -name .git -prune | while read -r g; do
  d=$(dirname "$g"); n=$(git -C "$d" status --porcelain | wc -l)
  [ "$n" -gt 0 ] && echo "$n  $d"
done
```

## Many repositories

- **Add a repository to T3 Code when you work on it.** Archive the rest in Settings > Projects.
- **One change in several repositories** (API and app): use one project that holds them. T3 Code makes a worktree of each on the same branch.
- **Three open worktrees per repository is plenty.** After that, review becomes the slow part.
- **Split work by files.** Two tasks that touch the same files run one after the other. A worktree delays a merge conflict, it does not remove it.
- **Ports collide.** Two dev servers cannot both use port 3000. Let the agent choose a free port.

## Commands worth knowing

```sh
git worktree list                 # what exists
git worktree remove <folder>      # refuses when there are changes
git worktree prune                # forget folders you deleted by hand
```

Let T3 Code remove the worktrees it made: it checks for unsaved work and running agents first.
