// Reads OpenBot's local data. Read-only: nothing in OpenBot is ever changed.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { OPENBOT_PROVIDERS } from "./models.js";
import { envPath, expand, home, isDir, looksSecret, redact, slug, tilde, writeFile } from "./util.js";

const LOOKS = [["compass", "blue"], ["code-xml", "teal"], ["chart-column", "violet"], ["megaphone", "pink"], ["briefcase-business", "brown"], ["globe", "sky"], ["receipt", "green"], ["lightbulb", "orange"], ["plug", "red"], ["folder", "slate"]];

export function dataFolder() {
  if (process.env.OPENBOT_DATA) return expand(process.env.OPENBOT_DATA);
  const base = process.platform === "darwin" ? path.join(home(), "Library/Application Support")
    : process.platform === "win32" ? (process.env.APPDATA ?? path.join(home(), "AppData/Roaming"))
    : (process.env.XDG_CONFIG_HOME ?? path.join(home(), ".config"));
  return path.join(base, "OpenBot");
}

async function reader(db) {
  try {
    const { DatabaseSync } = await import("node:sqlite");
    const c = new DatabaseSync(db, { readOnly: true });
    return { all: (sql) => c.prepare(sql).all(), close: () => c.close() };
  } catch (e) {
    if (e?.code !== "ERR_UNKNOWN_BUILTIN_MODULE") throw e;
    const all = (sql) => { // Node 20: use the sqlite3 command that macOS ships.
      const r = spawnSync("sqlite3", ["-readonly", "-json", db, sql], { env: envPath(), encoding: "utf8", maxBuffer: 1 << 28 });
      if (r.status !== 0) throw new Error(r.error?.code === "ENOENT" ? "Use Node 22.13 or newer, or install sqlite3." : r.stderr.trim());
      return JSON.parse(r.stdout.trim() || "[]");
    };
    return { all, close() {} };
  }
}
const quiet = (fn, fallback) => { try { return fn(); } catch { return fallback; } };

function findSidebar(folder) {
  const names = ["openbot-sidebar-layout-v1.json"];
  for (const dir of [folder, ...quiet(() => fs.readdirSync(folder, { withFileTypes: true }), []).filter((d) => d.isDirectory()).map((d) => path.join(folder, d.name))])
    for (const n of names) if (fs.existsSync(path.join(dir, n))) return quiet(() => JSON.parse(fs.readFileSync(path.join(dir, n), "utf8")), null);
  return null;
}

/** Everything OpenBot knows about your agents, or an error in plain words. */
export async function readOpenBot(folder = dataFolder()) {
  const db = path.join(folder, "openbot.db");
  if (!fs.existsSync(db)) throw new Error(`OpenBot data was not found in ${tilde(folder)}. Set OPENBOT_DATA to its folder.`);
  const c = await reader(db);
  try {
    const rows = c.all("SELECT agent_json FROM projection_agents ORDER BY sort_order");
    const memories = quiet(() => c.all("SELECT * FROM projection_agent_memories ORDER BY updated_at DESC"), []).filter((m) => !m.archived_at);
    const routines = quiet(() => c.all("SELECT r.*, t.schedule_json FROM projection_agent_routines r LEFT JOIN projection_routine_triggers t USING (routine_id)"), []);
    const sidebar = findSidebar(folder);
    const section = new Map((sidebar?.sections ?? []).map((s) => [s.id, s]));
    const order = new Map((sidebar?.order ?? []).map((id, i) => [id, i]));
    const agents = rows.map((r) => quiet(() => JSON.parse(r.agent_json), null)).filter((a) => a?.id && a.name && !a.hiddenAt).map((a) => {
      const files = ["AGENTS.md", "IDENTITY.md", "SOUL.md"].map((n) => path.join(a.workspacePath ?? "", n)).filter((f) => fs.existsSync(f));
      const skillsDir = [".agents/skills", ".claude/skills"].map((d) => path.join(a.workspacePath ?? "", d)).find(isDir);
      const s = section.get(sidebar?.agentAssignments?.[a.id]);
      return {
        id: a.id, name: a.name, title: a.title ?? "", description: a.description ?? "", provider: a.provider ?? "codex", model: a.model, effort: a.reasoningEffort,
        access: a.access ?? "full", folders: a.additionalFolders ?? [], workspace: a.workspacePath,
        section: s ? { name: s.name, at: order.get(s.id) ?? 999 } : null,
        files: files.map((f) => ({ name: path.basename(f), text: fs.readFileSync(f, "utf8").trim() })),
        // openbot-* skills drive the OpenBot app itself, so they do not move.
        skills: skillsDir ? fs.readdirSync(skillsDir).filter((n) => !n.startsWith("openbot-") && fs.existsSync(path.join(skillsDir, n, "SKILL.md"))).map((n) => path.join(skillsDir, n)) : [],
        memories: memories.filter((m) => m.agent_id === a.id).map((m) => String(m.text).replace(/\s+/g, " ").trim()),
        routines: routines.filter((x) => x.agent_id === a.id).map((x) => ({ name: x.name, instruction: x.instruction, active: Boolean(x.active), timezone: x.timezone, schedule: quiet(() => JSON.parse(x.schedule_json), null) })),
      };
    });
    return agents;
  } finally { c.close(); }
}

