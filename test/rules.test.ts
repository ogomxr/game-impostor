// Game rules, the word list, room codes and translations.

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { CATEGORY_COUNT, MODES, makeCard, maxImpostors, pairPool, shuffle } from "../lib/engine";
import { LANGS, categoryName, strings, wordText } from "../lib/i18n";
import { CODE_ALPHABET, normalizeCode, parseSettings } from "../lib/protocol";
import { CATEGORIES, type Word } from "../lib/words";

const A: Word = ["Apple", "Алим"];
const B: Word = ["Orange", "Жүрж"];

describe("rules", () => {
  it("caps impostors by player count", () => {
    const table: [number, number][] = [
      [3, 1],
      [4, 1],
      [5, 2],
      [6, 2],
      [7, 3],
      [30, 3],
    ];
    for (const [players, max] of table) assert.equal(maxImpostors(players), max, `${players} players`);
  });

  it("makes the right card for each mode", () => {
    assert.deepEqual(makeCard(0, A, B, false, true), { first: true, impostor: false, word: A });
    assert.deepEqual(makeCard(0, A, B, true, false), { first: false, impostor: true });
    assert.deepEqual(makeCard(2, A, B, true, false), { first: false, impostor: false, word: B });
    assert.deepEqual(makeCard(2, A, B, false, false), { first: false, impostor: false, word: A });
  });

  it("reads settings, and makes With hint (gone) Classic", () => {
    assert.deepEqual(parseSettings({ impostors: 2, category: 3, mode: 2 }), { impostors: 2, category: 3, mode: 2 });
    assert.deepEqual(parseSettings({ impostors: 2, category: 3, mode: 1 }), { impostors: 2, category: 3, mode: 0 });
    for (const bad of [null, "x", { impostors: 1, category: 0, mode: 3 }, { impostors: 1, category: 0 }])
      assert.equal(parseSettings(bad), null, JSON.stringify(bad));
  });

  it("shuffle keeps every item", () => {
    const items = Array.from({ length: 50 }, (_, i) => i);
    assert.deepEqual([...shuffle([...items], Math.random)].sort((a, b) => a - b), items);
  });

  it("Mixed uses every pair; each category uses its own", () => {
    assert.equal(CATEGORY_COUNT, CATEGORIES.length + 1);
    assert.equal(pairPool(0).length, CATEGORIES.reduce((n, c) => n + c.pairs.length, 0));
    CATEGORIES.forEach((c, i) => assert.equal(pairPool(i + 1), c.pairs));
  });
});

describe("word list", () => {
  const all = CATEGORIES.flatMap((c) => c.pairs.flatMap((pair) => pair.map((w) => ({ c: c.id, w }))));

  it("every category has an id, both names and at least 10 pairs", () => {
    const ids = new Set<string>();
    for (const c of CATEGORIES) {
      assert.ok(c.id && c.en.trim() && c.mn.trim(), `category ${c.id}`);
      assert.ok(!ids.has(c.id), `duplicate category id ${c.id}`);
      ids.add(c.id);
      assert.ok(c.pairs.length >= 10, `${c.id} has only ${c.pairs.length} pairs`);
    }
  });

  it("every word has English and Mongolian (in Cyrillic), with no stray spaces", () => {
    for (const { c, w } of all) {
      const [en, mn] = w;
      assert.ok(en && en === en.trim(), `${c}: English "${en}"`);
      assert.ok(mn && mn === mn.trim(), `${c}: Mongolian for "${en}"`);
      assert.match(mn, /[А-Яа-яЁёӨөҮү]/, `${c}: "${mn}" (for "${en}") should be Cyrillic`);
      assert.doesNotMatch(en, /[А-Яа-я]/, `${c}: English "${en}" contains Cyrillic`);
    }
  });

  it("the two words in a pair are different", () => {
    for (const c of CATEGORIES)
      for (const [a, b] of c.pairs) {
        assert.notEqual(a[0].toLowerCase(), b[0].toLowerCase(), `${c.id}: ${a[0]}`);
        assert.notEqual(a[1], b[1], `${c.id}: ${a[1]}`);
      }
  });

  it("no word appears twice, in either language", () => {
    for (const lang of [0, 1] as const) {
      const seen = new Map<string, string>();
      for (const { c, w } of all) {
        const key = w[lang].toLowerCase();
        assert.ok(!seen.has(key), `"${w[lang]}" is in both ${seen.get(key)} and ${c}`);
        seen.set(key, c);
      }
    }
  });
});

describe("room codes", () => {
  it("use 32 distinct characters, without look-alikes 0/O and 1/I", () => {
    assert.equal(new Set(CODE_ALPHABET).size, 32);
    assert.doesNotMatch(CODE_ALPHABET, /[01OI]/);
  });

  it("normalize typed input", () => {
    assert.equal(normalizeCode(" k7-qm "), "K7QM");
    assert.equal(normalizeCode("ab cd"), "ABCD");
  });
});

describe("translations", () => {
  const en = strings("en") as Record<string, unknown>;
  const mn = strings("mn") as Record<string, unknown>;

  it("only English and Mongolian", () => {
    assert.deepEqual(
      LANGS.map((l) => l.id),
      ["en", "mn"],
    );
  });

  it("English and Mongolian have the same texts, none empty", () => {
    assert.deepEqual(Object.keys(mn).sort(), Object.keys(en).sort());
    const check = (lang: string, key: string, v: unknown) => {
      if (typeof v === "function") v = v(2, 3, "x");
      if (v && typeof v === "object") return Object.entries(v).forEach(([k, x]) => check(lang, `${key}.${k}`, x));
      assert.equal(typeof v, "string", `${lang}.${key}`);
      assert.ok((v as string).trim(), `${lang}.${key} is empty`);
      assert.doesNotMatch(v as string, /undefined|NaN|\[object/, `${lang}.${key}: "${v}"`);
    };
    for (const [lang, t] of [
      ["en", en],
      ["mn", mn],
    ] as const)
      for (const [k, v] of Object.entries(t)) check(lang, k, v);
    assert.equal((en.how as string[]).length, (mn.how as string[]).length, "same number of how-to steps");
    for (const t of [en, mn]) assert.deepEqual(Object.keys(t.modes as object), MODES.map(String), "a name for each mode, and no others");
  });

  it("names every category and shows words in the chosen language", () => {
    for (const lang of ["en", "mn"] as const)
      for (let i = 0; i < CATEGORY_COUNT; i++) assert.ok(categoryName(i, lang, CATEGORIES).trim());
    assert.equal(wordText(A, "en"), "Apple");
    assert.equal(wordText(A, "mn"), "Алим");
  });
});
