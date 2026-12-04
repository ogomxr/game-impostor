// npm run dev: the pages (Next.js, on PORT, default 3000) and the game server (omini-game-backend,
// next to this repo, on port 8787) together. Ctrl+C stops both. Phones on the same Wi-Fi can open the
// addresses printed below.
//   GAME_SERVER_DIR   where omini-game-backend is (default ../omini-game-backend)

import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { networkInterfaces } from "node:os";
import path from "node:path";

const port = process.env.PORT || "3000";
const backend = path.resolve(process.env.GAME_SERVER_DIR ?? "../omini-game-backend");

const children = [spawn("npx", ["next", "dev", "--hostname", "0.0.0.0", "--port", port], { stdio: "inherit" })];
if (existsSync(path.join(backend, "package.json"))) {
  if (!existsSync(path.join(backend, "node_modules"))) {
    console.log(`> Installing the game server's packages (${backend})…`);
    if (spawnSync("npm", ["ci", "--prefix", backend], { stdio: "inherit" }).status !== 0) process.exit(1);
  }
  children.push(spawn("npm", ["--prefix", backend, "run", "dev"], { stdio: "inherit" }));
} else {
  console.log(`> No game server at ${backend}: only the pages run, and games can't start.`);
  console.log("> Clone it next to this repo: git clone git@github.com:ogomxr/omini-game-backend.git ../omini-game-backend");
}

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
