// The games' animated rules: their scenes (lib/wolves-show.ts, lib/impostor-show.ts) and captions
// (lib/i18n-rules.ts), and what each Werewolf role does.

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { SCENES, VILLAGE, playlist, roleAt, score } from "../lib/wolves-show";
import { IMPOSTOR, IMPOSTOR_CHAPTERS, IMPOSTOR_SCENES, PLAYERS, impostorPlaylist } from "../lib/impostor-show";
import { rulesStrings } from "../lib/i18n-rules";
import { wolvesStrings } from "../lib/i18n-wolves";
import { ROLES, winner } from "../lib/wolves";
import { makeCard, maxImpostors } from "../lib/engine";
import { CATEGORIES } from "../lib/words";

const LANGS = ["en", "mn"] as const;

describe("Both games' animated rules", () => {
  it("captions are a few words, as they are read aloud: the Read tab has the rules in full", () => {
    for (const lang of LANGS) {
      const rr = rulesStrings(lang);
      for (const [id, captions] of [...Object.entries(rr.scenes), ...Object.entries(rr.impostor.scenes)])
        for (const c of captions.flatMap((c) => (typeof c === "string" ? [c] : [...c])))
          assert.ok(c.length <= 70, `${lang}.${id}: ${c.length} characters: "${c}"`);
    }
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
});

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
    for (const id of ["deal", "wolves", "seer", "roles", "villager", "villageWins", "wolvesWin"]) assert.ok(small.some((x) => x.scene.id === id), id);
    // A caption is found by the beat's place in its scene, also when beats before it are left out.
    const finePrint = playlist(["wolf", "traitor", "villager"]).filter((x) => x.scene.id === "finePrint");
    assert.deepEqual(
      finePrint.map((x) => x.index),
      [2],
    );
  });

  it("follows a game: the cards, the night role by role, who does what, the day, who wins", () => {
    assert.deepEqual([...new Set(playlist().map((x) => x.scene.chapter))], ["cards", "night", "roles", "day", "win"]);
    const night = SCENES.filter((s) => s.chapter === "night").map((s) => s.id);
    assert.deepEqual(night, ["nightfall", "wolves", "seer", "traitor", "doctor", "witch", "morning"], "the order the game calls the roles");
    // "Who does what": one beat, with a few words on each role in each language.
    assert.deepEqual(
      playlist().filter((x) => x.beat.legend).map((x) => x.scene.id),
      ["roles"],
    );
    for (const lang of LANGS) {
      const does = rulesStrings(lang).does;
      assert.deepEqual(Object.keys(does).sort(), [...ROLES].sort(), lang);
      for (const role of ROLES) assert.ok(does[role].length <= 30, `${lang}.${role}: "${does[role]}"`);
    }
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

describe("Impostor's rules", () => {
  it("every beat has its caption in each language, and every chapter its scenes", () => {
    for (const lang of LANGS) {
      const rr = rulesStrings(lang).impostor;
      assert.deepEqual(Object.keys(rr.scenes).sort(), IMPOSTOR_SCENES.map((s) => s.id).sort(), `${lang}: captions for each scene`);
      for (const scene of IMPOSTOR_SCENES) assert.equal(rr.scenes[scene.id].length, scene.beats.length, `${lang}.${scene.id}: one caption per beat`);
      assert.deepEqual(Object.keys(rr.chapters), [...IMPOSTOR_CHAPTERS], lang);
    }
    for (const chapter of IMPOSTOR_CHAPTERS) assert.ok(IMPOSTOR_SCENES.some((s) => s.chapter === chapter), chapter);
    assert.equal(impostorPlaylist().length, IMPOSTOR_SCENES.reduce((n, s) => n + s.beats.length, 0));
  });

  it("the words are a pair from the game's own word list, and no clue gives the word away", () => {
    const pairs = CATEGORIES.flatMap((c) => c.pairs);
    for (const [i, lang] of LANGS.entries()) {
      const rr = rulesStrings(lang).impostor;
      assert.ok(
        pairs.some(([a, b]) => a[i] === rr.word && b[i] === rr.alt),
        `${lang}: ${rr.word} and ${rr.alt}`,
      );
      assert.ok(!rr.clues.includes(rr.word) && !rr.clues.includes(rr.alt), lang);
    }
  });

  it("the pictures agree with the game's rules", () => {
    const clues = Math.min(...LANGS.map((lang) => rulesStrings(lang).impostor.clues.length));
    for (const scene of IMPOSTOR_SCENES)
      for (const [i, beat] of scene.beats.entries()) {
        const at = `${scene.id} ${i}`;
        const impostors = beat.impostors ?? [IMPOSTOR];
        assert.ok(impostors.length <= maxImpostors(PLAYERS), `${at}: as many impostors as ${PLAYERS} players may have`);
        // One word each, going round: at most one each, in seat order.
        const seats = (beat.said ?? []).map(([seat]) => seat);
        assert.deepEqual(seats, [...seats].sort((a, b) => a - b), at);
        assert.equal(new Set(seats).size, seats.length, at);
        for (const [, clue] of beat.said ?? []) assert.ok(clue < clues, at);
        // The one caught has the most votes.
        const votes = beat.votes ?? beat.tally;
        if (votes && beat.caught !== undefined) {
          const count = (seat: number) => votes.filter(([, to]) => to === seat).length;
          for (let seat = 0; seat < PLAYERS; seat++) if (seat !== beat.caught) assert.ok(count(seat) < count(beat.caught), at);
        }
        if (votes) for (const [from, to] of votes) assert.notEqual(from, to, `${at}: nobody votes for themself`);
        // Who wins: a caught impostor's guess decides; voting out anyone else, the impostor wins.
        if (beat.won) {
          assert.ok(beat.caught !== undefined, at);
          if (impostors.includes(beat.caught!)) assert.equal(beat.won, beat.guess!.right ? "impostor" : "players", at);
          else assert.equal(beat.won, "impostor", at);
        }
        if (beat.guess) assert.equal(beat.guess.right, beat.guess.word === "word", at);
      }
    // The cards are the game's: in Classic the impostor's card has no word, in Undercover the other one.
    const word = ["Pizza", "Пицца"] as const;
    const alt = ["Burger", "Бургер"] as const;
    assert.deepEqual(makeCard(0, word, alt, true), { impostor: true });
    assert.deepEqual(makeCard(2, word, alt, true), { impostor: false, word: alt });
  });
});
