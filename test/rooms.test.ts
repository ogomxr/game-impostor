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
  for (const p of phones) p.socket.emit("ready", true, round);
  await onRound(phones, round + 1);
}
const pairOf = (phones: Phone[]) => {
  const cards = phones.map(cardOf);
  const word = wordOf(cards.find((c) => !c.impostor)!)!;
  const hint = cards.find((c) => c.impostor)!;
  assert.ok(hint.impostor && hint.hint);
  return [word, hint.hint.join("/")].sort().join(" + ");
};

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
    await host.settle();
    assert.equal(host.view?.round, 0, "2 players: no deal");

    const third = await server.phone();
    await third.join(host.view!.code);
    await allSee([...players, third], (v) => v.players === 3, "3 players");
    players[1].socket.emit("deal");
    await players[1].settle();
    assert.equal(players[1].view?.round, 0, "non-host can't deal");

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

  it("Undercover: anyone may go first, the undercover player too, since they don't know", async () => {
    const { players } = await dealt(3, { impostors: 1, category: 0, mode: 2 });
    let undercoverFirst = false;
    for (let round = 1; round <= 40 && !undercoverFirst; round++) {
      const cards = players.map(cardOf);
      const counts = new Map<string, number>();
      for (const c of cards) counts.set(wordOf(c)!, (counts.get(wordOf(c)!) ?? 0) + 1);
      undercoverFirst = cards.some((c) => c.first && counts.get(wordOf(c)!) === 1);
      if (!undercoverFirst) await everyoneReady(players, round);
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

  it("words don't repeat in a room until the category runs out, nor twice in a row after", async () => {
    const { players } = await dealt(3, { impostors: 1, category: NATURE, mode: 1 });
    const seen = new Set<string>();
    const pairs = pairPool(NATURE).length;
    for (let round = 1; round <= pairs; round++) {
      const pair = pairOf(players);
      assert.ok(!seen.has(pair), `round ${round} repeats ${pair}`);
      seen.add(pair);
      await everyoneReady(players, round);
    }
    assert.equal(seen.size, pairs, "used the whole category");
    const last = [...seen].at(-1);
    assert.notEqual(pairOf(players), last, "the next round starts the list again, but not with the last pair");
  });

  it("a second tap that lands after the next deal doesn't count in the new round", async () => {
    const { players } = await dealt(3);
    players[0].socket.emit("ready", true, 1);
    players[1].socket.emit("ready", true, 1);
    await allSee(players, (v) => v.ready === 2, "2 ready");
    players[2].socket.emit("ready", true, 1); // a double tap: the first deals round 2
    players[2].socket.emit("ready", true, 1);
    await onRound(players, 2);
    players[0].socket.emit("ready", true, 2);
    await allSee(players, (v) => v.ready === 1, "only the real tap in round 2");
    assert.equal(players[2].view?.youReady, false);
  });

  it("pages from before rounds were sent still move on", async () => {
    const { players } = await dealt(3);
    for (const p of players) p.socket.emit("ready", true);
    await onRound(players, 2);
  });

  it("someone who joins mid-round sits out, holds the next round, then gets a card", async () => {
    const { code, players } = await dealt(3);
    const late = await server.phone();
    await late.join(code);
    await late.until((v) => v.round === 1, "late joiner sees round 1");
    assert.equal(late.view?.card, null, "no card this round");
    for (const p of players) p.socket.emit("ready", true);
    // Seeing 3 ready (and not round 2) means the last of those taps didn't deal.
    await allSee(players, (v) => v.ready === 3 && v.players === 4, "3 of 4 ready");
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

  it("a phone that reconnects is back in its seat before the taps it sent meanwhile are read", async () => {
    const { code, players } = await dealt(3);
    const [a, b, c] = players;
    c.socket.close();
    await a.until((v) => v.online === 2, "one offline");
    // Like the page: it names its seat when connecting, and a tap made while the connection was down
    // is sent as soon as it connects, before the page's join.
    const back = connect(server.url, { transports: ["websocket"], forceNew: true, reconnection: false, auth: { player: c.id, code } });
    back.emit("ready", true, 1);
    a.socket.emit("ready", true, 1);
    b.socket.emit("ready", true, 1);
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

  it("an offline phone holds the round; ready players can choose not to wait", async () => {
    const { players } = await dealt(5);
    const [gone, ...here] = players.slice().reverse();
    gone.socket.close();
    await allSee(here, (v) => v.online === 4, "one offline");

    here[0].socket.emit("skip"); // not everyone online is ready yet
    for (const p of here.slice(0, 3)) p.socket.emit("ready", true);
    await allSee(here, (v) => v.ready === 3, "3 ready");
    here[0].socket.emit("skip");
    await here[0].settle();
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
    await players[0].leave(code);
    await players[1].until((v) => v.players === 2 && v.host, "second player is host");
    await players[1].leave(code);
    await players[2].leave(code);
    const p = await server.phone();
    assert.deepEqual(await p.join(code), { ok: false, error: "not_found" });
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
    const host = players[0];
    const other = await host.create(CLASSIC); // same connection, new room
    assert.ok(other.ok);
    await players[1].until((v) => v.players === 2, "the host left the first room at once");
    const loner = await server.phone();
    const first = await loner.create(CLASSIC);
    assert.ok(first.ok);
    assert.deepEqual(await loner.join(code), { ok: true });
    const probe = await server.phone();
    assert.deepEqual(await probe.join(first.code), { ok: false, error: "not_found" }, "the empty room is gone");
  });
});

describe("room limit", () => {
  it("one connection holds one player: switching ids inside a room keeps the room", async () => {
    const { code, players } = await lobby(1);
    const raw = players[0].socket;
    for (let i = 0; i < 40; i++) await raw.emitWithAck("join", { player: `switching-id-${i}`, code });
    const friend = await server.phone();
    assert.deepEqual(await friend.join(code), { ok: true });
    await friend.until((v) => v.players === 2, "the room has the friend and the last id only");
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
    raw.emit("skip");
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
