// Production settings. The pages (Vercel project omini-game-web) and the game server (its own repo and
// Vercel project, omini-game-backend) must agree, or the live game can't connect even though every
// other test passes. The game server's own settings are tested in its repo.

import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { GAME_SERVER_URL, gameServerFor, waitForGameServer } from "../lib/config";

const root = path.resolve(__dirname, "..");
// Where omini-game-backend is checked out: next to this repo (CI clones it there too).
const backend = path.resolve(root, process.env.GAME_SERVER_DIR ?? "../omini-game-backend");

describe("game server address built into the pages", () => {
  it("is a Vercel project's address", () => {
    assert.match(GAME_SERVER_URL, /^https:\/\/[a-z0-9-]+\.vercel\.app$/);
  });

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

describe("the files shared with the game server", () => {
  // CI always has the game server; on a computer without it next to this repo, this is skipped.
  const skip = !process.env.CI && !existsSync(backend) ? `no omini-game-backend at ${backend}` : false;

  it("are the same in omini-game-backend's shared/ as in lib/", { skip }, () => {
    for (const file of ["protocol.ts", "engine.ts", "wolves.ts", "words.ts"]) {
      const ours = readFileSync(path.join(root, "lib", file), "utf8");
      const theirs = readFileSync(path.join(backend, "shared", file), "utf8");
      assert.ok(ours === theirs, `lib/${file} differs from omini-game-backend's shared/${file}: run npm run sync-shared there, and push it first`);
    }
  });
});
