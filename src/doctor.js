import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import { PROVIDERS } from "./models.js";
import * as t3 from "./t3.js";
import { envPath, has, run, tilde } from "./util.js";

// Settings that suit long-lived, named agents. Key, wanted value, value when the key is absent, why.
export const SETTINGS = [
  { key: "defaultRuntimeMode", want: "auto", absent: "full-access", good: (v) => v !== "full-access", label: "Permissions: Auto instead of Full access", why: "New agents stop having unrestricted access to your computer." },
  { key: "sidebarAutoSettleAfterDays", want: null, absent: 7, good: (v) => v === null, label: "Keep agents in the sidebar", why: "By default T3 Code moves a quiet thread to Settled after some days. Your agents would disappear." },
  { key: "keepAwakeWhileAgentsWork", want: true, absent: true, good: (v) => v === true, label: "Keep the computer awake while agents work", why: "Sleep pauses every agent." },
  { key: "continueThreadsAfterServerUpdate", want: true, absent: true, good: (v) => v === true, label: "Continue threads after a restart", why: "An update in the middle of a task does not lose it." },
  { key: "requireConnectDeviceApproval", want: true, absent: false, good: (v) => v === true, label: "Approve new devices", why: "A new phone or browser needs a code from you, even with your password." },
];

const isJsonObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const settingsObjectError = (file) => `${tilde(file)} must be a JSON object.`;

export async function checkup() {
  const out = [];
  const add = (state, label, detail, extra = {}) => out.push({ state, label, detail, ...extra });
  const node = process.versions.node;
  add("ok", "Node.js", node);
  add(has("git") ? "ok" : "bad", "Git", has("git") ? "found" : "Install Git first.");
  const v = has("t3") ? await t3.version() : null;
  if (!v) add("bad", "t3 command", "Not found. In the app: Settings > About > t3 command > Install.");
  else {
    add("ok", "t3 command", v);
    const probe = await run("t3", ["thread", "list", "--project", os.homedir(), "--json"], { timeout: 30_000 });
    const down = probe.code !== 0 && /not running|no running|could not (reach|connect)|ECONNREFUSED|start (t3|the)/i.test(probe.err);
    add(down ? "bad" : "ok", "T3 Code server", down ? "Not running. Open T3 Code and try again." : "running");
  }
  const found = Object.values(PROVIDERS).filter((p) => p.commands.some(has));
  add(found.length > 1 ? "ok" : "warn", "Providers", found.length ? `${found.map((p) => p.label).join(", ")}${found.length === 1 ? ". A second one gives you independent review." : ""}` : "None found on PATH. T3 Code may still manage its own: check Settings > Providers.");
  if (!has("gh")) add("warn", "GitHub CLI", "Not found. Agents need it for pull requests.");
  else add(spawnSync("gh", ["auth", "status"], { env: envPath() }).status === 0 ? "ok" : "warn", "GitHub CLI", spawnSync("gh", ["auth", "status"], { env: envPath() }).status === 0 ? "signed in" : "Run: gh auth login");
  const free = os.freemem() / 2 ** 30, total = os.totalmem() / 2 ** 30;
  add(total < 15 ? "warn" : "ok", "Memory", `${total.toFixed(0)} GB. Run ${total < 15 ? "one or two" : total < 40 ? "two or three" : "four to six"} agents at a time.`);
  if (process.platform === "darwin") {
    const p = spawnSync("pmset", ["-g", "custom"], { encoding: "utf8" }).stdout ?? "";
    const sleep = p.split("AC Power")[1]?.match(/^\s*sleep\s+(\d+)/m)?.[1];
    if (sleep !== undefined) add(sleep === "0" ? "ok" : "warn", "Sleep on power", sleep === "0" ? "never" : `after ${sleep} min, then your phone cannot reach it. Fix: sudo pmset -c sleep 0`);
  }
  let settings = {};
  const file = t3.settingsFile();
  if (fs.existsSync(file)) {
    try { settings = JSON.parse(fs.readFileSync(file, "utf8")); } catch { add("bad", "T3 Code settings", `${tilde(file)} is not valid JSON.`); return out; }
    if (!isJsonObject(settings)) { add("bad", "T3 Code settings", settingsObjectError(file)); return out; }
  }
  for (const s of SETTINGS) {
    const value = s.key in settings ? settings[s.key] : s.absent;
    add(s.good(value) ? "ok" : "warn", s.label, s.good(value) ? "on" : s.why, { fix: s.good(value) ? null : s.key });
  }
  return out;
}

/** Would a new T3 Code thread start with Full access? Settings we cannot read count as yes. */
export function newThreadsHaveFullAccess() {
  const setting = SETTINGS.find((s) => s.key === "defaultRuntimeMode");
  try {
    const file = t3.settingsFile();
    const settings = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {};
    return !isJsonObject(settings) || !setting.good(settings[setting.key] ?? setting.absent);
  } catch { return true; }
}

/** Changes only the keys you picked, after a backup. T3 Code reads the file again by itself. */
export function fixSettings(keys) {
  const file = t3.settingsFile();
  let current = {};
  if (fs.existsSync(file)) {
    const raw = fs.readFileSync(file, "utf8");
    try { current = JSON.parse(raw); }
    catch { throw new Error(`${tilde(file)} is not valid JSON. Fix the file and try again.`); }
  }
  if (!isJsonObject(current)) throw new Error(settingsObjectError(file));
  let backup = null;
  if (fs.existsSync(file)) { backup = `${file}.teamkit-${new Date().toISOString().replace(/[:.]/g, "-")}.bak`; fs.copyFileSync(file, backup); }
  for (const s of SETTINGS) if (keys.includes(s.key)) current[s.key] = s.want;
  fs.mkdirSync(file.replace(/[\\/][^\\/]+$/, ""), { recursive: true });
  const tmp = `${file}.teamkit.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(current, null, 2) + "\n", { mode: 0o600 });
  fs.renameSync(tmp, file);
  return backup;
}
