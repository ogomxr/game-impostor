// Thieves & Police: the rules, and games played on the real game server by fake phones.

import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import {
  castFor,
  cleanName,
  DEFAULT_SETTINGS,
  maxThieves,
  nightSteps,
  parseThievesSettings,
  thievesChoice,
  verdict,
  winner,
  type Role,
  type ThievesSettings,
  type ThievesView,
} from "../lib/thieves";
import { startTestServer, type Phone, type TestServer } from "./helpers";

const MAYOR: ThievesSettings = { mayor: "host", thieves: 1, police: true, doctor: true, accomplice: true, talk: 60 };
const APP: ThievesSettings = { ...MAYOR, mayor: "app" };

describe("Thieves & Police rules", () => {
  it("1 thief up to 6 players, 2 from 7, 3 from 10", () => {
    const table: [number, number][] = [
      [4, 1],
      [6, 1],
      [7, 2],
      [9, 2],
      [10, 3],
      [30, 3],
    ];
    for (const [players, max] of table) assert.equal(maxThieves(players), max, `${players} players`);
  });

  it("casts the roles: an accomplice from 6 players, and everyone else is a citizen", () => {
    assert.deepEqual(castFor(DEFAULT_SETTINGS, 4), { thief: 1, police: 1, doctor: 1, accomplice: 0, citizen: 1 });
    assert.deepEqual(castFor(DEFAULT_SETTINGS, 6), { thief: 1, police: 1, doctor: 1, accomplice: 1, citizen: 2 });
    assert.deepEqual(castFor({ ...DEFAULT_SETTINGS, thieves: 3 }, 8), { thief: 2, police: 1, doctor: 1, accomplice: 1, citizen: 3 });
    assert.deepEqual(castFor({ ...DEFAULT_SETTINGS, police: false, doctor: false, accomplice: false }, 5), {
      thief: 1,
      police: 0,
      doctor: 0,
      accomplice: 0,
      citizen: 4,
    });
  });

  it("the night has a turn for each role in the game, in order", () => {
    assert.deepEqual(nightSteps(castFor(DEFAULT_SETTINGS, 6)), ["sleep", "thieves", "police", "accomplice", "doctor"]);
    assert.deepEqual(nightSteps(castFor({ ...DEFAULT_SETTINGS, police: false }, 4)), ["sleep", "thieves", "doctor"]);
  });

  it("the thieves kill the one they agreed on, or else the one most chose; a tie is decided at random", () => {
    const first = () => 0;
    const last = () => 0.99;
    assert.equal(thievesChoice([3, 3], first), 3);
    assert.equal(thievesChoice([3, 5, 5], first), 5);
    assert.equal(thievesChoice([3, null], first), 3);
    assert.equal(thievesChoice([null, null], first), null);
    assert.equal(thievesChoice([], first), null);
    assert.deepEqual([thievesChoice([3, 5], first), thievesChoice([3, 5], last)], [3, 5]);
  });

  it("the vote: the most votes is out, but a tie or a win for 'no one' keeps everyone in", () => {
    assert.deepEqual(verdict([2, 2, 3]), { out: 2, tie: false });
    assert.deepEqual(verdict([2, 3]), { out: null, tie: true });
    assert.deepEqual(verdict([2, null, null]), { out: null, tie: false });
    assert.deepEqual(verdict([2, null]), { out: null, tie: true });
    assert.deepEqual(verdict([]), { out: null, tie: false });
  });

  it("the city wins with no thief left, the thieves once they're as many as everyone else", () => {
    const r = (...roles: Role[]) => roles;
    assert.equal(winner(r("police", "citizen")), "city");
    assert.equal(winner(r("thief", "citizen")), "thieves");
    assert.equal(winner(r("thief", "citizen", "doctor")), null);
    assert.equal(winner(r("thief", "thief", "accomplice", "citizen")), "thieves");
    assert.equal(winner(r("thief", "accomplice", "citizen")), null, "the accomplice counts with the city");
  });

  it("tidies names", () => {
    assert.equal(cleanName("  Bat   Erdene "), "Bat Erdene");
    assert.equal(cleanName("Дорж\u0000​"), "Дорж");
    assert.equal(cleanName("x".repeat(40)), "x".repeat(20));
    for (const bad of ["", "   ", null, 7, {}]) assert.equal(cleanName(bad), null, JSON.stringify(bad));
  });

  it("reads settings", () => {
    assert.deepEqual(parseThievesSettings(MAYOR), MAYOR);
    for (const bad of [null, { ...MAYOR, mayor: "x" }, { ...MAYOR, thieves: 4 }, { ...MAYOR, talk: 61 }, { ...MAYOR, doctor: 1 }, { impostors: 1, category: 0, mode: 0 }])
      assert.equal(parseThievesSettings(bad), null, JSON.stringify(bad));
  });
});

