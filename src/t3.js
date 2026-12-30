import path from "node:path";
import { home, run } from "./util.js";

export const settingsFile = () => path.join(process.env.T3CODE_HOME ?? path.join(home(), ".t3"), "userdata", "settings.json");
const lastLine = (s) => s.split("\n").filter(Boolean).at(-1)?.replace(/^.*stopped with status failed: /, "") ?? "unknown error";

export async function addProject(dir, title, folders) {
  const r = await run("t3", ["project", "add", dir, "--title", title, ...folders.flatMap((f) => ["--track", f])]);
  if (r.code === 0) return { ok: true, created: true };
  if (/already exists/.test(r.err)) return { ok: true, created: false };
  return { ok: false, error: lastLine(r.err) };
}
export async function listThreads(dir) {
  const r = await run("t3", ["thread", "list", "--project", dir, "--json"], { timeout: 30_000 });
  if (r.code !== 0) return { ok: false, error: lastLine(r.err) };
  const data = JSON.parse(r.out || "[]");
  return { ok: true, threads: Array.isArray(data) ? data : (data.threads ?? []) };
}
export async function startThread(dir, { title, message, model }) {
  const options = Object.entries(model.options ?? {}).flatMap(([k, v]) => ["--option", `${k}=${v}`]);
  const r = await run("t3", ["thread", "start", dir, message, "--title", title, "--provider", model.instance, "--model", model.model, ...options, "--wait"]);
  return r.code === 0 ? { ok: true } : { ok: false, error: lastLine(r.err) };
}
export async function configureThread(id, model) {
  const options = Object.entries(model.options ?? {}).flatMap(([k, v]) => ["--option", `${k}=${v}`]);
  const r = await run("t3", ["thread", "configure", id, "--provider", model.instance, "--model", model.model, ...options], { timeout: 30_000 });
  return r.code === 0 ? { ok: true } : { ok: false, error: lastLine(r.err) };
}
export async function version() {
  const r = await run("t3", ["--version"], { timeout: 30_000 });
  return r.code === 0 ? (r.out.match(/\d+\.\d+\.\d+\S*/)?.[0] ?? r.out) : null;
}
