// Werewolf's rules: the animated rules' scenes and captions (lib/explainer.ts, lib/i18n-rules.ts),
// and what each role does.

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { SCENES, VILLAGE, playlist, roleAt, score } from "../lib/explainer";
import { rulesStrings } from "../lib/i18n-rules";
import { wolvesStrings } from "../lib/i18n-wolves";
import { ROLES, winner } from "../lib/wolves";

const LANGS = ["en", "mn"] as const;

describe("Werewolf's rules", () => {
  it("every beat has its caption in each language, and one for each mayor where they differ", () => {
    for (const lang of LANGS) {
      const rr = rulesStrings(lang);
      assert.deepEqual(Object.keys(rr.scenes).sort(), SCENES.map((s) => s.id).sort(), `${lang}: captions for each scene`);
      for (const scene of SCENES) {
        const captions = rr.scenes[scene.id];
        assert.equal(captions.length, scene.beats.length, `${lang}.${scene.id}: one caption per beat`);
        for (const c of captions) if (typeof c !== "string") assert.equal(c.length, 2, `${lang}.${scene.id}: the app's and a host's`);
      }
    }
  });

  it("captions are short, as they are read aloud", () => {
    for (const lang of LANGS)
      for (const [id, captions] of Object.entries(rulesStrings(lang).scenes))
        for (const c of captions.flatMap((c) => (typeof c === "string" ? [c] : [...c])))
          assert.ok(c.length <= 100, `${lang}.${id}: ${c.length} characters: "${c}"`);
  });

  it("English and Mongolian have the same texts, none empty", () => {
    const shape = (v: unknown, key: string, out: string[] = []): string[] => {
      if (Array.isArray(v)) v.forEach((x, i) => shape(x, `${key}.${i}`, out));
      else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) shape(x, `${key}.${k}`, out);
      else {
        assert.equal(typeof v, "string", key);
        assert.ok((v as string).trim(), `${key} is empty`);
        out.push(key);
      }
      return out;
    };
    assert.deepEqual(shape(rulesStrings("mn"), "mn").map((k) => k.slice(3)), shape(rulesStrings("en"), "en").map((k) => k.slice(3)));
  });

  it("each role has its rules, and one scene of its own", () => {
    for (const role of ROLES) {
      assert.equal(SCENES.filter((s) => s.role === role).length, 1, role);
      for (const lang of LANGS) {
        const r = rulesStrings(lang).rules[role];
        assert.ok(r.night.length > 0 && r.day.length > 0, `${lang}.${role}`);
      }
    }
  });

  it("the mayor's calls are the lines the game says", () => {
    for (const lang of LANGS) {
      const say: Record<string, unknown> = wolvesStrings(lang).say;
      for (const scene of SCENES)
        for (const beat of scene.beats) {
          if (!beat.call) continue;
          const [key, turn] = beat.call.split(".");
          const line = turn ? (say[key] as Record<string, unknown>)[turn] : say[key];
          assert.equal(typeof line, "string", `${lang}: ${scene.id} ${beat.call}`);
        }
    }
  });

  it("a game's show leaves out the roles it doesn't have", () => {
    const all = playlist();
    assert.equal(all.length, SCENES.reduce((n, s) => n + s.beats.length, 0));
    const small = playlist(["wolf", "seer", "villager"]);
    for (const id of ["traitor", "doctor", "witch", "hunter"]) assert.ok(!small.some((x) => x.scene.id === id), id);
    assert.ok(!small.some((x) => x.beat.need), "no beat needs a role the game hasn't");
    for (const id of ["wolves", "seer", "villager", "villageWins", "wolvesWin", "mayor"]) assert.ok(small.some((x) => x.scene.id === id), id);
    // A caption is found by the beat's place in its scene, also when beats before it are left out.
    const finePrint = playlist(["wolf", "traitor", "villager"]).filter((x) => x.scene.id === "finePrint");
    assert.deepEqual(
      finePrint.map((x) => x.index),
      [0, 3],
    );
  });

  it("the pictures of who wins agree with the game's rules", () => {
    for (const scene of SCENES)
      for (const beat of scene.beats) {
        if (!beat.won) continue;
        const alive = VILLAGE.map((_, seat) => seat)
          .filter((seat) => !beat.dead?.includes(seat))
          .map((seat) => roleAt(beat, seat));
        assert.equal(winner(alive), beat.won, scene.id);
      }
    // The example: 3 werewolves against 5, then 4, then 3, when the werewolves win.
    const example = SCENES.find((s) => s.id === "wolvesWin")!.beats;
    assert.deepEqual(example.slice(1, 5).map(score), [
      { wolves: 3, others: 5 },
      { wolves: 3, others: 4 },
      { wolves: 3, others: 3 },
      { wolves: 3, others: 3 },
    ]);
    assert.equal(example[4].won, "wolves");
    // The traitor is counted with everyone else.
    const traitor = SCENES.find((s) => s.id === "finePrint")!.beats.find((b) => b.need === "traitor")!;
    assert.deepEqual(score(traitor), { wolves: 1, others: 3 });
  });
});
