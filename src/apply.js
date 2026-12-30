import fs from "node:fs";
import path from "node:path";
import { iconSvg } from "./icons.js";
import { resolveModel } from "./models.js";
import * as t3 from "./t3.js";
import { agentMarkdown, agentTitle, groupMarkdown } from "./team.js";
import { expand, isDir, slug, tilde, writeFile, writeNew } from "./util.js";

function copySkills(agent, dir, base) {
  const copied = [];
  for (const ref of agent.skills ?? []) {
    const from = path.isAbsolute(ref) || ref.startsWith("~") ? expand(ref) : path.resolve(base, ref);
    if (!fs.existsSync(path.join(from, "SKILL.md"))) continue;
    // Claude reads .claude/skills. Codex and Antigravity read .agents/skills.
    for (const home of [".claude/skills", ".agents/skills"]) {
      const to = path.join(dir, home, path.basename(from));
      if (!fs.existsSync(to)) fs.cpSync(from, to, { recursive: true, dereference: true });
    }
    copied.push(path.basename(from));
  }
  return copied;
}

/** Writes the files only. Safe to run again: your edits to agent files stay. */
export function writeFiles(team, base = process.cwd()) {
  const root = expand(team.root);
  for (const group of team.groups) {
    const dir = path.join(root, slug(group.name));
    writeNew(path.join(dir, "t3.json"), JSON.stringify({ $schema: "https://t3.codes/schema/t3.json", iconPath: ".t3/icon.svg", defaultThreadEnvMode: "local" }, null, 2) + "\n");
    writeNew(path.join(dir, ".t3", "icon.svg"), iconSvg(group.icon, group.color));
    const roster = path.join(dir, "AGENTS.md");
    writeFile(roster, groupMarkdown(team, group, fs.existsSync(roster) ? fs.readFileSync(roster, "utf8") : ""));
    const routines = [];
    for (const agent of group.agents) {
      writeNew(path.join(dir, "agents", `${slug(agent.name)}.md`), agentMarkdown(team, group, agent));
      copySkills(agent, dir, base);
      for (const r of agent.routines ?? []) routines.push(`## ${agent.name}: ${r.name}\n\n- When: \`${JSON.stringify(r.schedule)}\` (${r.timezone})\n- Was active: ${r.active ? "yes" : "no"}\n\n${r.instruction}\n`);
    }
    if (routines.length) writeNew(path.join(dir, "ROUTINES.md"), `# Routines to recreate\n\nT3 Code has no command to create scheduled tasks. Ask the agent to schedule each one, or add it in Settings > Scheduled tasks.\n\n${routines.join("\n")}`);
  }
  writeFile(path.join(root, "team.json"), JSON.stringify(team, null, 2) + "\n");
  return root;
}

/** Creates groups and agents in T3 Code. `on` receives progress events. */
export async function createInT3(team, on = () => {}) {
  const root = expand(team.root);
  const result = { created: 0, kept: 0, failed: [], notes: [], fullAccess: false };
  // T3 Code lists the newest first, so we create in reverse and the lead ends on top.
  for (const group of [...team.groups].reverse()) {
    const dir = path.join(root, slug(group.name));
    const wanted = [...new Set([...(group.folders ?? []), ...group.agents.flatMap((a) => a.folders ?? [])].map(expand))];
    const folders = wanted.filter((f) => isDir(f) && !dir.startsWith(f + path.sep));
    for (const f of wanted.filter((x) => !folders.includes(x))) result.notes.push(`${group.name}: ${tilde(f)} was not linked (${isDir(f) ? "it contains the team folder" : "folder not found"}).`);
    on({ type: "group", group });
    const project = await t3.addProject(dir, group.name, folders);
    if (!project.ok) { result.failed.push(`${group.name}: ${project.error}`); on({ type: "error", text: project.error }); continue; }
    if (!project.created && folders.length) result.notes.push(`${group.name} already existed. Link new folders in Settings > Projects > Repositories > Add folder.`);
    const before = await t3.listThreads(dir);
    if (!before.ok) { result.failed.push(`${group.name}: ${before.error}`); continue; }
    const known = new Map(before.threads.map((t) => [t.title, t]));
    for (const agent of [...group.agents].reverse()) {
      const title = agentTitle(agent);
      if (known.has(title)) {
        if (known.get(title).status === "failed") result.failed.push(`${title}: it exists, but its last answer failed. Open the thread and write to it again.`);
        else result.kept++;
        on({ type: "kept", agent });
        continue;
      }
      on({ type: "agent", agent });
      const started = await t3.startThread(dir, {
        title, model: resolveModel(agent.model),
        message: `You are ${agent.name}. Read agents/${slug(agent.name)}.md and follow it in this thread. For now, answer with one line only: your name, your role and "ready".`,
      });
      if (started.ok) { result.created++; on({ type: "ready", agent }); }
      else { result.failed.push(`${title}: ${started.error}`); on({ type: "failed", agent, text: started.error }); }
    }
    const after = await t3.listThreads(dir);
    if (after.ok && after.threads.some((t) => t.runtimeMode === "full-access")) result.fullAccess = true;
  }
  return result;
}

/** Reads your edited files back into one shareable team file. */
export function exportTeam(rootPath) {
  const root = expand(rootPath);
  const team = JSON.parse(fs.readFileSync(path.join(root, "team.json"), "utf8"));
  team.root = tilde(expand(team.root));
  for (const { agent } of team.groups.flatMap((g) => g.agents.map((agent) => ({ agent })))) if (agent.homeModel) { agent.model = agent.homeModel; delete agent.homeModel; }
  for (const group of team.groups) {
    if (group.folders) group.folders = group.folders.map((f) => tilde(expand(f)));
    for (const agent of group.agents) {
      if (agent.folders) agent.folders = agent.folders.map((f) => tilde(expand(f)));
      const file = path.join(root, slug(group.name), "agents", `${slug(agent.name)}.md`);
      if (!fs.existsSync(file)) continue;
      const text = fs.readFileSync(file, "utf8");
      if (text === agentMarkdown(team, group, agent)) continue;
      agent.instructions = text.replace(/^# .*\n+/, "").split(process.env.HOME ?? "\0").join("~").trim();
      delete agent.memories; delete agent.never;
    }
  }
  return team;
}
