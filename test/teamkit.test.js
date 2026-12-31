import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { checkup, fixSettings, newThreadsHaveFullAccess } from "../src/doctor.js";
import { PROVIDERS, resolveModel, routeModels } from "../src/models.js";
import { applyTheme } from "../src/names.js";
import { readOpenBot, toTeam } from "../src/openbot.js";
import { agentMarkdown, agentTitle, allAgents, groupMarkdown, validate } from "../src/team.js";
import { redact, slug } from "../src/util.js";
import { fakeOpenBot, fakeT3, t3State, tmp } from "./helpers.js";

const CLI = path.join(import.meta.dirname ?? path.dirname(new URL(import.meta.url).pathname), "../bin/cli.js");
const template = (id) => JSON.parse(fs.readFileSync(new URL(`../templates/${id}.json`, import.meta.url)));
const IDS = fs.readdirSync(new URL("../templates/", import.meta.url)).map((f) => f.replace(".json", ""));
const cli = (args, env = {}, cwd) => spawnSync(process.execPath, [CLI, ...args], { encoding: "utf8", cwd, env: { ...process.env, ...env } });

test("every template is valid with every mix of providers and names", () => {
  const all = Object.keys(PROVIDERS);
  const mixes = [[all[0]], [all[1]], [all[2]], [all[0], all[1]], [all[1], all[2]], [all[0], all[2]], all];
  for (const id of IDS) for (const mix of mixes) for (const theme of ["roles", "animals", "space"]) {
    const team = applyTheme({ ...template(id), name: id, root: "/home/me/teams/x" }, theme);
    const { independentReview } = routeModels(team, mix);
    assert.deepEqual(validate(team), [], `${id} ${mix} ${theme}`);
    const reviews = allAgents(team).some(({ agent }) => agent.kind === "review");
    assert.equal(independentReview, !reviews || mix.length > 1, `${id} ${mix}: review must be independent`);
    assert.equal(allAgents(team).filter(({ agent }) => agent.lead).length, 1);
  }
});

test("validation explains problems in plain words", () => {
  const text = validate({ name: "x", root: "/", groups: [{ name: "A", icon: "nope", agents: [{ name: "B" }, { name: "b", mission: "m", model: "claude:strong" }] }] }).join("\n");
  for (const part of ["folder of its own", 'Icon "nope"', 'needs a "mission"', "not known", "repeated"]) assert.match(text, new RegExp(part));
  assert.equal(validate(null).length, 1);
});

test("the roster refreshes and keeps your own text", () => {
  const team = { ...template("lean"), name: "T" };
  const first = groupMarkdown(team, team.groups[0]);
  const edited = `My notes\n\n${first}\nMore notes\n`;
  team.groups[0].agents.push({ name: "Extra", role: "new" });
  const second = groupMarkdown(team, team.groups[0], edited);
  assert.match(second, /^My notes/); assert.match(second, /More notes/); assert.match(second, /Extra · new/);
  assert.equal(second.match(/teamkit:start/g).length, 1);
});

test("apply creates once, keeps edits, and only retries what failed", () => {
  const dir = tmp(), bin = fakeT3(dir), root = path.join(dir, "home/teams/demo");
  const env = { PATH: `${bin}${path.delimiter}${process.env.PATH}`, HOME: path.join(dir, "home") };
  fs.mkdirSync(path.join(dir, "code"));
  const args = ["create", "--template", "lean", "--providers", "claude,codex", "--root", root, "--folder", path.join(dir, "code"), "--yes"];
  const broken = cli(args, { ...env, T3_FAIL: "QA" });
  assert.equal(broken.status, 1, broken.stdout + broken.stderr); assert.match(broken.stdout, /no login/);
  const agentFile = path.join(root, "build/agents/builder.md");
  fs.appendFileSync(agentFile, "\nMy rule.\n");
  const again = cli(args, env);
  assert.equal(again.status, 0, again.stdout + again.stderr);
  assert.match(again.stdout, /1 created, 3 kept/);
  assert.match(fs.readFileSync(agentFile, "utf8"), /My rule/);
  const s = t3State(dir);
  const started = s.calls.filter((a) => a[1] === "start");
  assert.equal(started.length, 5);
  assert.ok(s.calls.find((a) => a[1] === "add").includes(path.join(dir, "code")));
  assert.ok(started.find((a) => a.join(" ").includes("Builder")).includes("codex"));
  assert.ok(started.find((a) => a.join(" ").includes("QA")).includes("claudeAgent"));
  const shared = JSON.parse(cli(["export", root], env).stdout);
  assert.match(shared.groups[0].agents.find((a) => a.name === "Builder").instructions, /My rule/);
  assert.equal(shared.groups[0].agents.find((a) => a.name === "QA").instructions, undefined);
  assert.ok(shared.root.startsWith("~"));
});

