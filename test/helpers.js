import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

export const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "teamkit-"));

/** A small OpenBot profile with the tables that OpenBot really uses. */
export function fakeOpenBot(dir) {
  const data = path.join(dir, "data"), ws = path.join(dir, "Agents");
  fs.mkdirSync(path.join(data, "profile"), { recursive: true });
  const db = new DatabaseSync(path.join(data, "openbot.db"));
  db.exec(`PRAGMA journal_mode=WAL;
    CREATE TABLE projection_agents (agent_id TEXT PRIMARY KEY, thread_id TEXT, model TEXT NOT NULL, updated_at TEXT, sort_order INTEGER NOT NULL, agent_json TEXT NOT NULL CHECK(json_valid(agent_json)), last_event_sequence INTEGER NOT NULL);
    CREATE TABLE projection_agent_memories (memory_id TEXT PRIMARY KEY, agent_id TEXT NOT NULL, text TEXT NOT NULL, normalized_text TEXT NOT NULL, origin TEXT NOT NULL, source_turn_id TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, last_event_sequence INTEGER NOT NULL, archived_at TEXT);
    CREATE TABLE projection_agent_routines (routine_id TEXT PRIMARY KEY, agent_id TEXT NOT NULL, name TEXT NOT NULL, instruction TEXT NOT NULL, active INTEGER NOT NULL, timezone TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, last_event_sequence INTEGER NOT NULL);
    CREATE TABLE projection_routine_triggers (trigger_id TEXT PRIMARY KEY, routine_id TEXT NOT NULL, schedule_json TEXT NOT NULL, next_run_at TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, last_event_sequence INTEGER NOT NULL);`);
  const agents = [
    { id: "a1", name: "Chief", title: "Runs the team", description: "You lead the team.", provider: "claude", model: "claude-opus-5-6", reasoningEffort: "high", section: "s1" },
    { id: "a2", name: "Coder", title: "Backend", description: "", provider: "codex", model: "gpt-6.3-astra", reasoningEffort: "medium", section: "s2", access: "workspace" },
    { id: "a3", name: "Coder", title: "Frontend", description: "Build screens. Key sk-abcdefghijklmnopqrstuvwx123456", provider: "mistral", model: "m-1", reasoningEffort: "medium", section: "s2" },
    { id: "a4", name: "Old", title: "", description: "x", provider: "claude", model: "claude-opus-5-6", reasoningEffort: "medium", hiddenAt: "2026-01-01T00:00:00Z" },
  ];
  agents.forEach(({ section, ...a }, i) => {
    a.workspacePath = path.join(ws, `agent-${a.id}`);
    fs.mkdirSync(path.join(a.workspacePath, ".agents/skills/openbot-data"), { recursive: true });
    fs.writeFileSync(path.join(a.workspacePath, ".agents/skills/openbot-data/SKILL.md"), "x");
    db.prepare("INSERT INTO projection_agents VALUES (?,?,?,?,?,?,?)").run(a.id, null, a.model, null, i, JSON.stringify(a), 1);
  });
  fs.writeFileSync(path.join(ws, "agent-a2/AGENTS.md"), "# Coder\nWrite tests first.\n");
  fs.mkdirSync(path.join(ws, "agent-a2/.agents/skills/bug-triage"), { recursive: true });
  fs.writeFileSync(path.join(ws, "agent-a2/.agents/skills/bug-triage/SKILL.md"), "---\nname: bug-triage\n---\n");
  db.exec(`INSERT INTO projection_agent_memories VALUES ('m1','a1','Prefers short\nanswers','x','manual',NULL,'1','1',1,NULL),('m2','a1','gone','y','manual',NULL,'1','1',1,'2026-01-01');
    INSERT INTO projection_agent_routines VALUES ('r1','a1','Morning','Summarize issues',1,'UTC','1','1',1);
    INSERT INTO projection_routine_triggers VALUES ('t1','r1','{"kind":"daily","time":"09:00"}','1','1','1',1);`);
  db.close();
  fs.writeFileSync(path.join(data, "profile/openbot-sidebar-layout-v1.json"), JSON.stringify({ version: 2, revision: 1, sections: [{ id: "s2", name: "Engineering" }, { id: "s1", name: "Leads" }], order: ["people", "s1", "s2", "unassigned"], agentAssignments: { a1: "s1", a2: "s2", a3: "s2" }, agentOrder: [] }));
  return data;
}

/** A stand-in for the t3 command that keeps its state in a JSON file. */
export function fakeT3(dir) {
  const bin = path.join(dir, "bin");
  fs.mkdirSync(bin, { recursive: true });
  fs.writeFileSync(path.join(bin, "t3"), `#!/usr/bin/env node
const fs=require("fs"),f=${JSON.stringify(path.join(dir, "t3.json"))};const d=fs.existsSync(f)?JSON.parse(fs.readFileSync(f)):{projects:{},calls:[]};const a=process.argv.slice(2);d.calls.push(a);let code=0;
const save=()=>fs.writeFileSync(f,JSON.stringify(d));
if(a[0]==="--version")console.log("t3 v0.1.18");
else if(a[0]==="project"){if(d.projects[a[2]]){console.error("An active project already exists for "+a[2]);code=1}else d.projects[a[2]]=[]}
else if(a[1]==="list")console.log(JSON.stringify(d.projects[a[3]]??[]));
else if(a[1]==="start"){const t=a[a.indexOf("--title")+1];if(process.env.T3_FAIL&&t.includes(process.env.T3_FAIL)){console.error("Thread x stopped with status failed: no login");code=1}else d.projects[a[2]].push({threadId:"id-"+t,title:t,status:"completed",runtimeMode:"auto"})}
else if(a[1]==="configure"){const t=Object.values(d.projects).flat().find(x=>x.threadId===a[2]);t.provider=a[a.indexOf("--provider")+1];t.model=a[a.indexOf("--model")+1]}
save();process.exit(code);`, { mode: 0o755 });
  return bin;
}
export const t3State = (dir) => JSON.parse(fs.readFileSync(path.join(dir, "t3.json"), "utf8"));