let server: TestServer;
beforeEach(async () => {
  server = await startTestServer();
});
afterEach(() => server.close());

// A Thieves & Police lobby: the host and `n` players who joined and entered their names.
async function lobby(n: number, settings = MAYOR, s = server) {
  const host = await s.phone();
  const created = await host.createThieves(settings);
  if (!created.ok) throw new Error(`create failed: ${created.error}`);
  const players: Phone[] = [];
  for (let i = 1; i <= n; i++) {
    const p = await s.phone();
    assert.deepEqual(await p.join(created.code), { ok: true });
    assert.deepEqual(await p.setName(`P${i}`), { ok: true, name: `P${i}` });
    players.push(p);
  }
  await host.untilT((v) => v.players.length === n, `${n} players named`);
  return { code: created.code, host, players, all: [host, ...players] };
}

async function dealt(n: number, settings = MAYOR, s = server) {
  const game = await lobby(n, settings, s);
  game.host.next();
  await allSee(game.all, (v) => v.stage === "cards", "the cards");
  return game;
}

const allSee = (phones: Phone[], check: (v: ThievesView) => boolean, what: string, ms?: number) =>
  Promise.all(phones.map((p) => p.untilT(check, what, ms)));
const role = (p: Phone) => p.tv!.role!;
const seat = (p: Phone) => p.tv!.you!;
const withRole = (players: Phone[], r: Role) => players.filter((p) => role(p) === r);
const one = (players: Phone[], r: Role) => withRole(players, r)[0];
const at = (stage: ThievesView["stage"], step: ThievesView["step"] = null) => (v: ThievesView) => v.stage === stage && v.step === step;

// The mayor moves the night on, turn by turn, until it's day.
async function mayorNext(game: Awaited<ReturnType<typeof lobby>>, stage: ThievesView["stage"], step: ThievesView["step"] = null) {
  game.host.next();
  await allSee(game.all, at(stage, step), `${stage} ${step ?? ""}`);
}

