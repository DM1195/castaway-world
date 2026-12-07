// npm run demo [-- <story day>]: a demo world on http://localhost:3005 on any system: fake projects, kept in
// memory, no passcode. Deleting, settings and API keys are switched off in demo mode.
import { spawn } from "node:child_process";
import { createRequire } from "node:module";

const day = process.argv[2];
if (day !== undefined && !/^\d{1,3}$/.test(day)) {
  console.error("Usage: npm run demo -- <story day, 1 to 181>");
  process.exit(1);
}
const next = createRequire(import.meta.url).resolve("next/dist/bin/next");
const env = { ...process.env, DEMO_MODE: "1", ...(day ? { DEMO_DAY: day } : {}) };
const child = spawn(process.execPath, [next, "dev", "-p", "3005"], { stdio: "inherit", env });
child.on("exit", (code) => process.exit(code ?? 0));
