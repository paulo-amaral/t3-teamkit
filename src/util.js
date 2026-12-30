import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export const home = () => os.homedir();
export const expand = (p) => path.resolve(String(p).trim().replace(/^~(?=$|[\\/])/, home()));
export const tilde = (p) => (p === home() || p.startsWith(home() + path.sep) ? "~" + p.slice(home().length) : p);
export const isDir = (p) => { try { return fs.statSync(p).isDirectory(); } catch { return false; } };
export const readJson = (p) => JSON.parse(fs.readFileSync(p, "utf8"));

export function slug(text) {
  return String(text).normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "") || "unnamed";
}

export function writeFile(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
}
/** Creates only. Never overwrites something you may have edited. */
export function writeNew(file, text) {
  if (fs.existsSync(file)) return false;
  writeFile(file, text);
  return true;
}

export function envPath() {
  const extra = [path.join(home(), ".local/bin"), "/opt/homebrew/bin", "/usr/local/bin"];
  return { ...process.env, PATH: [process.env.PATH, ...extra].filter(Boolean).join(path.delimiter) };
}
export function has(command) {
  const r = spawnSync(process.platform === "win32" ? "where" : "which", [command], { env: envPath(), encoding: "utf8" });
  return r.status === 0;
}
export function run(command, args, { timeout = 600_000 } = {}) {
  return new Promise((resolve) => {
    const child = spawn(command, args, { env: envPath(), stdio: ["ignore", "pipe", "pipe"], timeout, shell: false });
    let out = "", err = "";
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (err += d));
    child.on("error", (e) => resolve({ code: 127, out, err: e.message }));
    child.on("close", (code) => resolve({ code: code ?? 1, out: out.trim(), err: (err || out).trim() }));
  });
}

const SECRETS = [/\bsk-[A-Za-z0-9_-]{20,}/, /\bgh[pousr]_[A-Za-z0-9]{30,}/, /\bgithub_pat_[A-Za-z0-9_]{30,}/, /\bAKIA[0-9A-Z]{16}\b/, /\bAIza[0-9A-Za-z_-]{30,}/, /\bxox[abprs]-[A-Za-z0-9-]{10,}/, /-----BEGIN [A-Z ]*PRIVATE KEY-----/, /\beyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{10,}/];
export const looksSecret = (text) => SECRETS.some((re) => re.test(text));
export const redact = (text) => SECRETS.reduce((t, re) => t.replace(new RegExp(re.source, "g"), "[REDACTED]"), text);
