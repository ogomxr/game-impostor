// The game server, tested over real websockets with fake phones. Each test gets a fresh server.

import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { maxImpostors, type Card } from "../lib/engine";
import { MAX_ROOM_PLAYERS, type RoomSettings } from "../lib/protocol";
import { sleep, startTestServer, type Phone, type TestServer } from "./helpers";

const CLASSIC: RoomSettings = { impostors: 1, category: 0, mode: 0 };
const NATURE = 7; // the category with the fewest word pairs (14)

let server: TestServer;
beforeEach(async () => {
  server = await startTestServer();
});
afterEach(() => server.close());

// A lobby with `n` players: the first one created the room.
async function lobby(n: number, settings = CLASSIC, s = server) {
  const host = await s.phone();
  const created = await host.create(settings);
  if (!created.ok) throw new Error(`create failed: ${created.error}`);
  const players = [host];
  for (let i = 1; i < n; i++) {
    const p = await s.phone();
    assert.deepEqual(await p.join(created.code), { ok: true });
    players.push(p);
  }
  await allSee(players, (v) => v.players === n, `${n} players in the lobby`);
  return { code: created.code, host, players };
}

async function dealt(n: number, settings = CLASSIC) {
  const game = await lobby(n, settings);
  game.host.socket.emit("deal");
  await onRound(game.players, 1);
  return game;
}

const allSee = (phones: Phone[], check: Parameters<Phone["until"]>[0], what: string) =>
  Promise.all(phones.map((p) => p.until(check, what)));
const onRound = (phones: Phone[], round: number) => allSee(phones, (v) => v.round === round, `round ${round}`);
const cardOf = (p: Phone): Card => {
  assert.ok(p.view?.card, "phone has a card");
  return p.view.card;
};
const wordOf = (c: Card) => (c.impostor ? null : c.word.join("/"));

async function everyoneReady(phones: Phone[], round: number) {
  for (const p of phones) p.socket.emit("ready", true);
  await onRound(phones, round + 1);
}

describe("creating and joining", () => {
  it("creates a room with a 4-character code; the creator is host in the lobby", async () => {
    const { code, host } = await lobby(1);
    assert.match(code, /^[2-9A-HJ-NP-Z]{4}$/);
    assert.equal(host.view?.round, 0);
    assert.equal(host.view?.host, true);
    assert.equal(host.view?.card, null);
  });

  it("rejects invalid settings and malformed player ids", async () => {
    const p = await server.phone();
    const bad = [
      { impostors: 0, category: 0, mode: 0 },
      { impostors: 4, category: 0, mode: 0 },
      { impostors: 1, category: 99, mode: 0 },
      { impostors: 1, category: 0, mode: 3 },
      { impostors: 1.5, category: 0, mode: 0 },
    ];
    for (const settings of bad) {
      assert.deepEqual(await p.create(settings as RoomSettings), { ok: false, error: "bad_request" }, JSON.stringify(settings));
    }
    const shortId = await p.socket.emitWithAck("create", { player: "x", settings: CLASSIC });
    assert.deepEqual(shortId, { ok: false, error: "bad_request" });
  });

  it("an unknown code fails with not_found", async () => {
    const p = await server.phone();
    assert.deepEqual(await p.join("ZZZZ"), { ok: false, error: "not_found" });
  });

  it("adds whoever joins, case-insensitively, and everyone sees the count", async () => {
    const { code, players } = await lobby(2);
    const third = await server.phone();
    assert.deepEqual(await third.join(code.toLowerCase()), { ok: true });
    await allSee([...players, third], (v) => v.players === 3 && v.online === 3, "3 joined");
    assert.deepEqual(
      [...players, third].map((p) => p.view?.host),
      [true, false, false],
    );
  });

  it(`stops at ${MAX_ROOM_PLAYERS} players, but members can still rejoin`, async () => {
    const { code, players } = await lobby(MAX_ROOM_PLAYERS);
    const extra = await server.phone();
    assert.deepEqual(await extra.join(code), { ok: false, error: "full" });
    const again = await server.phone(players[5].id); // same player, new connection
    assert.deepEqual(await again.join(code), { ok: true });
  });
});

