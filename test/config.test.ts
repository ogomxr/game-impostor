// Production settings. The pages (Vercel), the game server (Render, from render.yaml) and
// package.json must agree, or the live game can't connect even though every other test passes.

import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { GAME_SERVER_URL, SITE_URL, gameServerFor } from "../lib/config";
import { originPatterns } from "../server/rooms";

const root = path.resolve(__dirname, "..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");

// What the game server loads: the repo's files (relative to the root) and the packages they import.
function serverImports() {
  const files = new Set<string>();
  const packages = new Set<string>(["tsx"]); // runs server.ts
  const resolve = (base: string) =>
    [".ts", ".tsx", "/index.ts"].map((ext) => base + ext).find(existsSync) ?? assert.fail(`can't find ${base}`);
  const visit = (file: string) => {
    const name = path.relative(root, file);
    if (files.has(name)) return;
    files.add(name);
    for (const [, spec] of readFileSync(file, "utf8").matchAll(/(?:from|import\s*\(?)\s*["']([^"']+)["']/g)) {
      if (spec.startsWith(".")) visit(resolve(path.resolve(path.dirname(file), spec)));
      else if (spec.startsWith("@/")) visit(resolve(path.join(root, spec.slice(2))));
      else if (!spec.startsWith("node:")) packages.add(spec.split("/").slice(0, spec.startsWith("@") ? 2 : 1).join("/"));
    }
  };
  visit(path.join(root, "server.ts"));
  return { files, packages };
}

describe("game server address built into the pages", () => {
  it("is the Render server on Vercel, and the pages' own address elsewhere", () => {
    assert.equal(gameServerFor({ VERCEL: "1" }), GAME_SERVER_URL);
    assert.equal(gameServerFor({ VERCEL: "1", NEXT_PUBLIC_GAME_SERVER_URL: "" }), GAME_SERVER_URL, "left blank on Vercel");
    assert.equal(gameServerFor({}), "");
    assert.equal(gameServerFor({ NEXT_PUBLIC_GAME_SERVER_URL: "" }), "");
  });

  it("can be overridden, and is tidied", () => {
    const env = { VERCEL: "1", NEXT_PUBLIC_GAME_SERVER_URL: " https://other.onrender.com/ " };
    assert.equal(gameServerFor(env), "https://other.onrender.com");
    assert.equal(gameServerFor({ NEXT_PUBLIC_GAME_SERVER_URL: "http://localhost:3124" }), "http://localhost:3124");
  });

  it("refuses addresses the pages couldn't use, so the build stops", () => {
    for (const bad of ["other.onrender.com", "https://other.onrender.com/socket.io", "wss://other.onrender.com", "https://"])
      assert.throws(() => gameServerFor({ NEXT_PUBLIC_GAME_SERVER_URL: bad }), /should look like/, bad);
    assert.throws(() => gameServerFor({ VERCEL: "1", NEXT_PUBLIC_GAME_SERVER_URL: "http://other.onrender.com" }), /https/);
  });
});

describe("render.yaml", () => {
  const yaml = read("render.yaml");
  const field = (name: string) => yaml.match(new RegExp(`^\\s*-?\\s*${name}:\\s*(\\S+)`, "m"))?.[1];

  it("makes the server at the address the pages use", () => {
    assert.equal(GAME_SERVER_URL, `https://${field("name")}.onrender.com`, "the service name gives the onrender.com address");
  });

  it("lets the site's pages connect", () => {
    const origins = yaml.match(/key:\s*ALLOWED_ORIGINS[^\n]*\n\s*value:\s*(\S+)/)?.[1]?.split(",") ?? [];
    assert.ok(origins.includes(SITE_URL), `ALLOWED_ORIGINS should include ${SITE_URL}, has ${origins.join(", ")}`);
    originPatterns(origins); // throws, as the server would on starting, if an entry isn't a site address
  });

  it("redeploys the server whenever something it loads changes", () => {
    const block = yaml.match(/buildFilter:[ \t]*\n[ \t]*paths:[ \t]*\n((?:[ \t]*-[ \t]*\S+[ \t]*\n)+)/)?.[1] ?? "";
    const paths = [...block.matchAll(/-[ \t]*(\S+)/g)].map((m) => m[1]);
    const covered = (file: string) => paths.some((p) => (p.endsWith("/**") ? file.startsWith(p.slice(0, -2)) : file === p));
    const { files } = serverImports();
    assert.ok(files.has("server/rooms.ts"), "found the server's files");
    for (const file of [...files, "package.json", "package-lock.json"])
      assert.ok(covered(file), `the game server loads ${file}, so render.yaml's buildFilter paths should include it`);
  });

  it("runs the game server alone, with a health check it answers", () => {
    assert.match(yaml, /startCommand:\s*npm run start:server\s/);
    assert.match(read("package.json"), /"start:server":\s*"[^"]*SOCKET_ONLY=1[^"]*server\.ts"/);
    assert.equal(field("healthCheckPath"), "/healthz");
    assert.match(read("server.ts"), /"\/healthz"/);
  });
});

describe("game server dependencies", () => {
  // Render installs with "npm ci --omit=dev": anything the server imports must be a dependency.
  it("are all installed without dev dependencies", () => {
    const pkg = JSON.parse(read("package.json"));
    const { packages } = serverImports();
    assert.ok(packages.has("socket.io"), "found the server's imports");
    for (const name of packages) assert.ok(pkg.dependencies[name], `${name} is used by the game server, so it must be in dependencies`);
  });
});