export function convertModel(a) {
  const map = OPENBOT_PROVIDERS[a.provider];
  if (!map) return { model: "claude:balanced", changed: `${a.name}: ${a.provider} has no match in T3 Code, so it uses Claude.` };
  const [provider, option] = map;
  return { model: { provider, model: a.model, options: option && a.effort ? { [option]: a.effort } : {} } };
}

/** OpenBot agents -> a portable folder: team.json plus copied skills. */
export function toTeam(agents, { name, root, out, withMemories = false }) {
  const notes = [], groups = new Map();
  let secrets = 0;
  const clean = (t) => { if (looksSecret(t)) secrets++; return redact(t); };
  for (const a of [...agents].sort((x, y) => (x.section?.at ?? 1e6) - (y.section?.at ?? 1e6))) {
    const g = a.section?.name ?? "General";
    if (!groups.has(g)) { const [icon, color] = LOOKS[groups.size % LOOKS.length]; groups.set(g, { name: g, icon, color, folders: [], agents: [] }); }
    const { model, changed } = convertModel(a);
    if (changed) notes.push(changed);
    const own = a.files.map((f) => f.text).join("\n\n");
    const body = [a.description && !own.includes(a.description) ? a.description : "", own].filter(Boolean).join("\n\n");
    const group = groups.get(g);
    let unique = a.name, n = 2;
    while (group.agents.some((x) => slug(x.name) === slug(unique))) unique = `${a.name} ${n++}`;
    const agent = { name: unique, role: a.title && a.title !== a.name ? a.title.slice(0, 60) : undefined, model, folders: a.folders.map(tilde) };
    if (body) agent.instructions = clean(body);
    else { agent.mission = a.title || `Work as ${a.name}.`; notes.push(`${a.name}: no written instructions in OpenBot. Review its file.`); }
    if (withMemories && a.memories.length) agent.memories = a.memories.map(clean);
    if (a.routines.length) agent.routines = a.routines.map((r) => ({ ...r, instruction: clean(r.instruction) }));
    if (a.access === "workspace") notes.push(`${a.name}: was limited to its workspace. Check its permission mode in T3 Code.`);
    agent.skills = a.skills.map((s) => {
      const rel = path.join("skills", path.basename(s));
      const to = path.join(out, rel);
      if (!fs.existsSync(to)) fs.cpSync(s, to, { recursive: true, dereference: true });
      return rel;
    });
    group.agents.push(agent);
  }
  if (secrets) notes.push(`${secrets} text(s) looked like they held a key or token. Those values were replaced with [REDACTED].`);
  const team = { name, root, groups: [...groups.values()] };
  writeFile(path.join(out, "team.json"), JSON.stringify(team, null, 2) + "\n");
  return { team, notes };
}