test("switch moves only the agents of a paused plan, and brings them home", () => {
  const dir = tmp(), bin = fakeT3(dir), root = path.join(dir, "home/teams/demo");
  const env = { PATH: `${bin}${path.delimiter}${process.env.PATH}`, HOME: path.join(dir, "home") };
  cli(["create", "--template", "lean", "--providers", "claude,codex", "--root", root, "--yes"], env);
  const start = JSON.parse(fs.readFileSync(path.join(root, "team.json"))).groups[0].agents.map((a) => a.model);
  const r = cli(["switch", root, "--to", "codex", "--yes"], env);
  assert.equal(r.status, 0, r.stdout + r.stderr); assert.match(r.stdout, /3 moved/);
  assert.ok(Object.values(t3State(dir).projects)[0].filter((t) => t.provider === "codex").length === 3);
  assert.equal(JSON.parse(cli(["export", root], env).stdout).groups[0].agents[0].model, "claude:strong");
  assert.match(cli(["switch", root, "--to", "claude,codex", "--yes"], env).stdout, /3 moved/);
  const end = JSON.parse(fs.readFileSync(path.join(root, "team.json"))).groups[0].agents;
  assert.deepEqual(end.map((a) => a.model), start); assert.ok(end.every((a) => !a.homeModel));
  assert.match(cli(["switch", root, "--to", "claude,codex", "--yes"], env).stdout, /already runs/);
});

test("dry run changes nothing, and no question is skipped without --yes", () => {
  const dir = tmp(), root = path.join(dir, "a/b/c");
  assert.equal(cli(["create", "--template", "full", "--providers", "claude", "--root", root, "--dry-run"]).status, 0);
  assert.equal(cli(["create", "--template", "full", "--providers", "claude", "--root", root]).status, 1);
  assert.equal(fs.existsSync(root), false);
});

test("OpenBot agents move with groups, models, skills, routines and no secrets", async () => {
  const dir = tmp(), data = fakeOpenBot(dir), out = path.join(dir, "out");
  const before = fs.readFileSync(path.join(data, "openbot.db"));
  const agents = await readOpenBot(data);
  assert.deepEqual(agents.map((a) => a.name), ["Chief", "Coder", "Coder"]);
  const { team, notes } = toTeam(agents, { name: "Mine", root: "~/T3 Teams/mine", out });
  assert.deepEqual(team.groups.map((g) => g.name), ["Leads", "Engineering"]);
  assert.deepEqual(validate(team), []);
  const [chief] = team.groups[0].agents, [coder, second] = team.groups[1].agents;
  assert.deepEqual(resolveModel(chief.model), { instance: "claudeAgent", model: "claude-opus-5-6", options: { effort: "high" } });
  assert.equal(chief.memories, undefined);
  assert.equal(chief.routines[0].schedule.kind, "daily");
  assert.match(coder.instructions, /Write tests first/);
  assert.deepEqual(coder.skills, [path.join("skills", "bug-triage")]);
  assert.equal(second.name, "Coder 2"); assert.equal(second.model, "claude:balanced");
  assert.match(second.instructions, /\[REDACTED\]/);
  assert.ok(fs.existsSync(path.join(out, "skills/bug-triage/SKILL.md")));
  assert.match(notes.join("\n"), /mistral has no match/); assert.match(notes.join("\n"), /limited to its workspace/);
  assert.deepEqual(toTeam(agents, { name: "M", root: "~/a/b", out: tmp(), withMemories: true }).team.groups[0].agents[0].memories, ["Prefers short answers"]);
  assert.ok(before.equals(fs.readFileSync(path.join(data, "openbot.db"))), "OpenBot must not change");
});

