// Wolves: the rules (lib/wolves.ts). Games played on the game server are tested in
// omini-game-backend (test/wolves.test.ts).

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  castFor,
  cleanName,
  DEFAULT_SETTINGS,
  maxWolves,
  nightSteps,
  parseWolvesSettings,
  verdict,
  winner,
  wolvesChoice,
  type Cast,
  type Role,
  type WolvesSettings,
  type WolvesView,
} from "../lib/wolves";

const NONE: Cast = { wolf: 0, seer: 0, doctor: 0, witch: 0, hunter: 0, traitor: 0, villager: 0 };
const cast = (roles: Partial<Cast>): Cast => ({ ...NONE, ...roles });

describe("Wolves rules", () => {
  it("1 wolf up to 6 players, 2 from 7, 3 from 10", () => {
    const table: [number, number][] = [
      [4, 1],
      [6, 1],
      [7, 2],
      [9, 2],
      [10, 3],
      [30, 3],
    ];
    for (const [players, max] of table) assert.equal(maxWolves(players), max, `${players} players`);
  });

  it("deals the roles in order while there are players for them, and keeps at least one villager", () => {
    assert.deepEqual(castFor(DEFAULT_SETTINGS, 4), cast({ wolf: 1, seer: 1, witch: 1, villager: 1 }));
    assert.deepEqual(castFor(DEFAULT_SETTINGS, 5), cast({ wolf: 1, seer: 1, witch: 1, hunter: 1, villager: 1 }));
    assert.deepEqual(castFor(DEFAULT_SETTINGS, 6), cast({ wolf: 1, seer: 1, witch: 1, hunter: 1, doctor: 1, villager: 1 }));
    assert.deepEqual(castFor({ ...DEFAULT_SETTINGS, wolves: 3 }, 8), cast({ wolf: 2, seer: 1, witch: 1, hunter: 1, doctor: 1, villager: 2 }));
    assert.deepEqual(
      castFor({ ...DEFAULT_SETTINGS, wolves: 2, traitor: true }, 8),
      cast({ wolf: 2, seer: 1, witch: 1, hunter: 1, doctor: 1, traitor: 1, villager: 1 }),
    );
    const plain = { ...DEFAULT_SETTINGS, seer: false, witch: false, hunter: false, doctor: false };
    assert.deepEqual(castFor(plain, 5), cast({ wolf: 1, villager: 4 }));
  });

  it("the night has a turn for each role that wakes, in order; the hunter doesn't wake", () => {
    assert.deepEqual(nightSteps(castFor(DEFAULT_SETTINGS, 6)), ["sleep", "wolves", "seer", "doctor", "witch"]);
    assert.deepEqual(nightSteps(castFor({ ...DEFAULT_SETTINGS, traitor: true }, 8)), ["sleep", "wolves", "seer", "traitor", "doctor", "witch"]);
    assert.deepEqual(nightSteps(castFor({ ...DEFAULT_SETTINGS, seer: false }, 4)), ["sleep", "wolves", "witch"]);
  });

  it("the wolves kill the one they agreed on, or else the one most chose; a tie is decided at random", () => {
    const first = () => 0;
    const last = () => 0.99;
    assert.equal(wolvesChoice([3, 3], first), 3);
    assert.equal(wolvesChoice([3, 5, 5], first), 5);
    assert.equal(wolvesChoice([3, null], first), 3);
    assert.equal(wolvesChoice([null, null], first), null);
    assert.equal(wolvesChoice([], first), null);
    assert.deepEqual([wolvesChoice([3, 5], first), wolvesChoice([3, 5], last)], [3, 5]);
  });

  it("the vote: the most votes is out, but a tie or a win for 'no one' keeps everyone in", () => {
    assert.deepEqual(verdict([2, 2, 3]), { out: 2, tie: false });
    assert.deepEqual(verdict([2, 3]), { out: null, tie: true });
    assert.deepEqual(verdict([2, null, null]), { out: null, tie: false });
    assert.deepEqual(verdict([2, null]), { out: null, tie: true });
    assert.deepEqual(verdict([]), { out: null, tie: false });
  });

  it("the village wins with no wolf left, the wolves once they're as many as everyone else", () => {
    const r = (...roles: Role[]) => roles;
    assert.equal(winner(r("seer", "villager")), "village");
    assert.equal(winner(r("wolf", "villager")), "wolves");
    assert.equal(winner(r("wolf", "villager", "doctor")), null);
    assert.equal(winner(r("wolf", "wolf", "traitor", "villager")), "wolves");
    assert.equal(winner(r("wolf", "traitor", "villager")), null, "the traitor counts with the village");
  });

  it("tidies names", () => {
    assert.equal(cleanName("  Bat   Erdene "), "Bat Erdene");
    assert.equal(cleanName("Дорж\u0000​"), "Дорж");
    assert.equal(cleanName("x".repeat(40)), "x".repeat(20));
    for (const bad of ["", "   ", null, 7, {}]) assert.equal(cleanName(bad), null, JSON.stringify(bad));
  });

  it("reads settings", () => {
    const MAYOR: WolvesSettings = { mayor: "host", wolves: 1, seer: true, witch: false, hunter: false, doctor: true, traitor: false, talk: 60 };
    assert.deepEqual(parseWolvesSettings(MAYOR), MAYOR);
    const { witch: _, ...noWitch } = MAYOR;
    const bad = [
      null,
      { ...MAYOR, mayor: "x" },
      { ...MAYOR, wolves: 4 },
      { ...MAYOR, talk: 61 },
      { ...MAYOR, doctor: 1 },
      noWitch,
      { impostors: 1, category: 0, mode: 0 },
      { mayor: "host", thieves: 1, police: true, doctor: true, accomplice: true, talk: 60 }, // Thieves & Police's, from before
    ];
    for (const b of bad) assert.equal(parseWolvesSettings(b), null, JSON.stringify(b));
  });
});