describe("dealing", () => {
  it("only the host can deal, and only with at least 3 players", async () => {
    const { host, players } = await lobby(2);
    host.socket.emit("deal");
    await sleep(100);
    assert.equal(host.view?.round, 0, "2 players: no deal");

    const third = await server.phone();
    await third.join(host.view!.code);
    await allSee([...players, third], (v) => v.players === 3, "3 players");
    players[1].socket.emit("deal");
    await sleep(100);
    assert.equal(host.view?.round, 0, "non-host can't deal");

    host.socket.emit("deal");
    await onRound([...players, third], 1);
  });

  for (const n of [3, 4, 5, 6, 7, 12]) {
    it(`${n} players: the right number of impostors, one non-impostor goes first, one shared word`, async () => {
      const { players } = await dealt(n, { impostors: 3, category: 0, mode: 0 });
      const cards = players.map(cardOf);
      const expected = Math.min(3, maxImpostors(n));
      assert.equal(cards.filter((c) => c.impostor).length, expected, "impostor count");
      assert.equal(players[0].view?.impostors, expected, "impostor count shown");
      const first = cards.filter((c) => c.first);
      assert.equal(first.length, 1, "exactly one starter");
      assert.equal(first[0].impostor, false, "the starter is not an impostor");
      assert.equal(new Set(cards.filter((c) => !c.impostor).map(wordOf)).size, 1, "one shared word");
    });
  }

  it("Classic: impostors get no word and no hint", async () => {
    const { players } = await dealt(5, { impostors: 2, category: 0, mode: 0 });
    for (const c of players.map(cardOf)) if (c.impostor) assert.equal(c.hint, null);
  });

  it("With hint: impostors get the other word of the pair", async () => {
    const { players } = await dealt(5, { impostors: 2, category: 0, mode: 1 });
    const cards = players.map(cardOf);
    const word = cards.find((c) => !c.impostor);
    for (const c of cards) {
      if (!c.impostor) continue;
      assert.ok(c.hint, "has a hint");
      assert.notEqual(c.hint.join("/"), wordOf(word!), "hint differs from the secret word");
    }
  });

  it("Undercover: the impostor's card looks normal but has the other word", async () => {
    const { players } = await dealt(5, { impostors: 1, category: 0, mode: 2 });
    const cards = players.map(cardOf);
    assert.ok(cards.every((c) => !c.impostor), "nobody is told they're the impostor");
    const counts = new Map<string, number>();
    for (const c of cards) counts.set(wordOf(c)!, (counts.get(wordOf(c)!) ?? 0) + 1);
    assert.deepEqual([...counts.values()].sort(), [1, 4], "four share a word, one has the other");
  });

  it("a phone only ever receives its own card", async () => {
    const { players } = await dealt(5, { impostors: 2, category: 0, mode: 1 });
    for (const p of players) {
      const sent = JSON.stringify(p.view);
      for (const other of players) if (other !== p) assert.ok(!sent.includes(other.id), "no other player ids");
      assert.deepEqual(Object.keys(p.view!).sort(), [
        "card",
        "code",
        "host",
        "impostors",
        "online",
        "players",
        "ready",
        "round",
        "settings",
        "skippable",
        "youReady",
      ]);
    }
  });
});