test("openbot dry run writes nothing", () => {
  const dir = tmp(), data = fakeOpenBot(dir), cwd = tmp();
  const r = cli(["openbot", "--dry-run"], { OPENBOT_DATA: data, HOME: dir }, cwd);
  assert.equal(r.status, 0, r.stdout + r.stderr); assert.match(r.stdout, /Nothing was changed/);
  assert.deepEqual(fs.readdirSync(cwd), []);
});

test("openbot command goes from export to T3 Code", () => {
  const dir = tmp(), data = fakeOpenBot(dir), bin = fakeT3(dir), root = path.join(dir, "h/teams/ob");
  const r = cli(["openbot", "--yes", "--out", path.join(dir, "out"), "--root", root], { OPENBOT_DATA: data, HOME: path.join(dir, "h"), PATH: `${bin}${path.delimiter}${process.env.PATH}` });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.equal(Object.keys(t3State(dir).projects).length, 2);
  for (const d of [".claude", ".agents"]) assert.ok(fs.existsSync(path.join(root, "engineering", d, "skills/bug-triage/SKILL.md")));
  assert.match(fs.readFileSync(path.join(root, "leads/ROUTINES.md"), "utf8"), /09:00/);
});

for (const json of ["null", "[]", "1", '"x"']) test(`doctor reports settings.json containing ${json}`, async (t) => {
  const dir = tmp(), bin = fakeT3(dir), env = process.env;
  t.after(() => { process.env = env; });
  process.env = { ...env, PATH: `${bin}${path.delimiter}${env.PATH}`, T3CODE_HOME: dir };
  fs.mkdirSync(path.join(dir, "userdata"));
  fs.writeFileSync(path.join(dir, "userdata/settings.json"), json);
  const item = (await checkup()).find((s) => s.label === "T3 Code settings");
  assert.equal(item?.state, "bad");
  assert.match(item.detail, /must be a JSON object/);
});

for (const json of ["null", "[]", "1", '"x"']) test(`doctor --fix refuses settings.json containing ${json} without writing`, (t) => {
  const dir = tmp(), env = process.env, userdata = path.join(dir, "userdata");
  t.after(() => { process.env = env; });
  process.env = { ...env, T3CODE_HOME: dir };
  const file = path.join(userdata, "settings.json"), bytes = Buffer.from(json);
  fs.mkdirSync(userdata);
  fs.writeFileSync(file, bytes);
  assert.throws(() => fixSettings(["defaultRuntimeMode"]), /settings\.json must be a JSON object/);
  assert.deepEqual(fs.readFileSync(file), bytes);
  assert.deepEqual(fs.readdirSync(userdata), ["settings.json"]);
});

test("malformed settings identify the file without exposing or changing its contents", (t) => {
  const dir = tmp(), env = process.env, userdata = path.join(dir, "userdata");
  t.after(() => { process.env = env; });
  process.env = { ...env, T3CODE_HOME: dir };
  fs.mkdirSync(userdata);
  const file = path.join(userdata, "settings.json"), raw = "private-value{";
  fs.writeFileSync(file, raw);
  assert.throws(() => fixSettings(["defaultRuntimeMode"]), (error) => {
    assert.ok(error.message.includes(file));
    assert.match(error.message, /not valid JSON/);
    assert.doesNotMatch(error.message, /private-value/);
    return true;
  });
  assert.equal(fs.readFileSync(file, "utf8"), raw);
  assert.deepEqual(fs.readdirSync(userdata), ["settings.json"]);
});

