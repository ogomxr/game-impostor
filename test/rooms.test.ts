// The game server, tested over real websockets with fake phones. Each test gets a fresh server.

import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { maxImpostors, pairPool, type Card } from "../lib/engine";
import { io as connect } from "socket.io-client";
import { MAX_ROOM_PLAYERS, type RoomSettings, type Seat } from "../lib/protocol";
import { originPatterns } from "../server/rooms";
import { sleep, startTestServer, type Phone, type TestServer } from "./helpers";

const CLASSIC: RoomSettings = { impostors: 1, category: 0, mode: 0 };
const NATURE = 7; // a small category, so going through all of it is quick

let server: TestServer;
beforeEach(async () => {
  server = await startTestServer();
});
afterEach(() => server.close());

// A lobby with `n` players: the first one created the room, so it is the host.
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
  game.host.socket.emit("deal", 0);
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
const someWord = (phones: Phone[]) => wordOf(phones.map(cardOf).find((c) => !c.impostor)!);

// The host taps Next round, and the phones get the next round.
async function nextRound(host: Phone, phones: Phone[]) {
  const round = host.view!.round;
  host.socket.emit("deal", round);
  await onRound(phones, round + 1);
}
// In Undercover, both words of this round's pair are on someone's card.
const pairOf = (phones: Phone[]) => [...new Set(phones.map(cardOf).map(wordOf))].sort().join(" + ");
const closed = (p: Phone) => new Promise<string>((resolve) => p.socket.once("disconnect", resolve));