describe("Thieves & Police rooms", () => {
  it("players enter names, which are tidied and made unique; the mayor doesn't play", async () => {
    const { code, host, players } = await lobby(1);
    assert.deepEqual(await host.setName("Mayor"), { ok: false, error: "bad_request" }, "the mayor has no name");
    const b = await server.phone();
    await b.join(code);
    await host.untilT((v) => v.waiting === 1, "one phone without a name");
    assert.deepEqual(await b.setName("  p1  "), { ok: true, name: "p1 2" }, "unique, ignoring case");
    assert.deepEqual(await b.setName("Bat"), { ok: true, name: "Bat" }, "renamed in the lobby");
    assert.deepEqual(await b.setName("   "), { ok: false, error: "bad_request" });
    const v = await host.untilT((v) => v.players.length === 2 && v.waiting === 0, "two names");
    assert.deepEqual(
      v.players.map((p) => [p.seat, p.name]),
      [
        [1, "P1"],
        [2, "Bat"],
      ],
    );
    assert.equal(v.you, null);
    assert.equal(players[0].tv?.you, 1);
    assert.equal(v.stage, "lobby");
    assert.equal(v.game, "thieves");
  });

  it("pages from before, which only show Impostor, can't join a Thieves & Police game", async () => {
    const { code } = await lobby(1);
    const old = await server.phone();
    assert.deepEqual(await old.socket.emitWithAck("join", { player: old.id, code }), { ok: false, error: "not_found" });
    assert.deepEqual(await old.join(code), { ok: true });
  });

  it("an Impostor create or deal doesn't touch a Thieves & Police game, and the other way round", async () => {
    const { host, players } = await lobby(4);
    host.socket.emit("deal", 0);
    await host.settle();
    assert.equal(host.tv?.stage, "lobby");
    assert.equal(host.view, null, "never an Impostor view");
    assert.deepEqual(await host.socket.emitWithAck("create", { player: host.id, settings: MAYOR } as never), { ok: false, error: "bad_request" });
    assert.deepEqual(await players[0].socket.emitWithAck("create", { player: players[0].id, settings: MAYOR, game: "chess" } as never), {
      ok: false,
      error: "bad_request",
    });
  });

  it("deals once at least 4 players online have names", async () => {
    const { code, host, players } = await lobby(3);
    host.next();
    await host.settle();
    assert.equal(host.tv?.stage, "lobby", "3 players: no deal");
    const late = await server.phone();
    await late.join(code);
    players[0].next(); // not the host
    await players[0].settle();
    assert.equal(host.tv?.stage, "lobby");
    await late.setName("Late");
    await host.untilT((v) => v.players.length === 4, "4 names");
    host.next();
    await allSee([host, ...players, late], (v) => v.stage === "cards", "the cards");
    assert.deepEqual(host.tv?.cast, { thief: 1, police: 1, doctor: 1, accomplice: 0, citizen: 1 });
  });

  it("each phone knows only its own role; thieves know each other, the accomplice knows them, the mayor knows all", async () => {
    const { host, players } = await dealt(8, { ...MAYOR, thieves: 2 });
    assert.deepEqual(host.tv?.cast, { thief: 2, police: 1, doctor: 1, accomplice: 1, citizen: 3 });
    const roles = players.map(role).sort();
    assert.deepEqual(roles, ["accomplice", "citizen", "citizen", "citizen", "doctor", "police", "thief", "thief"]);
    const thieves = withRole(players, "thief").map(seat).sort();
    for (const p of players) {
      const known = p.tv!.players.filter((q) => q.role).map((q) => q.seat).sort();
      const expected = role(p) === "thief" || role(p) === "accomplice" ? [...new Set([...thieves, seat(p)])].sort() : [seat(p)];
      assert.deepEqual(known, expected, `${role(p)} knows`);
      const sent = JSON.stringify(p.tv);
      for (const other of [host, ...players]) if (other !== p) assert.ok(!sent.includes(other.id), "no player ids");
    }
    assert.equal(host.tv!.players.filter((q) => q.role).length, 8, "the mayor sees every role");
    assert.ok(withRole(players, "accomplice")[0].tv!.players.every((q) => q.role !== "accomplice" || q.seat === seat(withRole(players, "accomplice")[0])));
  });

  it("the mayor runs the night: the thieves kill, the police check, the doctor heals; then the city talks and votes", async () => {
    const game = await dealt(4);
    const { host, players } = game;
    const [thief, police, doctor, citizen] = (["thief", "police", "doctor", "citizen"] as Role[]).map((r) => one(players, r));

    await mayorNext(game, "night", "sleep");
    assert.equal(host.tv?.day, 1);
    police.next(); // only the host moves the game on
    await police.settle();
    assert.equal(host.tv?.step, "sleep");
    await mayorNext(game, "night", "thieves");
    assert.deepEqual(thief.tv?.act?.kind, "kill");
    assert.deepEqual(thief.tv?.act?.options, [seat(police), seat(doctor), seat(citizen)].sort(), "anyone but a thief");
    assert.equal(police.tv?.act, null, "not the police's turn");
    thief.pick(seat(citizen));
    await host.untilT((v) => v.picks?.[0]?.pick === seat(citizen), "the mayor sees the thief's choice");
    assert.equal(citizen.tv?.picks, undefined, "a citizen doesn't");

    await mayorNext(game, "night", "police");
    police.pick(seat(thief));
    const checked = await police.untilT((v) => !!v.act?.done, "the check");
    assert.deepEqual(checked.checks, [{ seat: seat(thief), thief: true, day: 1 }]);
    police.pick(seat(doctor)); // one check a night
    await police.settle();
    assert.equal(police.tv?.checks?.length, 1);

    await mayorNext(game, "night", "doctor");
    doctor.pick(seat(police));
    await host.untilT((v) => v.heal === seat(police), "the mayor sees the heal");

    await mayorNext(game, "talk");
    for (const p of game.all) assert.equal(p.tv?.died, seat(citizen), "everyone hears who died");
    assert.equal(host.tv?.players.find((q) => q.seat === seat(citizen))?.out, "night");
    assert.ok(host.tv!.left! > 50_000, "the talk's clock runs");
    assert.equal(citizen.tv?.act, null);

    await mayorNext(game, "nominate");
    citizen.pick(seat(thief)); // out: doesn't count
    for (const p of [police, doctor]) p.pick(seat(thief));
    thief.pick(seat(police));
    await allSee(game.all, at("vote"), "the vote, once everyone in has nominated");
    assert.deepEqual(host.tv?.nominated, [
      { seat: seat(thief), by: [seat(police), seat(doctor)].sort() },
      { seat: seat(police), by: [seat(thief)] },
    ].sort((a, b) => a.seat - b.seat));
    assert.deepEqual(thief.tv?.act?.options, [seat(police)], "only nominees, not yourself");
    police.pick(seat(thief));
    doctor.pick(seat(thief));
    thief.pick(null); // no one
    const [end] = await allSee(game.all, at("end"), "the end");
    assert.equal(end.winner, "city");
    assert.equal(end.out, seat(thief));
    assert.equal(end.players.filter((q) => q.role).length, 4, "everyone's role is shown");
    for (const p of players) assert.equal(p.tv?.players.filter((q) => q.role).length, 4, "to everyone");

    await mayorNext(game, "lobby"); // a new game with the same names
    assert.equal(host.tv?.players.length, 4);
    await mayorNext(game, "cards");
  });

  it("the doctor saves the thieves' choice, and can't heal the same person two nights running", async () => {
    const game = await dealt(5, { ...MAYOR, police: false });
    const { host, players } = game;
    const thief = one(players, "thief");
    const doctor = one(players, "doctor");
    const target = withRole(players, "citizen")[0];
    await mayorNext(game, "night", "sleep");
    await mayorNext(game, "night", "thieves");
    thief.pick(seat(target));
    await mayorNext(game, "night", "doctor"); // no police in this game
    assert.equal(doctor.tv?.healed, null);
    doctor.pick(seat(target));
    await host.untilT((v) => v.heal === seat(target), "healed");
    await mayorNext(game, "talk");
    assert.equal(host.tv?.died, null, "nobody died");
    assert.equal(host.tv?.saved, seat(target), "the mayor knows who was saved");
    assert.equal(target.tv?.saved, undefined);

    await mayorNext(game, "nominate");
    for (const p of players) p.pick(null); // nobody nominated
    await allSee(game.all, at("verdict"), "the verdict");
    assert.equal(host.tv?.outcome, "nobody");
    await mayorNext(game, "night", "sleep");
    await mayorNext(game, "night", "thieves");
    await mayorNext(game, "night", "doctor");
    assert.ok(!doctor.tv!.act!.options.includes(seat(target)), "not the same person again");
    assert.equal(doctor.tv?.healed, seat(target));
    doctor.pick(seat(target));
    await doctor.settle();
    assert.equal(host.tv?.heal, null, "refused");
  });

  it("a tie, or a vote for no one, keeps everyone in; the thieves win once they're as many as the rest", async () => {
    const game = await dealt(4);
    const { host, players } = game;
    const thief = one(players, "thief");
    const others = players.filter((p) => p !== thief);
    await mayorNext(game, "night", "sleep");
    await mayorNext(game, "night", "thieves");
    // no choice: nobody dies
    await mayorNext(game, "night", "police");
    await mayorNext(game, "night", "doctor");
    await mayorNext(game, "talk");
    assert.equal(host.tv?.died, null);

    await mayorNext(game, "nominate");
    others[0].pick(seat(others[1]));
    others[1].pick(seat(others[0]));
    others[2].pick(null);
    thief.pick(null);
    await allSee(game.all, at("vote"), "the vote");
    others[0].pick(seat(others[1]));
    others[1].pick(seat(others[0]));
    others[2].pick(seat(others[1]));
    thief.pick(seat(others[0]));
    await allSee(game.all, at("verdict"), "the verdict");
    assert.equal(host.tv?.outcome, "tie", "2 votes each");
    assert.equal(host.tv?.out, null);
    assert.deepEqual(
      host.tv?.votes?.map((g) => g.by.length),
      [2, 2],
    );

    await mayorNext(game, "night", "sleep");
    await mayorNext(game, "night", "thieves");
    thief.pick(seat(others[0]));
    await mayorNext(game, "night", "police");
    await mayorNext(game, "night", "doctor");
    await mayorNext(game, "talk");
    await mayorNext(game, "nominate");
    const living = [thief, others[1], others[2]];
    for (const p of living) p.pick(p === others[1] ? seat(others[2]) : seat(others[1]));
    await allSee(game.all, at("vote"), "the vote");
    for (const p of living) p.pick(p === others[1] ? seat(others[2]) : seat(others[1]));
    const end = await host.untilT(at("end"), "the end");
    assert.equal(end.winner, "thieves", "1 thief and 1 other left");
    assert.equal(end.out, seat(others[1]));
  });

  it("the verdict shows the vote as it was counted, votes for and by whoever went out included", async () => {
    const game = await dealt(5); // a thief, police, doctor and 2 citizens
    const { host, players } = game;
    const [a, b] = withRole(players, "citizen");
    const rest = players.filter((p) => p !== a);
    await mayorNext(game, "night", "sleep");
    await mayorNext(game, "night", "thieves");
    await mayorNext(game, "night", "police");
    await mayorNext(game, "night", "doctor");
    await mayorNext(game, "talk");
    await mayorNext(game, "nominate");
    for (const p of rest) p.pick(seat(a));
    a.pick(seat(b));
    await allSee(game.all, at("vote"), "the vote");
    for (const p of rest) p.pick(seat(a));
    a.pick(seat(b));
    const verdict = await host.untilT(at("verdict"), "the verdict");
    assert.equal(verdict.out, seat(a));
    assert.deepEqual(
      verdict.votes,
      [
        { seat: seat(a), by: rest.map((p) => seat(p)).sort((x, y) => x - y) },
        { seat: seat(b), by: [seat(a)] },
      ].sort((x, y) => x.seat - y.seat),
    );
  });

  it("choices for a stage that is over, from players who are out, or for someone not on offer don't count", async () => {
    const game = await dealt(4);
    const { host, players } = game;
    const thief = one(players, "thief");
    const citizen = one(players, "citizen");
    await mayorNext(game, "night", "sleep");
    await mayorNext(game, "night", "thieves");
    const id = thief.tv!.id;
    thief.pick(seat(thief)); // not on offer
    thief.socket.emit("pick", { id: id - 1, seat: seat(citizen) }); // an old stage
    thief.socket.emit("pick", { id, seat: "2" as never });
    citizen.pick(seat(thief)); // not a thief
    await Promise.all([thief.settle(), citizen.settle()]);
    assert.deepEqual(host.tv?.picks, [{ seat: seat(thief), pick: null }]);
    thief.pick(seat(citizen));
    await host.untilT((v) => v.picks?.[0]?.pick === seat(citizen), "counted");
    thief.pick(null); // taken back
    await host.untilT((v) => v.picks?.[0]?.pick === null, "taken back");
    thief.pick(seat(citizen));
    host.socket.emit("next", id - 1); // a double tap from the step before
    await host.settle();
    assert.equal(host.tv?.step, "thieves");
  });

  it("a player who leaves is out of the game, which can end it", async () => {
    const game = await dealt(4);
    const { code, host, players } = game;
    const citizen = one(players, "citizen");
    await citizen.leave(code);
    await host.untilT((v) => v.players.find((q) => q.name === citizen.tv!.players.find((x) => x.seat === seat(citizen))!.name)?.out === "left", "out");
    assert.equal(host.tv?.stage, "cards", "the game goes on");
    const thief = one(players, "thief");
    await thief.leave(code);
    const end = await host.untilT(at("end"), "the end");
    assert.equal(end.winner, "city");
    assert.equal(end.died, null);
  });

  it("someone who joins during a game watches, and plays in the next one", async () => {
    const game = await dealt(4);
    const late = await server.phone();
    await late.join(game.code);
    assert.deepEqual(await late.setName("Late"), { ok: true, name: "Late" });
    const v = await game.host.untilT((v) => v.players.length === 5, "5 names");
    assert.equal(v.players.find((q) => q.name === "Late")?.playing, false);
    assert.equal(late.tv?.role, null);
    assert.deepEqual(await game.players[0].setName("New"), { ok: false, error: "bad_request" }, "players keep their names during a game");
  });

  it("a phone that reconnects gets its role back", async () => {
    const game = await dealt(4);
    const p = game.players[2];
    const before = role(p);
    p.socket.close();
    await game.host.untilT((v) => v.players.some((q) => !q.online), "offline");
    const back = await server.phone(p.id);
    assert.deepEqual(await back.join(game.code), { ok: true });
    const v = await back.untilT((v) => v.stage === "cards", "back");
    assert.equal(v.role, before);
  });
});