test("doctor --fix changes only the chosen keys and keeps a backup", () => {
  const dir = tmp(); process.env.T3CODE_HOME = dir;
  fs.mkdirSync(path.join(dir, "userdata"));
  const file = path.join(dir, "userdata/settings.json");
  fs.writeFileSync(file, '{"mine":1,"defaultRuntimeMode":"full-access"}');
  const backup = fixSettings(["defaultRuntimeMode", "sidebarAutoSettleAfterDays"]);
  assert.deepEqual(JSON.parse(fs.readFileSync(file)), { mine: 1, defaultRuntimeMode: "auto", sidebarAutoSettleAfterDays: null });
  assert.match(fs.readFileSync(backup, "utf8"), /full-access/);
  delete process.env.T3CODE_HOME;
});

test("reviewers check the original request, and the lead passes it on", () => {
  for (const id of IDS) {
    const team = template(id);
    for (const { group, agent } of team.groups.flatMap((group) => group.agents.map((agent) => ({ group, agent })))) {
      const text = agentMarkdown(team, group, agent);
      assert.equal(text.includes("## Check the request first"), agent.kind === "review", `${id}/${agent.name}`);
      assert.equal(text.includes("original request word for word"), Boolean(agent.lead), `${id}/${agent.name}`);
      if (agent.lead) assert.equal(agentMarkdown(team, group, { ...agent, instructions: text }).split("## How you delegate").length, 2);
    }
  }
});

test("custom reviewers and existing leads get review instructions exactly once", () => {
  const team = template("lean"), group = team.groups[0];
  const agent = { name: "QA", kind: "review", lead: true, instructions: "## How you delegate\nKeep this rule." };
  for (let pass = 0; pass < 2; pass++) {
    agent.instructions = agentMarkdown(team, group, agent);
    for (const phrase of ["Keep this rule.", "## How you delegate", "## Check the request first", "original request word for word"]) {
      assert.equal(agent.instructions.split(phrase).length, 2, phrase);
    }
  }
});

test("full access is reported before any agent is created", (t) => {
  const dir = tmp(), bin = fakeT3(dir), old = process.env.T3CODE_HOME;
  t.after(() => { if (old === undefined) delete process.env.T3CODE_HOME; else process.env.T3CODE_HOME = old; });
  process.env.T3CODE_HOME = dir;
  fs.mkdirSync(path.join(dir, "userdata"));
  const file = path.join(dir, "userdata/settings.json");
  assert.equal(newThreadsHaveFullAccess(), true);
  for (const [json, full] of [["{}", true], ["{", true], ["[]", true], ['{"defaultRuntimeMode":"full-access"}', true], ['{"defaultRuntimeMode":"auto"}', false]]) {
    fs.writeFileSync(file, json);
    assert.equal(newThreadsHaveFullAccess(), full, json);
  }
  const env = { PATH: `${bin}${path.delimiter}${process.env.PATH}`, HOME: path.join(dir, "home"), T3CODE_HOME: dir };
  const args = (name) => ["create", "--template", "lean", "--providers", "claude", "--root", path.join(dir, name), "--yes"];
  assert.doesNotMatch(cli(args("safe"), env).stdout, /Full access/);
  fs.writeFileSync(file, "{}");
  const out = cli(args("open"), env).stdout;
  assert.ok(out.indexOf("Full access") > 0 && out.indexOf("Full access") < out.indexOf("Files written"), out);
  assert.equal(fs.readFileSync(file, "utf8"), "{}");
});

test("small helpers", () => {
  assert.equal(slug("Engajamento & Conteúdo"), "engajamento-conteudo");
  assert.equal(slug("開発"), "開発");
  assert.equal(redact("k ghp_abcdefghijklmnopqrstuvwxyz0123456789 z"), "k [REDACTED] z");
  assert.equal(agentTitle({ emoji: "🦉", name: "QA", role: "tests" }), "🦉 QA · tests");
});
