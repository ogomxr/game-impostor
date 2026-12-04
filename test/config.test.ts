// Production settings. The pages (Vercel project "imposter") and the game server (backend/, Vercel
// project "ominigames-server") must agree, or the live game can't connect even though every other
// test passes.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { originAllowed, originPatterns, SITES } from "../backend/src/origins";
import { GAME_SERVER_URL, SITE_URL, gameServerFor, waitForGameServer } from "../lib/config";

const root = path.resolve(__dirname, "..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");

describe("game server address built into the pages", () => {
  it("is the game server's Vercel project on Vercel, and port 8787 of the pages' own address elsewhere", () => {
    assert.equal(gameServerFor({ VERCEL: "1" }), GAME_SERVER_URL);
    assert.equal(gameServerFor({ VERCEL: "1", NEXT_PUBLIC_GAME_SERVER_URL: "" }), GAME_SERVER_URL, "left blank on Vercel");
    assert.equal(gameServerFor({}), ":8787");
    assert.equal(gameServerFor({ NEXT_PUBLIC_GAME_SERVER_URL: "" }), ":8787");
  });

  it("can be overridden, and is tidied", () => {
    const env = { VERCEL: "1", NEXT_PUBLIC_GAME_SERVER_URL: " https://other.vercel.app/ " };
    assert.equal(gameServerFor(env), "https://other.vercel.app");
    assert.equal(gameServerFor({ NEXT_PUBLIC_GAME_SERVER_URL: "http://localhost:3124" }), "http://localhost:3124");
    assert.equal(gameServerFor({ NEXT_PUBLIC_GAME_SERVER_URL: ":9000" }), ":9000");
  });

  it("refuses addresses the pages couldn't use, so the build stops", () => {
    for (const bad of ["other.vercel.app", "https://other.vercel.app/games", "wss://other.vercel.app", "https://", "8787"])
      assert.throws(() => gameServerFor({ NEXT_PUBLIC_GAME_SERVER_URL: bad }), /should look like/, bad);
    assert.throws(() => gameServerFor({ VERCEL: "1", NEXT_PUBLIC_GAME_SERVER_URL: "http://other.vercel.app" }), /https/);
  });

  it("is checked only by production builds on Vercel", async () => {
    await waitForGameServer({}, "http://127.0.0.1:9"); // not on Vercel: returns at once
    await waitForGameServer({ VERCEL_ENV: "preview" }, "http://127.0.0.1:9");
    await assert.rejects(waitForGameServer({ VERCEL_ENV: "production" }, "http://127.0.0.1:9", 0), /isn't ready/);
  });
});

describe("the game server's Vercel project (backend/)", () => {
  const vercel = JSON.parse(read("backend/vercel.json"));

  it("is at the address the pages use", () => {
    assert.match(GAME_SERVER_URL, /^https:\/\/[a-z0-9-]+\.vercel\.app$/, "a Vercel project's address");
  });

  it("sends every address to its one function, api/server.ts", () => {
    assert.deepEqual(vercel.rewrites, [{ source: "/(.*)", destination: "/api/server" }]);
    assert.equal(vercel.framework, null, "no framework: just the function");
    assert.match(read("backend/api/server.ts"), /export default server;/);
  });

  it("lets the site's pages connect", () => {
    const patterns = originPatterns(SITES); // throws, as the server would on starting, if an entry isn't a site address
    assert.ok(originAllowed(SITE_URL, patterns), `SITES should include ${SITE_URL}`);
  });

  it("has every package it uses as a dependency (Vercel installs them for the function)", () => {
    const pkg = JSON.parse(read("backend/package.json"));
    for (const name of ["hono", "@hono/node-server", "ws", "ioredis"]) assert.ok(pkg.dependencies[name], name);
  });
});
