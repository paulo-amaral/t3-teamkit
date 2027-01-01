import { COLORS, GLYPHS } from "./icons.js";
import { KINDS, resolveModel } from "./models.js";
import { expand, slug } from "./util.js";

export const agentTitle = (a) => [a.emoji, a.name].filter(Boolean).join(" ") + (a.role ? ` · ${a.role}` : "");
export const allAgents = (team) => team.groups.flatMap((g) => g.agents.map((agent) => ({ group: g, agent })));
export const bulletList = (xs) => xs.map((x) => `- ${x}`).join("\n");

/** Returns a list of plain-language problems. Empty means the team is ready. */
export function validate(team) {
  const problems = [];
  if (!team || typeof team !== "object" || Array.isArray(team)) return ["The file must hold one JSON object."];
  if (!team.name) problems.push('"name" is missing.');
  if (!team.root) problems.push('"root" is missing: the folder where the team lives.');
  else if (expand(team.root).split(/[\\/]/).filter(Boolean).length < 3) problems.push(`"root" must be a folder of its own, not ${team.root}.`);
  if (!Array.isArray(team.groups) || !team.groups.length) return [...problems, '"groups" is empty.'];
  const groups = new Set(), titles = new Set();
  for (const g of team.groups) {
    if (!g.name) { problems.push('A group has no "name".'); continue; }
    if (groups.has(slug(g.name))) problems.push(`Group "${g.name}" is repeated.`);
    groups.add(slug(g.name));
    if (g.icon && !GLYPHS[g.icon]) problems.push(`Icon "${g.icon}" does not exist. Run "t3-teamkit icons".`);
    if (g.color && !COLORS[g.color] && !/^#[0-9a-f]{6}$/i.test(g.color)) problems.push(`Color "${g.color}" is not valid.`);
    if (!Array.isArray(g.agents) || !g.agents.length) { problems.push(`Group "${g.name}" has no agents.`); continue; }
    const names = new Set();
    for (const a of g.agents) {
      if (!a.name) { problems.push(`An agent in "${g.name}" has no "name".`); continue; }
      if (names.has(slug(a.name))) problems.push(`Agent "${a.name}" is repeated in "${g.name}".`);
      names.add(slug(a.name));
      if (titles.has(agentTitle(a))) problems.push(`"${agentTitle(a)}" exists twice. The lead finds agents by title, so titles must be unique.`);
      titles.add(agentTitle(a));
      if (!a.mission && !a.instructions) problems.push(`"${a.name}" needs a "mission".`);
      if (a.kind && !KINDS.includes(a.kind)) problems.push(`"${a.name}": kind must be one of ${KINDS.join(", ")}.`);
      if (!a.model || !resolveModel(a.model)) problems.push(`"${a.name}": model "${JSON.stringify(a.model)}" is not known. Use for example "claude:strong".`);
    }
  }
  return problems;
}

const REVIEW_SCOPE = "## Check the request first\nYou need the owner's original request, word for word, not only the lead's summary or the diff. If it is missing, ask the lead for it before you start.\n\n1. Does the work solve what the owner asked for? If not, it fails, even when every test passes.\n2. Do the lead's criteria match the request? Report anything lost, added or misread.\n3. Then do your own review.";
const LEAD_REVIEW = "For every review, include the owner's original request word for word, your criteria and where the change is. Do not summarize the request: the reviewer checks your reading of it too.";

export function agentMarkdown(team, group, a) {
  const s = [`# ${a.name}${a.role ? ` · ${a.role}` : ""}`];
  if (a.instructions) s.push(a.instructions.trim());
  else {
    s.push(`## Mission\n${a.mission}`);
    if (a.does?.length) s.push(`## You own\n${bulletList(a.does)}`);
    if (a.output?.length) s.push(`## You return\n${bulletList(a.output)}`);
  }
  if (a.kind === "review" && !a.instructions?.includes(REVIEW_SCOPE)) s.push(REVIEW_SCOPE);
  // An exported lead already carries this section in its instructions.
  if (a.lead && !a.instructions?.includes("## How you delegate")) s.push("## How you delegate\nFind the agent's thread by its title with the `t3-code` tools and send it one message with: goal, limits, files or folder, output you expect, and what done means. Use two or three agents at a time. Answer yourself when one agent is enough.\n\nFor code, use one task, one thread, one worktree, one pull request: launch the thread in the project of the repository with a new worktree, give it the title of the task, and tell it to read the full path of the role file in this folder first. Two tasks that touch the same files run one after the other.");
  if (a.lead && !a.instructions?.includes(LEAD_REVIEW)) s.push(LEAD_REVIEW);
  const never = [...(a.never ?? []), ...(a.instructions ? [] : team.rules ?? [])];
  if (never.length) s.push(`## Limits\n${bulletList(never)}`);
  const folders = [...new Set([...(a.folders ?? []), ...(group.folders ?? [])])].map(expand);
  if (folders.length) s.push(`## Folders\nWork here:\n${bulletList(folders.map((f) => `\`${f}\``))}\n\nAsk before you write anywhere else.`);
  if (a.memories?.length) s.push(`## What you already know\n${bulletList(a.memories)}`);
  return s.join("\n\n") + "\n";
}

const START = "<!-- t3-teamkit:start -->", END = "<!-- t3-teamkit:end -->";
/** The roster is managed: re-running refreshes it and leaves the rest of the file alone. */
export function groupMarkdown(team, group, current = "") {
  const table = group.agents.map((a) => `| ${agentTitle(a)} | \`agents/${slug(a.name)}.md\` |`).join("\n");
  const roster = team.groups.map((g) => `- **${g.name}**: ${g.agents.map((a) => agentTitle(a) + (a.lead ? " (lead)" : "")).join("; ")}`).join("\n");
  const block = `${START}\n# ${team.name} · ${group.name}\n\nEach thread in this project is one agent.\n\n| Agent | Instructions |\n|---|---|\n${table}\n\n1. Your name is in your first message or in the thread title.\n2. Read only your own instructions file, then follow it. Do not read the others.\n3. Open skills and docs only when the task needs them.\n\n## The whole team\n\n${roster}\n${END}`;
  if (current.includes(START) && current.includes(END))
    return current.slice(0, current.indexOf(START)) + block + current.slice(current.indexOf(END) + END.length);
  return current.trim() ? `${current.trimEnd()}\n\n${block}\n` : `${block}\n`;
}