describe("next round", () => {
  it("waits for the last tap, then moves everyone together with a new word", async () => {
    const { players } = await dealt(4);
    const before = wordOf(cardOf(players.find((p) => !cardOf(p).impostor)!));
    for (const p of players.slice(0, 3)) p.socket.emit("ready", true);
    await allSee(players, (v) => v.ready === 3, "3 of 4 ready");
    assert.ok(players.every((p) => p.view?.round === 1), "still round 1");
    players[3].socket.emit("ready", true);
    await onRound(players, 2);
    assert.ok(players.every((p) => p.view?.ready === 0 && !p.view.youReady), "ready resets");
    const after = wordOf(cardOf(players.find((p) => !cardOf(p).impostor)!));
    assert.notEqual(after, before, "new word");
  });

  it("taking a tap back holds the round", async () => {
    const { players } = await dealt(3);
    players[0].socket.emit("ready", true);
    players[1].socket.emit("ready", true);
    await allSee(players, (v) => v.ready === 2, "2 ready");
    players[1].socket.emit("ready", false);
    await allSee(players, (v) => v.ready === 1, "1 ready");
    players[2].socket.emit("ready", true);
    await allSee(players, (v) => v.ready === 2, "2 ready again");
    assert.equal(players[0].view?.round, 1);
  });

  it("words don't repeat in a room until the category runs out", async () => {
    const { players } = await dealt(3, { impostors: 1, category: NATURE, mode: 1 });
    const seen = new Set<string>();
    for (let round = 1; round <= 14; round++) {
      const cards = players.map(cardOf);
      const word = wordOf(cards.find((c) => !c.impostor)!)!;
      const hint = cards.find((c) => c.impostor)!;
      assert.ok(hint.impostor && hint.hint);
      const pair = [word, hint.hint.join("/")].sort().join(" + ");
      assert.ok(!seen.has(pair), `round ${round} repeats ${pair}`);
      seen.add(pair);
      if (round < 14) await everyoneReady(players, round);
    }
  });

  it("someone who joins mid-round sits out, holds the next round, then gets a card", async () => {
    const { code, players } = await dealt(3);
    const late = await server.phone();
    await late.join(code);
    await late.until((v) => v.round === 1, "late joiner sees round 1");
    assert.equal(late.view?.card, null, "no card this round");
    for (const p of players) p.socket.emit("ready", true);
    await allSee(players, (v) => v.ready === 3 && v.players === 4, "3 of 4 ready");
    await sleep(100);
    assert.equal(players[0].view?.round, 1, "waits for the late joiner");
    late.socket.emit("ready", true);
    await onRound([...players, late], 2);
    assert.ok(late.view?.card, "late joiner has a card");
  });
});

describe("connection drops", () => {
  it("a phone that reconnects gets the same card back", async () => {
    const { code, players } = await dealt(4);
    const dropped = players[2];
    const card = cardOf(dropped);
    dropped.socket.close();
    await allSee([players[0]], (v) => v.online === 3 && v.players === 4, "one offline");
    const back = await server.phone(dropped.id);
    assert.deepEqual(await back.join(code), { ok: true });
    await back.until((v) => v.round === 1, "rejoined");
    assert.deepEqual(back.view?.card, card);
    await players[0].until((v) => v.online === 4, "back online");
  });

  it("an offline phone holds the round; ready players can choose not to wait", async () => {
    const { players } = await dealt(5);
    const [gone, ...here] = players.slice().reverse();
    gone.socket.close();
    await allSee(here, (v) => v.online === 4, "one offline");

    here[0].socket.emit("skip"); // not everyone online is ready yet
    for (const p of here.slice(0, 3)) p.socket.emit("ready", true);
    await allSee(here, (v) => v.ready === 3, "3 ready");
    here[0].socket.emit("skip");
    await sleep(100);
    assert.equal(here[0].view?.round, 1, "can't skip while an online player isn't ready");
    assert.equal(here[0].view?.skippable, 0);

    here[3].socket.emit("ready", true);
    await allSee(here, (v) => v.skippable === 1, "offer to skip 1");
    assert.equal(here[0].view?.round, 1, "still waiting for the offline phone");
    here[0].socket.emit("skip");
    await onRound(here, 2);
    assert.ok(here.every((p) => p.view?.card), "the 4 online got cards");
  });

  it("removes a phone that stays offline past the timeout", async () => {
    const quick = await startTestServer({ offlineRemoveMs: 200 });
    try {
      const { players } = await lobby(4, CLASSIC, quick);
      players[3].socket.close();
      await players[0].until((v) => v.players === 4 && v.online === 3, "offline but still in the room");
      await players[0].until((v) => v.players === 3, "removed after the timeout", 2000);
    } finally {
      await quick.close();
    }
  });

  it("leaving: the next player becomes host, and the room closes when everyone has left", async () => {
    const { code, players } = await lobby(3);
    players[0].socket.emit("leave");
    await players[1].until((v) => v.players === 2 && v.host, "second player is host");
    players[1].socket.emit("leave");
    players[2].socket.emit("leave");
    await sleep(100);
    const p = await server.phone();
    assert.deepEqual(await p.join(code), { ok: false, error: "not_found" });
  });
});

