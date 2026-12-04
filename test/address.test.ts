// The site's addresses (lib/address.ts): each game's own page, and the address of a game being played.

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { HOME, JOIN, SLUG, gameAt, gamePath, placeAt, setupPath } from "../lib/address";
import { GAMES } from "../lib/protocol";

describe("addresses", () => {
  it("each game has its own page, under its name", () => {
    assert.deepEqual(GAMES.map(setupPath), ["/impostor", "/werewolf"]);
    for (const kind of GAMES) assert.deepEqual(placeAt(setupPath(kind)), { page: "setup", kind });
    assert.equal(new Set(Object.values(SLUG)).size, GAMES.length, "no two games share a name");
  });

  it("a game being played is at its game's name and its code, or at its code alone", () => {
    assert.equal(gamePath("4209", "wolves"), "/werewolf/4209");
    assert.equal(gamePath("4209", null), "/4209");
    assert.deepEqual(placeAt("/werewolf/4209"), { page: "game", code: "4209", kind: "wolves" });
    assert.deepEqual(placeAt("/impostor/4209"), { page: "game", code: "4209", kind: "impostor" });
    assert.deepEqual(placeAt("/4209"), { page: "game", code: "4209", kind: null });
    assert.equal(gameAt("/werewolf/4209"), "4209");
    assert.equal(gameAt("/werewolf"), null);
  });

  it("the start page and joining with a code", () => {
    assert.deepEqual(placeAt(HOME), { page: "home" });
    assert.deepEqual(placeAt(JOIN), { page: "join" });
    assert.deepEqual(placeAt("/werewolf/"), { page: "setup", kind: "wolves" }, "a trailing slash");
  });

  it("anything else is no page", () => {
    for (const path of ["/chess", "/420", "/42099", "/abcd", "/werewolf/42", "/werewolf/4209/x", "/join/4209", "/wolves", "/4209/werewolf"])
      assert.equal(placeAt(path), null, path);
  });
});
