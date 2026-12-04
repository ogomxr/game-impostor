// npm run dev: the pages (Next.js, on PORT, default 3000) and the game server (backend/, on port
// 8787) together. Ctrl+C stops both. Phones on the same Wi-Fi can open the addresses printed below.

import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { networkInterfaces } from "node:os";

const port = process.env.PORT || "3000";
if (!existsSync("backend/node_modules")) {
  console.log("> Installing the game server's packages (backend/)…");
  if (spawnSync("npm", ["ci", "--prefix", "backend"], { stdio: "inherit" }).status !== 0) process.exit(1);
}

const children = [
  spawn("npx", ["next", "dev", "--hostname", "0.0.0.0", "--port", port], { stdio: "inherit" }),
  spawn("npm", ["--prefix", "backend", "run", "dev"], { stdio: "inherit" }),
];
let stopping = false;
const stop = (code = 0) => {
  if (stopping) return;
  stopping = true;
  for (const c of children) if (c.exitCode === null) c.kill("SIGINT");
  setTimeout(() => process.exit(code), 3000).unref();
};
for (const c of children) c.on("exit", (code) => stop(code ?? 0));
process.on("SIGINT", () => stop());
process.on("SIGTERM", () => stop());

for (const list of Object.values(networkInterfaces()))
  for (const a of list ?? []) if (a.family === "IPv4" && !a.internal) console.log(`> On your Wi-Fi: http://${a.address}:${port}`);