describe("robustness", () => {
  it("survives malformed messages and keeps working", async () => {
    const p = await server.phone();
    const raw = p.socket as unknown as { emit: (...a: unknown[]) => void; emitWithAck: (...a: unknown[]) => Promise<unknown> };
    raw.emit("create", null);
    raw.emit("create", { player: p.id, settings: CLASSIC }); // no reply callback
    raw.emit("join", 42, () => {});
    raw.emit("join", { player: p.id, code: { $ne: "" } }, () => {});
    raw.emit("ready", "yes");
    raw.emit("deal", { round: 99 });
    raw.emit("skip");
    raw.emit("leave");
    raw.emit("no-such-event", 1, 2, 3);
    assert.deepEqual(await raw.emitWithAck("create", { player: p.id, settings: "big" }), { ok: false, error: "bad_request" });
    const created = await p.create(CLASSIC);
    assert.equal(created.ok, true, "the server still works");
  });
});

describe("allowed sites (pages on Vercel, game server elsewhere)", () => {
  const SITE = "https://ominigames.vercel.app";
  const handshake = (url: string, origin?: string) =>
    fetch(`${url}/socket.io/?EIO=4&transport=polling`, { headers: origin ? { origin } : {} });

  it("lets the listed site and its preview builds connect, and refuses other sites", async () => {
    const s = await startTestServer({ allowedOrigins: [SITE, "https://ominigames-*.vercel.app"] });
    try {
      for (const origin of [SITE, "https://ominigames-git-main-me.vercel.app"]) {
        const res = await handshake(s.url, origin);
        assert.equal(res.status, 200, origin);
        assert.equal(res.headers.get("access-control-allow-origin"), origin, `CORS header for ${origin}`);
      }
      for (const origin of ["https://evil.example", "https://ominigames.vercel.app.evil.example"]) {
        assert.equal((await handshake(s.url, origin)).status, 403, origin);
      }
      assert.equal((await handshake(s.url)).status, 200, "non-browser clients (no Origin) are fine");
    } finally {
      await s.close();
    }
  });

  it("refuses WebSocket connections from other sites too", async () => {
    const s = await startTestServer({ allowedOrigins: [SITE] });
    try {
      const { io } = await import("socket.io-client");
      const tryOrigin = (origin: string) =>
        new Promise<boolean>((resolve) => {
          const socket = io(s.url, { transports: ["websocket"], forceNew: true, reconnection: false, extraHeaders: { origin } });
          socket.once("connect", () => (socket.close(), resolve(true)));
          socket.once("connect_error", () => (socket.close(), resolve(false)));
        });
      assert.equal(await tryOrigin(SITE), true, "allowed site connects");
      assert.equal(await tryOrigin("https://evil.example"), false, "other site is refused");
    } finally {
      await s.close();
    }
  });

  it("with no list, any site may connect", async () => {
    assert.equal((await handshake(server.url, "https://anything.example")).status, 200);
  });
});
