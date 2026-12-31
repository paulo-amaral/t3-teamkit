import * as p from "@clack/prompts";
import c from "picocolors";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { createInT3, exportTeam, writeFiles } from "./apply.js";
import { checkup, fixSettings, newThreadsHaveFullAccess, SETTINGS } from "./doctor.js";
import { COLORS, GLYPHS } from "./icons.js";
import { PROVIDERS, resolveModel, routeModels, switchProviders } from "./models.js";
import { applyTheme, THEMES } from "./names.js";
import { dataFolder, readOpenBot, toTeam } from "./openbot.js";
import * as t3 from "./t3.js";
import { agentTitle, allAgents, validate } from "./team.js";
import { expand, has, home, isDir, readJson, slug, tilde, writeFile } from "./util.js";

const HERE = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const VERSION = readJson(path.join(HERE, "package.json")).version;
const HELP = `
${c.bold("t3-teamkit")} ${VERSION}  Build an AI dev team in T3 Code.

  ${c.cyan("t3-teamkit")}                       open the wizard
  ${c.cyan("t3-teamkit create")}                build a team from a template
  ${c.cyan("t3-teamkit apply")} <team.json>      create or update a team from a file
  ${c.cyan("t3-teamkit openbot")}               move your OpenBot agents
  ${c.cyan("t3-teamkit export")} <team folder>   one shareable file from a team
  ${c.cyan("t3-teamkit switch")} <team folder> --to codex
                                   a plan ran out? move its agents, then back
  ${c.cyan("t3-teamkit doctor")} [--fix]         check your T3 Code setup
  ${c.cyan("t3-teamkit icons")}                 list icons, colors and models

Options
  --template <id>      full, lean, discovery, maintenance, proposals
  --providers <list>   claude,codex,gemini
  --to <list>          switch: the providers you can use now
  --names <theme>      roles, animals, space
  --name <text>        team name
  --root <folder>      where the team lives
  --folder <path>      code folder to link. Repeat for more
  --memories           openbot: also copy what each agent remembers
  --out <path>         openbot and export: where to write
  --dry-run            show the plan and change nothing
  --files-only         write the files, create nothing in T3 Code
  --yes                do not ask
`;
const OPTIONS = {
  template: { type: "string" }, providers: { type: "string" }, to: { type: "string" }, names: { type: "string" }, name: { type: "string" }, root: { type: "string" },
  folder: { type: "string", multiple: true }, memories: { type: "boolean" }, out: { type: "string" }, "dry-run": { type: "boolean" },
  "files-only": { type: "boolean" }, yes: { type: "boolean", short: "y" }, fix: { type: "boolean" }, help: { type: "boolean", short: "h" }, version: { type: "boolean", short: "v" },
};

class Cancelled extends Error {}
const ask = async (prompt) => { const v = await prompt; if (p.isCancel(v)) throw new Cancelled(); return v; };
const templates = () => fs.readdirSync(path.join(HERE, "templates")).map((f) => readJson(path.join(HERE, "templates", f)));
const TEMPLATE_ORDER = ["full", "lean", "discovery", "maintenance", "proposals"];
/** A spinner on a terminal, plain lines in a log file. */
const progress = () => (process.stdout.isTTY ? p.spinner() : { start() {}, stop: (t) => p.log.success(t), error: (t) => p.log.error(t) });
const interactive = () => Boolean(process.stdin.isTTY && process.stdout.isTTY);

