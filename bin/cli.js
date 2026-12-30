#!/usr/bin/env node
import { main } from "../src/cli.js";
const [major, minor] = process.versions.node.split(".").map(Number);
if (major < 20 || (major === 20 && minor < 12)) {
  console.error(`t3-teamkit needs Node 20.12 or newer. You have ${process.versions.node}.`);
  process.exit(1);
}
process.removeAllListeners("warning");
process.on("warning", (w) => { if (w.name !== "ExperimentalWarning") console.warn(w.message); });
const finish = (code) => process.stdout.write("", () => process.exit(code));
main(process.argv.slice(2)).then((code) => finish(code ?? 0), (e) => { console.error(`\nError: ${e.message}`); finish(1); });