describe("creating and joining", () => {
  it("creates a room with a 4-character code; the creator is host in the lobby", async () => {
    const { code, host } = await lobby(1);
    assert.match(code, /^[2-9A-HJ-NP-Z]{4}$/);
    assert.equal(host.view?.round, 0);
    assert.equal(host.view?.host, true);
    assert.equal(host.view?.hostOnline, true);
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

  it("With hint is gone: a game asked for with it, by pages from before, is Classic", async () => {
    const { players } = await dealt(5, { impostors: 2, category: 0, mode: 1 } as unknown as RoomSettings);
    assert.equal(players[0].view?.settings.mode, 0);
    const impostors = players.map(cardOf).filter((c) => c.impostor);
    assert.equal(impostors.length, 2);
    for (const c of impostors) assert.deepEqual(Object.keys(c).sort(), ["first", "impostor"], "no word and no hint");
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
    host.socket.emit("deal", 0);
    await host.settle();
    assert.equal(host.view?.round, 0, "2 players: no deal");

    const third = await server.phone();
    await third.join(host.view!.code);
    await allSee([...players, third], (v) => v.players === 3, "3 players");
    players[1].socket.emit("deal", 0);
    await players[1].settle();
    assert.equal(players[1].view?.round, 0, "non-host can't deal");

    host.socket.emit("deal", 0);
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

  it("Classic: impostors get no word", async () => {
    const { players } = await dealt(5, { impostors: 2, category: 0, mode: 0 });
    for (const c of players.map(cardOf)) if (c.impostor) assert.deepEqual(Object.keys(c).sort(), ["first", "impostor"]);
  });

  it("Undercover: anyone may go first, the undercover player too, since they don't know", async () => {
    const { host, players } = await dealt(3, { impostors: 1, category: 0, mode: 2 });
    let undercoverFirst = false;
    for (let round = 1; round <= 40 && !undercoverFirst; round++) {
      const cards = players.map(cardOf);
      const counts = new Map<string, number>();
      for (const c of cards) counts.set(wordOf(c)!, (counts.get(wordOf(c)!) ?? 0) + 1);
      undercoverFirst = cards.some((c) => c.first && counts.get(wordOf(c)!) === 1);
      if (!undercoverFirst) await nextRound(host, players);
    }
    assert.ok(undercoverFirst, "in 40 rounds the undercover player went first at least once");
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
    const { players } = await dealt(5, { impostors: 2, category: 0, mode: 2 });
    for (const p of players) {
      const sent = JSON.stringify(p.view);
      for (const other of players) if (other !== p) assert.ok(!sent.includes(other.id), "no other player ids");
      assert.deepEqual(Object.keys(p.view!).sort(), [
        "card",
        "code",
        "host",
        "hostOnline",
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
  it("the host deals it to everyone at once, with a new word", async () => {
    const { host, players } = await dealt(4);
    const before = someWord(players);
    await nextRound(host, players);
    assert.ok(players.every((p) => p.view?.card), "everyone has a card");
    assert.notEqual(someWord(players), before, "new word");
  });

  it("only the host deals it, and a second tap that lands after the deal doesn't skip a round", async () => {
    const { host, players } = await dealt(3);
    const other = players[1];
    other.socket.emit("deal", 1);
    other.socket.emit("ready", true, 1); // as pages from before did, when everyone tapped Next round
    await other.settle();
    assert.equal(other.view?.round, 1, "the others can't deal");
    host.socket.emit("deal", 1);
    host.socket.emit("deal", 1); // a double tap
    await onRound(players, 2);
    await host.settle();
    assert.equal(host.view?.round, 2, "the second tap didn't deal round 3");
  });

  it("goes to the players online: offline ones sit it out, and get a card the round after they're back", async () => {
    const { code, host, players } = await dealt(4);
    const away = players[3];
    away.socket.close();
    await host.until((v) => v.online === 3 && v.players === 4, "one offline");
    await nextRound(host, players.slice(0, 3));
    const back = await server.phone(away.id);
    assert.deepEqual(await back.join(code), { ok: true });
    await back.until((v) => v.round === 2 && v.online === 4, "back in round 2");
    assert.equal(back.view?.card, null, "sat this round out");
    await nextRound(host, [...players.slice(0, 3), back]);
    assert.ok(back.view?.card, "a card again");
  });

  it("needs 3 players online", async () => {
    const { host, players } = await dealt(3);
    players[2].socket.close();
    await host.until((v) => v.online === 2, "one offline");
    host.socket.emit("deal", 1);
    await host.settle();
    assert.equal(host.view?.round, 1);
  });

  it("someone who joins mid-round sits out, then gets a card from the next round", async () => {
    const { code, host, players } = await dealt(3);
    const late = await server.phone();
    await late.join(code);
    await late.until((v) => v.round === 1, "late joiner sees round 1");
    assert.equal(late.view?.card, null, "no card this round");
    await nextRound(host, [...players, late]);
    assert.ok(late.view?.card, "late joiner has a card");
  });

  it("words don't repeat in a room until the category runs out, nor twice in a row after", async () => {
    const { host, players } = await dealt(3, { impostors: 1, category: NATURE, mode: 2 });
    const seen = new Set<string>();
    const pairs = pairPool(NATURE).length;
    for (let round = 1; round <= pairs; round++) {
      const pair = pairOf(players);
      assert.ok(!seen.has(pair), `round ${round} repeats ${pair}`);
      seen.add(pair);
      await nextRound(host, players);
    }
    assert.equal(seen.size, pairs, "used the whole category");
    const last = [...seen].at(-1);
    assert.notEqual(pairOf(players), last, "the next round starts the list again, but not with the last pair");
  });

  it("pages from before: the host's Next round deals, the others' taps don't, and Deal only deals round 1", async () => {
    const { host, players } = await lobby(3);
    host.socket.emit("deal"); // no round: the first deal
    await onRound(players, 1);
    host.socket.emit("deal"); // no round: never a later one
    players[1].socket.emit("ready", true, 1);
    players[2].socket.emit("ready", true); // pages from before that sent no round
    await Promise.all(players.slice(1).map((p) => p.settle()));
    await host.settle(); // after the others' taps were read, so a deal they caused would be here by now
    assert.equal(host.view?.round, 1);
    assert.deepEqual([host.view?.ready, host.view?.youReady, host.view?.skippable], [0, false, 0], "what those pages read");
    host.socket.emit("ready", true, 1);
    await onRound(players, 2);
    host.socket.emit("ready", false, 2); // their Cancel does nothing
    host.socket.emit("ready", true); // no round: the round on screen
    await onRound(players, 3);
  });
});

describe("the host", () => {
  it("is the phone that created the game, also while it is offline", async () => {
    const { code, host, players } = await dealt(3);
    host.socket.close();
    await allSee(players.slice(1), (v) => v.hostOnline === false && v.online === 2, "host offline");
    assert.ok(
      players.slice(1).every((p) => p.view?.host === false),
      "nobody else becomes host",
    );
    players[1].socket.emit("deal", 1);
    await players[1].settle();
    assert.equal(players[1].view?.round, 1, "nobody else can deal");
    const back = await server.phone(host.id);
    assert.deepEqual(await back.join(code), { ok: true });
    await players[1].until((v) => v.hostOnline, "host back");
    await back.until((v) => v.host && v.hostOnline, "back as the host");
  });

  it("ends the game for everyone by leaving", async () => {
    const { code, host, players } = await dealt(4);
    await host.leave(code);
    assert.deepEqual(await Promise.all(players.slice(1).map((p) => p.untilEnded())), [code, code, code]);
    const p = await server.phone();
    assert.deepEqual(await p.join(code), { ok: false, error: "not_found" });
  });

  it("closes the other phones' connections too, so pages from before find out the game has ended", async () => {
    const { code, host, players } = await lobby(3);
    const others = players.slice(1).map(closed);
    await host.leave(code); // its own connection stays open to answer
    assert.deepEqual(await Promise.all(others), ["transport close", "transport close"]);
    assert.equal(host.socket.connected, true);
  });

  it("ends the game for everyone by staying offline past the timeout", async () => {
    const quick = await startTestServer({ offlineRemoveMs: 200 });
    try {
      const { code, host, players } = await lobby(3, CLASSIC, quick);
      host.socket.close();
      await players[1].until((v) => v.hostOnline === false && v.players === 3, "host offline, still in the game");
      assert.equal(await players[1].untilEnded(2000), code);
    } finally {
      await quick.close();
    }
  });

  it("a player who leaves is out of the game, and it goes on", async () => {
    const { code, host, players } = await dealt(4);
    await players[3].leave(code);
    await host.until((v) => v.players === 3 && v.online === 3, "gone, not just offline");
    assert.equal(players[1].ended, null);
    await nextRound(host, players.slice(0, 3));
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

  it("a phone that reconnects is back in its seat before what it sent meanwhile is read", async () => {
    const { code, host, players } = await dealt(3);
    const [, a, b] = players;
    host.socket.close();
    await a.until((v) => v.online === 2, "host offline");
    // Like the page: it names its seat when connecting, and a tap made while the connection was down
    // is sent as soon as it connects, before the page's join.
    const back = connect(server.url, { transports: ["websocket"], forceNew: true, reconnection: false, auth: { player: host.id, code } });
    back.emit("deal", 1);
    await onRound([a, b], 2);
    back.close();
  });

  it("a seat named when connecting only counts for someone already in that game", async () => {
    const { code, players } = await lobby(3);
    for (const auth of [{ player: "stranger-player-1", code }, { player: { $ne: "" }, code: 42 }, { code: "ZZZZ" }]) {
      const s = connect(server.url, { transports: ["websocket"], forceNew: true, reconnection: false, auth });
      await s.emitWithAck("join", { player: "probe-player-1", code: "ZZZZ" }); // a round trip
      s.close();
    }
    assert.deepEqual(await players[0].join(code), { ok: true });
    assert.equal(players[0].view?.players, 3, "nobody was added");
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

  it("leaving works from a new connection, as when the phone was reconnecting", async () => {
    const { code, players } = await dealt(3);
    players[2].socket.close();
    await players[0].until((v) => v.online === 2 && v.players === 3, "one offline");
    const again = await server.phone(players[2].id); // hasn't rejoined yet
    await again.leave(code);
    await players[0].until((v) => v.players === 2, "taken out at once");
  });

  it("a leave counts even when the phone disconnects as soon as the server answers", async () => {
    // The page does this. Disconnecting right after sending the leave, without waiting for the
    // answer, loses it: the server drops messages from a connection that has closed meanwhile.
    const { code, players } = await dealt(4);
    const leaver = players[3];
    leaver.socket.timeout(2000).emit("leave", { player: leaver.id, code }, () => leaver.socket.disconnect());
    await players[0].until((v) => v.players === 3 && v.online === 3, "gone, not just offline");
  });

  it("a leave sent while the connection is down arrives once it is back", async () => {
    const { code, players } = await dealt(4);
    const seat: Seat = { player: players[3].id, code };
    const phone = connect(server.url, { transports: ["websocket"], forceNew: true, reconnectionDelay: 50, auth: seat });
    await new Promise<void>((resolve) => phone.once("connect", () => resolve()));
    players[3].socket.close(); // the phone's first connection
    server.io.sockets.sockets.get(phone.id!)!.conn.close(); // the network drops
    await new Promise((resolve) => phone.once("disconnect", resolve));
    phone.timeout(5000).emit("leave", seat, () => phone.disconnect()); // held until it reconnects
    await players[0].until((v) => v.players === 3, "left once reconnected");
    phone.close();
  });

  it("pages from before (leave without a seat) can still leave", async () => {
    const { players } = await lobby(3);
    (players[2].socket as unknown as { emit: (e: string) => void }).emit("leave");
    await players[0].until((v) => v.players === 2, "left");
  });

  it("a connection that takes another seat gives up the old one, leaving no ghost behind", async () => {
    const { code, players } = await lobby(3);
    const other = await lobby(1);
    assert.deepEqual(await players[2].join(other.code), { ok: true }); // same connection, another game
    await players[0].until((v) => v.players === 2, "it left the first game at once");
    // The host doing the same ends its first game.
    assert.ok((await players[0].create(CLASSIC)).ok);
    assert.equal(await players[1].untilEnded(), code);
    const probe = await server.phone();
    assert.deepEqual(await probe.join(code), { ok: false, error: "not_found" }, "the game is gone");
  });
});

describe("room limit", () => {
  it("one connection holds one player: switching ids inside a room keeps the room", async () => {
    const { code, players } = await lobby(2);
    const raw = players[1].socket;
    for (let i = 0; i < 40; i++) await raw.emitWithAck("join", { player: `switching-id-${i}`, code });
    const friend = await server.phone();
    assert.deepEqual(await friend.join(code), { ok: true });
    await friend.until((v) => v.players === 3, "the room has the host, the friend and the last id only");
  });

  it("at the limit, the oldest game nobody is connected to makes room for a new one", async () => {
    const s = await startTestServer({ maxRooms: 3 });
    try {
      const live = await s.phone();
      const liveRoom = await live.create(CLASSIC);
      const idle = [];
      for (let i = 0; i < 2; i++) {
        const p = await s.phone();
        const r = await p.create(CLASSIC);
        assert.ok(r.ok);
        idle.push(r.code);
        p.socket.close(); // its creator goes offline: the room stays for now
      }
      await sleep(50);
      const host = await s.phone();
      assert.equal((await host.create(CLASSIC)).ok, true, "a new game still starts");
      const probe = await s.phone();
      assert.deepEqual(await probe.join(idle[0]), { ok: false, error: "not_found" }, "the oldest idle game closed");
      assert.ok(liveRoom.ok);
      assert.deepEqual(await probe.join(liveRoom.code), { ok: true }, "a game with someone in it stays");
      const another = await s.phone();
      assert.equal((await another.create(CLASSIC)).ok, true, "closes the other idle game");
      const last = await s.phone();
      assert.deepEqual(await last.create(CLASSIC), { ok: false, error: "busy" }, "every game has someone in it");
    } finally {
      await s.close();
    }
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
    raw.emit("deal", "0");
    raw.emit("skip"); // gone: ignored
    raw.emit("leave");
    raw.emit("leave", { player: 7, code: null }, "not a function");
    raw.emit("ready", true, "1");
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
    const s = await startTestServer({ allowedOrigins: [SITE, "https://impostor-*-ogomxr.vercel.app"] });
    try {
      for (const origin of [SITE, "https://impostor-git-main-ogomxr.vercel.app", "https://impostor-4f7a2kq9c-ogomxr.vercel.app"]) {
        const res = await handshake(s.url, origin);
        assert.equal(res.status, 200, origin);
        assert.equal(res.headers.get("access-control-allow-origin"), origin, `CORS header for ${origin}`);
      }
      const others = ["https://evil.example", "https://ominigames.vercel.app.evil.example", "https://impostor-a.evil.example-ogomxr.vercel.app"];
      for (const origin of others) assert.equal((await handshake(s.url, origin)).status, 403, origin);
      assert.equal((await handshake(s.url)).status, 200, "non-browser clients (no Origin) are fine");
      await handshake(s.url, others[0]);
      assert.deepEqual(
        s.logs,
        others.map((o) => `Refused a connection from ${o}: it isn't in ALLOWED_ORIGINS`),
        "each refused site is logged once",
      );
    } finally {
      await s.close();
    }
  });

  it("reads the list leniently, but stops the server on an entry that isn't a site address", () => {
    const [p] = originPatterns([" HTTPS://OminiGames.Vercel.App/ "]);
    assert.ok(p.test(SITE), "case and a trailing slash don't matter");
    assert.deepEqual(originPatterns(["", "  "]), []);
    for (const bad of ["ominigames.vercel.app", "*", "https://ominigames.vercel.app/play", "https://a b.example"])
      assert.throws(() => originPatterns([bad]), /ALLOWED_ORIGINS/, bad);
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

  it("with no list, any site may connect, by WebSocket or the HTTP fallback", async () => {
    const res = await handshake(server.url, "https://anything.example");
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("access-control-allow-origin"), "https://anything.example");
  });

  it("ignores a trailing slash in the list", async () => {
    const s = await startTestServer({ allowedOrigins: [` ${SITE}/ `] });
    try {
      assert.equal((await handshake(s.url, SITE)).status, 200);
    } finally {
      await s.close();
    }
  });

  it("refuses JSONP polling, whose requests carry no Origin", async () => {
    const s = await startTestServer({ allowedOrigins: [SITE] });
    try {
      for (const url of [s.url, server.url]) {
        const res = await fetch(`${url}/socket.io/?EIO=4&transport=polling&j=0`);
        assert.equal(res.status, 403, url);
      }
    } finally {
      await s.close();
    }
  });
});