export async function main(argv) {
  let args;
  try { args = parseArgs({ args: argv, options: OPTIONS, allowPositionals: true }); }
  catch (e) { console.error(e.message.split(". ")[0] + `. Run "t3-teamkit --help".`); return 1; }
  const { values: o, positionals: [command, target] } = args;
  if (o.help || command === "help") { console.log(HELP); return 0; }
  if (o.version) { console.log(VERSION); return 0; }
  try {
    if (!command) return interactive() ? await menu(o) : (console.log(HELP), 0);
    if (command === "create") return await create(o);
    if (command === "apply") return await apply(target, o);
    if (command === "openbot") return await openbot(o);
    if (command === "export") return share(target, o);
    if (command === "switch") return await switchTo(target, o);
    if (command === "doctor") return await doctor(o);
    if (command === "icons") return icons();
    console.error(`Unknown command "${command}". Run "t3-teamkit --help".`);
    return 1;
  } catch (e) {
    if (e instanceof Cancelled) { p.cancel("Stopped. Nothing more was changed."); return 130; }
    throw e;
  }
}

async function menu(o) {
  p.intro(`${c.bgBlue(c.white(c.bold(" t3-teamkit ")))} ${c.dim("AI dev teams for T3 Code")}`);
  const hasOpenBot = fs.existsSync(path.join(dataFolder(), "openbot.db"));
  const action = await ask(p.select({
    message: "What do you want to do?",
    options: [
      { value: "create", label: "Build a team", hint: "pick a template, done in minutes" },
      { value: "openbot", label: "Move my OpenBot agents", hint: hasOpenBot ? "OpenBot found on this computer" : "names, groups, models, skills" },
      { value: "doctor", label: "Check my T3 Code setup", hint: "permissions, sleep, providers" },
      { value: "apply", label: "Use a team file", hint: "a team.json someone shared" },
    ],
  }));
  if (action === "create") return create(o, true);
  if (action === "openbot") return openbot(o, true);
  if (action === "doctor") return doctor(o, true);
  const file = await ask(p.text({ message: "Where is the file?", placeholder: "./team.json", validate: (v) => (v && fs.existsSync(expand(v)) ? undefined : "File not found.") }));
  return apply(file, o, true);
}

function detected() { return Object.keys(PROVIDERS).filter((k) => PROVIDERS[k].commands.some(has)); }

async function chooseProviders(o) {
  if (o.providers) {
    const list = o.providers.split(",").map((s) => s.trim()).filter(Boolean);
    const bad = list.filter((x) => !PROVIDERS[x]);
    if (bad.length || !list.length) throw new Error(`Unknown provider "${bad[0] ?? ""}". Use ${Object.keys(PROVIDERS).join(", ")}.`);
    return list;
  }
  const found = detected();
  if (o.yes || !interactive()) return found.length ? found : ["claude"];
  return ask(p.multiselect({
    message: "Which subscriptions do you have?", initialValues: found, required: true,
    options: Object.entries(PROVIDERS).map(([value, x]) => ({ value, label: x.label, hint: found.includes(value) ? `${x.plan} · found` : x.plan })),
  }));
}