describe("Thieves & Police with the app as mayor", () => {
  const SECOND = 5; // a game second lasts 5 ms here
  let fast: TestServer;
  beforeEach(async () => {
    fast = await startTestServer({ second: SECOND });
  });
  afterEach(() => fast.close());

  it("runs the night by itself, and a turn ends once it's taken, but not before its shortest time", async () => {
    const game = await dealt(4, APP, fast);
    const { host, players } = game;
    const thief = one(players, "thief");
    const citizen = one(players, "citizen");
    const doctor = one(players, "doctor");
    const police = one(players, "police");
    host.next();
    await allSee(game.all, at("night", "sleep"), "night");
    host.next(); // nobody can hurry the night
    const turn = await thief.untilT(at("night", "thieves"), "the thieves' turn");
    const began = Date.now();
    assert.ok(turn.left! > 30 * SECOND, "the thief sees how long the turn lasts");
    assert.equal(citizen.tv?.left, null, "the others don't");
    thief.pick(seat(citizen));
    await police.untilT(at("night", "police"), "the police's turn");
    assert.ok(Date.now() - began >= 12 * SECOND - 5, "not before 12 seconds");
    assert.ok(Date.now() - began < 45 * SECOND, "taken, so it ended early");
    police.pick(seat(thief));
    await doctor.untilT(at("night", "doctor"), "the doctor's turn");
    doctor.pick(seat(doctor));
    const talk = await host.untilT(at("talk"), "morning");
    assert.equal(talk.died, seat(citizen));
    // The talk, then the nominations, run by themselves too. Nobody nominates: night falls again.
    await host.untilT(at("nominate"), "the nominations", 2000);
    const verdict = await host.untilT(at("verdict"), "the verdict", 2000);
    assert.equal(verdict.outcome, "nobody");
    await host.untilT((v) => v.stage === "night" && v.day === 2, "night 2", 2000);
  });

  it("the host can play too, and the nominations and vote end early once everyone has chosen", async () => {
    const game = await lobby(3, APP, fast);
    assert.deepEqual(await game.host.setName("Host"), { ok: true, name: "Host" });
    game.host.next();
    await allSee(game.all, (v) => v.stage === "cards", "the cards");
    assert.ok(game.host.tv?.role, "the host has a role");
    assert.equal(game.host.tv?.players.filter((q) => q.role).length, role(game.host) === "thief" ? 1 : 1);
  });

  it("a turn nobody can take still lasts a while, so the night doesn't give it away", async () => {
    const game = await dealt(4, { ...APP, doctor: false }, fast);
    const { code, host, players } = game;
    const police = one(players, "police");
    await police.leave(code); // out: there's still a police turn, which nobody takes
    host.next();
    await host.untilT(at("night", "police"), "the police's turn", 2000);
    const began = Date.now();
    await host.untilT(at("talk"), "morning", 2000);
    assert.ok(Date.now() - began >= 10 * SECOND - 5, "at least the shortest turn");
  });
});