async function create(o, inside = false) {
  const all = templates().sort((a, b) => TEMPLATE_ORDER.indexOf(a.id) - TEMPLATE_ORDER.indexOf(b.id));
  const free = !o.yes && interactive();
  if (free && !inside) p.intro(`${c.bgBlue(c.white(c.bold(" t3-teamkit ")))} ${c.dim("Build a team")}`);
  const id = o.template ?? (free ? await ask(p.select({ message: "Which team?", options: all.map((t) => ({ value: t.id, label: t.title, hint: t.hint })) })) : "lean");
  const template = all.find((t) => t.id === id);
  if (!template) throw new Error(`Template "${id}" does not exist. Use ${all.map((t) => t.id).join(", ")}.`);
  const { rules } = template;
  let groups = template.groups;
  if (free && !o.template) {
    const keep = await ask(p.groupMultiselect({
      message: "Who is on the team? Space to toggle, Enter to accept.", required: true,
      options: Object.fromEntries(groups.map((g) => [g.name, g.agents.map((a) => ({ value: `${g.name}/${a.name}`, label: `${a.emoji} ${a.name}`, hint: a.role }))])),
      initialValues: groups.flatMap((g) => g.agents.map((a) => `${g.name}/${a.name}`)),
    }));
    groups = groups.map((g) => ({ ...g, agents: g.agents.filter((a) => keep.includes(`${g.name}/${a.name}`)) })).filter((g) => g.agents.length);
  }
  const providers = await chooseProviders(o);
  const theme = o.names ?? (free ? await ask(p.select({ message: "How should agents be called?", options: Object.entries(THEMES).map(([value, t]) => ({ value, label: t.label, hint: t.hint })) })) : "roles");
  if (!THEMES[theme]) throw new Error(`Names "${theme}" do not exist. Use ${Object.keys(THEMES).join(", ")}.`);
  const name = o.name ?? (free ? await ask(p.text({ message: "Team name", defaultValue: template.title, placeholder: template.title })) : template.title);
  const guess = path.join(home(), "T3 Teams", slug(name));
  const root = o.root ?? (free ? await ask(p.text({ message: "Where should the team live? Instructions and icons go here.", defaultValue: tilde(guess), placeholder: tilde(guess) })) : tilde(guess));
  let folders = o.folder ?? [];
  if (free && !folders.length) {
    const known = ["Projects", "projects", "Developer", "dev", "code", "src", "repos"].map((d) => path.join(home(), d)).filter(isDir);
    const answer = await ask(p.text({ message: "Code folder to link (optional). Separate several with a comma.", placeholder: known[0] ? tilde(known[0]) + "  (Enter to skip)" : "Enter to skip", validate: (v) => { const miss = (v ?? "").split(",").map((s) => s.trim()).filter(Boolean).find((f) => !isDir(expand(f))); return miss ? `${miss} was not found.` : undefined; } }));
    folders = (answer ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  }
  const missing = folders.find((f) => !isDir(expand(f)));
  if (missing) throw new Error(`Folder not found: ${missing}`);
  const team = applyTheme({ $schema: "https://raw.githubusercontent.com/paulo-amaral/t3-teamkit/main/schema/team.schema.json", name, root, rules, groups: groups.map((g) => ({ ...g, folders: folders.map((f) => tilde(expand(f))) })) }, theme);
  const { independentReview } = routeModels(team, providers);
  return build(team, o, { base: process.cwd(), warn: independentReview ? [] : ["One provider only: the same kind of model writes and reviews the code. A second subscription makes review independent."] });
}

function plan(team) {
  const width = Math.max(...allAgents(team).map(({ agent }) => agentTitle(agent).length)) + 2;
  const byProvider = {};
  const lines = team.groups.flatMap((g) => ["", c.bold(g.name), ...g.agents.map((a) => {
    const m = resolveModel(a.model);
    byProvider[m.instance] = (byProvider[m.instance] ?? 0) + 1;
    return `  ${agentTitle(a).padEnd(width)}${c.dim(m.model)}`;
  })]);
  return [`${c.dim("Folder")}  ${tilde(expand(team.root))}`, `${c.dim("Load")}    ${Object.entries(byProvider).map(([k, n]) => `${k} ${n}`).join("  ")}`, ...lines].join("\n");
}

/** Runs before any agent exists, because agents keep the mode they start with. */
async function checkPermissions(o) {
  if (!newThreadsHaveFullAccess()) return;
  const risk = "New agents would start with Full access to this computer. A worktree or a linked folder does not limit that.";
  if (o["dry-run"] || o.yes) { p.log.warn(`${risk} To start them in Auto, run "t3-teamkit doctor --fix" first.`); return; }
  p.log.warn(risk);
  const choice = await ask(p.select({
    message: "Which permissions should new agents start with?", initialValue: "auto",
    options: [
      { value: "auto", label: "Auto (recommended)", hint: "changes the T3 Code default for all new threads, with a backup" },
      { value: "full", label: "Full access", hint: "keep the T3 Code setting" },
      { value: "stop", label: "Stop here", hint: "create nothing" },
    ],
  }));
  if (choice === "stop") throw new Cancelled();
  if (choice === "auto") {
    const backup = fixSettings(["defaultRuntimeMode"]);
    p.log.success(`New threads now start in Auto.${backup ? ` Backup: ${tilde(backup)}` : ""}`);
  }
}

async function build(team, o, { base, warn = [] }) {
  const problems = validate(team);
  if (problems.length) { p.log.error(`This team file needs ${problems.length} fix(es):\n${problems.map((x) => `- ${x}`).join("\n")}`); return 1; }
  const count = allAgents(team).length;
  p.note(plan(team), `${team.name}: ${team.groups.length} group(s), ${count} agent(s)`);
  for (const w of warn) p.log.warn(w);
  if (o["dry-run"]) { if (!o["files-only"]) await checkPermissions(o); p.outro("Dry run. Nothing was changed."); return 0; }
  if (!o.yes) {
    if (!interactive()) { console.error("Add --yes to create it without questions, or --dry-run to only see it."); return 1; }
    if (!(await ask(p.confirm({ message: o["files-only"] ? "Write these files?" : "Create this team in T3 Code?" })))) throw new Cancelled();
  }
  if (!o["files-only"]) await checkPermissions(o);
  const root = writeFiles(team, base);
  p.log.success(`Files written to ${tilde(root)}`);
  if (o["files-only"]) { p.outro(`When you are ready: t3-teamkit apply "${tilde(path.join(root, "team.json"))}"`); return 0; }
  if (!has("t3")) { p.log.error("The t3 command was not found. In T3 Code: Settings > About > t3 command > Install."); p.outro(`Then run: t3-teamkit apply "${tilde(path.join(root, "team.json"))}"`); return 1; }
  let spin = null, done = 0;
  const r = await createInT3(team, (e) => {
    if (e.type === "group") p.log.step(c.bold(e.group.name));
    if (e.type === "agent") { spin = progress(); spin.start(`${agentTitle(e.agent)} is reading its instructions (${++done}/${count})`); }
    if (e.type === "ready") spin.stop(`${agentTitle(e.agent)} ${c.green("ready")}`);
    if (e.type === "failed") spin.error(`${agentTitle(e.agent)} ${c.red("not ready")}: ${e.text}`);
    if (e.type === "kept") { done++; p.log.message(`${agentTitle(e.agent)} ${c.dim("already there, not changed")}`); }
  });
  for (const n of r.notes) p.log.info(n);
  if (r.failed.length) p.log.error(r.failed.join("\n"));
  if (r.fullAccess) p.log.warn('Some agents run with Full access to this computer. Run "t3-teamkit doctor --fix", then set them to Auto.');
  const lead = allAgents(team).find(({ agent }) => agent.lead)?.agent;
  if (r.failed.length) { p.outro(`${r.created} created, ${r.failed.length} with a problem. Fix it and run again: only what is missing gets created.`); return 1; }
  p.note(["1. T3 Code > Settings > Labs > Boring sidebar: groups by project. Turn it on for each device.", `2. Pin ${lead ? agentTitle(lead) : "your lead"} and give it a small, real task.`, "3. Commit team.json to share this team."].join("\n"), "Next");
  p.outro(`${c.green("Team ready.")} ${r.created} created, ${r.kept} kept.`);
  return 0;
}

async function apply(file, o) {
  if (!file) throw new Error("Which file? For example: t3-teamkit apply team.json");
  const full = expand(file);
  if (!fs.existsSync(full)) throw new Error(`File not found: ${file}`);
  let team;
  try { team = readJson(full); } catch (e) { throw new Error(`${file} is not valid JSON. Check commas and quotes. (${e.message})`); }
  if (o.root) team.root = o.root;
  if (o.providers) routeModels(team, await chooseProviders(o));
  return build(team, o, { base: path.dirname(full) });
}

async function openbot(o, inside = false) {
  const free = !o.yes && interactive();
  if (free && !inside) p.intro(`${c.bgBlue(c.white(c.bold(" t3-teamkit ")))} ${c.dim("OpenBot to T3 Code")}`);
  const agents = await readOpenBot();
  if (!agents.length) throw new Error("OpenBot has no agents on this computer.");
  p.log.info(`Found ${agents.length} agents. OpenBot is only read, never changed.`);
  const sections = {};
  for (const a of agents) (sections[a.section?.name ?? "General"] ??= []).push(a);
  let picked = agents, memories = Boolean(o.memories);
  if (free) {
    const ids = await ask(p.groupMultiselect({
      message: "Which agents move?", required: true, initialValues: agents.map((a) => a.id),
      options: Object.fromEntries(Object.entries(sections).map(([s, list]) => [s, list.map((a) => ({ value: a.id, label: a.name, hint: [a.title, a.model, a.skills.length && `${a.skills.length} skills`].filter(Boolean).join(" · ") }))])),
    }));
    picked = agents.filter((a) => ids.includes(a.id));
    const n = picked.reduce((s, a) => s + a.memories.length, 0);
    if (n && !o.memories) memories = await ask(p.confirm({ message: `Copy their ${n} memories too? They can hold private facts.`, initialValue: false }));
  }
  const dry = o["dry-run"];
  const out = dry ? fs.mkdtempSync(path.join(os.tmpdir(), "t3-teamkit-")) : expand(o.out ?? "openbot-export");
  try { return await moveTo(out, picked, memories, free, dry, o); } finally { if (dry) fs.rmSync(out, { recursive: true, force: true }); }
}

async function moveTo(out, picked, memories, free, dry, o) {
  if (fs.existsSync(path.join(out, "team.json")) && !o.yes) {
    if (!interactive() || !(await ask(p.confirm({ message: `${tilde(out)} already holds an export. Replace its team.json?`, initialValue: false })))) throw new Cancelled();
  }
  const name = o.name ?? "OpenBot team";
  const { team, notes } = toTeam(picked, { name, root: o.root ?? tilde(path.join(home(), "T3 Teams", slug(name))), out, withMemories: memories });
  const skills = fs.existsSync(path.join(out, "skills")) ? fs.readdirSync(path.join(out, "skills")).length : 0;
  p.log.success(dry ? `Would export team.json and ${skills} skills.` : `Exported to ${tilde(out)}: team.json and ${skills} skills.`);
  if (notes.length) p.note(notes.map((n) => `- ${n}`).join("\n"), "Check these");
  if (o.providers) routeModels(team, await chooseProviders(o));
  if (!dry) p.log.info("The export can hold private instructions. Read it before you share it.");
  if (!free && !o.yes && !dry) { p.outro(`Next: t3-teamkit apply "${tilde(path.join(out, "team.json"))}"`); return 0; }
  return build(team, o, { base: out });
}

async function switchTo(folder, o) {
  const file = folder && path.join(expand(folder), "team.json");
  if (!file || !fs.existsSync(file)) throw new Error("Give the folder of a team made with t3-teamkit. It holds a team.json file.");
  if (!o.to) throw new Error("Which providers can you use now? For example: --to codex,gemini");
  const list = await chooseProviders({ providers: o.to });
  const team = readJson(file);
  const moved = switchProviders(team, list);
  p.intro(`${c.bgBlue(c.white(c.bold(" t3-teamkit ")))} ${c.dim(`${team.name}: use ${list.join(", ")}`)}`);
  if (!moved.length) { p.outro("Every agent already runs on those providers."); return 0; }
  p.log.message(moved.map(({ agent }) => `${agentTitle(agent)}  ${c.dim("now")}  ${resolveModel(agent.model).model}`).join("\n"));
  if (o["dry-run"]) { p.outro("Dry run. Nothing was changed."); return 0; }
  if (!o.yes) {
    if (!interactive()) { console.error("Add --yes to switch without questions."); return 1; }
    if (!(await ask(p.confirm({ message: `Move ${moved.length} agent(s)? They keep their conversation.` })))) throw new Cancelled();
  }
  const before = readJson(file), failed = [];
  for (const { group, agent } of moved) {
    const threads = await t3.listThreads(path.join(path.dirname(file), slug(group.name)));
    const thread = threads.ok && threads.threads.find((x) => x.title === agentTitle(agent));
    const r = thread ? await t3.configureThread(thread.threadId, resolveModel(agent.model)) : { ok: false, error: threads.error ?? "its thread was not found by title" };
    if (r.ok) continue;
    failed.push(`${agentTitle(agent)}: ${r.error}`);
    const old = before.groups.find((g) => g.name === group.name).agents.find((a) => a.name === agent.name);
    agent.model = old.model;
    if (old.homeModel) agent.homeModel = old.homeModel; else delete agent.homeModel;
  }
  writeFile(file, JSON.stringify(team, null, 2) + "\n");
  if (failed.length) p.log.error(failed.join("\n"));
  p.outro(`${moved.length - failed.length} moved${failed.length ? `, ${failed.length} not moved` : ""}. Run it again with all your providers to bring them home.`);
  return failed.length ? 1 : 0;
}

function share(folder, o) {
  if (!folder || !fs.existsSync(path.join(expand(folder), "team.json"))) throw new Error("Give the folder of a team made with t3-teamkit. It holds a team.json file.");
  const text = JSON.stringify(exportTeam(folder), null, 2) + "\n";
  if (!o.out) { process.stdout.write(text); return 0; }
  writeFile(expand(o.out), text);
  console.log(`Saved ${o.out}. It includes your edits to the instructions. Read it before you share it.`);
  return 0;
}

async function doctor(o, inside = false) {
  if (!inside) p.intro(`${c.bgBlue(c.white(c.bold(" t3-teamkit doctor ")))}`);
  const s = progress();
  s.start("Checking");
  const checks = await checkup();
  s.stop("Checked");
  const mark = { ok: c.green("✓"), warn: c.yellow("!"), bad: c.red("✗") };
  const width = Math.max(...checks.map((x) => x.label.length)) + 2;
  p.log.message(checks.map((x) => `${mark[x.state]} ${x.label.padEnd(width)}${c.dim(x.detail)}`).join("\n"));
  const fixable = checks.filter((x) => x.fix);
  const bad = checks.filter((x) => x.state === "bad").length;
  if (fixable.length && (o.fix || interactive()) && !o["dry-run"]) {
    const keys = o.yes ? fixable.map((x) => x.fix) : interactive() ? await ask(p.multiselect({ message: "Which settings should I fix?", required: false, initialValues: fixable.map((x) => x.fix), options: fixable.map((x) => ({ value: x.fix, label: x.label, hint: SETTINGS.find((y) => y.key === x.fix).why })) })) : [];
    if (keys.length) {
      const backup = fixSettings(keys);
      p.log.success(`Changed ${keys.length} setting(s) for new threads.${backup ? ` Backup: ${tilde(backup)}` : ""}`);
      if (keys.includes("defaultRuntimeMode")) p.log.info("Agents you already have keep their mode. Change them in the thread's composer.");
    }
  }
  p.outro(bad ? `${bad} thing(s) to fix before you create a team.` : "Ready for a team.");
  return bad ? 1 : 0;
}

function icons() {
  console.log(`Icons:   ${Object.keys(GLYPHS).join(", ")}\nColors:  ${Object.keys(COLORS).join(", ")}, or #RRGGBB`);
  console.log("Models:");
  for (const [k, x] of Object.entries(PROVIDERS)) for (const tier of ["strong", "balanced", "fast"]) console.log(`  ${`${k}:${tier}`.padEnd(18)}${x[tier].model}`);
  return 0;
}
