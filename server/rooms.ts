// Online games. Each room lives in this server's memory, and the server deals the cards,
// so a phone only ever receives its own card. Rooms are lost when the server restarts.
//
// A room plays one game: Impostor, or Thieves & Police (server/thieves.ts runs those). Players have
// no seats: whoever opens the room's link or code is added to it. The phone that created the room is
// its host and runs the game: in Impostor it deals every round, to the players online at that
// moment. A phone that goes offline (locked screen, lost signal) keeps its place and its card, and is
// taken out if it stays away. When the host leaves, the game ends for everyone.

import { randomInt } from "node:crypto";
import type { Server as HttpServer } from "node:http";
import { Server, type Socket } from "socket.io";
import { MIN_PLAYERS, makeCard, maxImpostors, pairPool, shuffle, type Card } from "../lib/engine";
import {
  CODE_LENGTH,
  MAX_ROOM_PLAYERS,
  normalizeCode,
  parseSettings,
  type ClientToServer,
  type RoomSettings,
  type RoomView,
  type Seat,
  type ServerToClient,
} from "../lib/protocol";
import { parseThievesSettings, type ThievesView } from "../lib/thieves";
import { Thieves } from "./thieves";

const OFFLINE_REMOVE_MS = 15 * 60_000; // default: a phone offline this long is taken out of the room
const MAX_ROOMS = 5000; // fewer than the 9,000 game codes, so newCode always finds a free one

type Player = { sockets: Set<string>; removeTimer: NodeJS.Timeout | null };
type Base = {
  code: string;
  host: string; // the player id that created the room
  players: Map<string, Player>; // by player id, in join order
};
type ImpostorRoom = Base & {
  game: "impostor";
  settings: RoomSettings;
  round: number;
  impostors: number;
  cards: Map<string, Card>; // this round's cards, by player id
  deck: number[]; // indexes of word pairs not used yet in this room
  lastPair: number; // index of the pair dealt last, -1 before the first deal
};
type ThievesRoom = Base & { game: "thieves"; thieves: Thieves };
type Room = ImpostorRoom | ThievesRoom;
type SocketData = { room?: string; player?: string };
type ClientSocket = Socket<ClientToServer, ServerToClient, Record<string, never>, SocketData>;

const random = () => randomInt(2 ** 32) / 2 ** 32;
const isId = (v: unknown): v is string => typeof v === "string" && /^[A-Za-z0-9_-]{8,64}$/.test(v);

export type RoomsOptions = {
  offlineRemoveMs?: number;
  maxRooms?: number;
  // Sites whose pages may connect, e.g. "https://ominigames.vercel.app"; * matches one name part.
  // Empty: any site. The server's own address is always allowed.
  allowedOrigins?: string[];
  log?: (message: string) => void; // default console.warn
  second?: number; // milliseconds in a second of Thieves & Police's clock (default 1000; tests make it short)
};

// ALLOWED_ORIGINS entries as patterns: "https://impostor-*-ogomxr.vercel.app/" becomes
// /^https:\/\/impostor-[^./]+-ogomxr\.vercel\.app$/. An entry that isn't a site address throws, so a
// typo stops the server from starting (Render then keeps the last good one) instead of quietly
// refusing the site.
export function originPatterns(list: string[]): RegExp[] {
  return list
    .map((o) => o.trim().toLowerCase().replace(/\/+$/, ""))
    .filter(Boolean)
    .map((o) => {
      if (!/^https?:\/\/[a-z0-9*-]+(\.[a-z0-9*-]+)*(:\d{1,5})?$/.test(o))
        throw new Error(`ALLOWED_ORIGINS: "${o}" should be a site address like https://ominigames.vercel.app`);
      return new RegExp("^" + o.replace(/[.+?^${}()|[\]\\/]/g, "\\$&").replace(/\*/g, "[^./]+") + "$");
    });
}

export function startRooms(
  httpServer: HttpServer,
  { offlineRemoveMs = OFFLINE_REMOVE_MS, maxRooms = MAX_ROOMS, allowedOrigins = [], log = console.warn, second = 1000 }: RoomsOptions = {},
) {
  const patterns = originPatterns(allowedOrigins);
  const refused = new Set<string>(); // sites already logged
  const allowed = (origin: string | undefined, host: string | undefined) =>
    !origin || // not a browser (tests, health checks)
    patterns.length === 0 ||
    patterns.some((p) => p.test(origin)) ||
    origin.replace(/^https?:\/\//, "") === host; // the server's own pages
  const io = new Server<ClientToServer, ServerToClient, Record<string, never>, SocketData>(httpServer, {
    // Short heartbeats, so a phone that loses its connection shows as offline within about 20 seconds.
    pingInterval: 10_000,
    pingTimeout: 10_000,
    maxHttpBufferSize: 10_000, // every real message is a few hundred bytes
    // Browsers send CORS checks for the HTTP fallback; WebSockets skip CORS, so allowRequest checks both.
    cors: { origin: patterns.length ? patterns : true },
    allowRequest: (req, done) => {
      // JSONP polling (?j=) is refused: socket.io-client never uses it, and its <script> requests
      // carry no Origin, which would let any site past the check.
      if (new URL(req.url ?? "/", "http://x").searchParams.has("j")) return done(null, false);
      const { origin, host } = req.headers;
      const ok = allowed(origin, host);
      // Once per site, so a site missing from ALLOWED_ORIGINS shows up in the server's log.
      if (!ok && origin && !refused.has(origin) && refused.size < 100) {
        refused.add(origin);
        log(`Refused a connection from ${origin}: it isn't in ALLOWED_ORIGINS`);
      }
      done(null, ok);
    },
  });
  const rooms = new Map<string, Room>();
  const isOnline = (p: Player) => p.sockets.size > 0;
  const onlineIds = (room: Room) => [...room.players].filter(([, p]) => isOnline(p)).map(([id]) => id);

  // 4 digits, 1000 to 9999
  function newCode() {
    for (;;) {
      const code = String(randomInt(10 ** (CODE_LENGTH - 1), 10 ** CODE_LENGTH));
      if (!rooms.has(code)) return code;
    }
  }

  function view(room: Room, id: string): RoomView | ThievesView {
    const online = onlineIds(room);
    if (room.game === "thieves") return room.thieves.view(id, { code: room.code, host: id === room.host, hostOnline: online.includes(room.host) });
    return {
      game: "impostor",
      code: room.code,
      settings: room.settings,
      round: room.round,
      players: room.players.size,
      online: online.length,
      impostors: room.round ? room.impostors : Math.min(room.settings.impostors, maxImpostors(online.length)),
      host: id === room.host,
      hostOnline: online.includes(room.host),
      card: room.cards.get(id) ?? null,
      ready: 0,
      youReady: false,
      skippable: 0,
    };
  }

  function broadcast(room: Room) {
    for (const [id, p] of room.players) {
      const v = view(room, id);
      for (const sid of p.sockets) io.to(sid).emit("room", v);
    }
  }

  function deal(room: ImpostorRoom, ids: string[]) {
    const pairs = pairPool(room.settings.category);
    // Words don't repeat in a room until the list runs out, and never twice in a row.
    if (room.deck.length === 0) {
      room.deck = shuffle([...pairs.keys()], random);
      const next = room.deck.length - 1;
      if (next > 0 && room.deck[next] === room.lastPair) [room.deck[0], room.deck[next]] = [room.deck[next], room.deck[0]];
    }
    room.lastPair = room.deck.pop()!;
    let [word, alt] = pairs[room.lastPair];
    if (random() < 0.5) [word, alt] = [alt, word];
    const order = shuffle([...ids], random);
    const k = Math.min(room.settings.impostors, maxImpostors(ids.length));
    const impostors = new Set(order.slice(0, k));
    room.cards = new Map(ids.map((id) => [id, makeCard(room.settings.mode, word, alt, impostors.has(id))]));
    room.impostors = k;
    room.round += 1;
  }

  // The host deals the next round to everyone online. `round` is the round on the host's screen, so a
  // second tap that lands after the deal doesn't skip a round.
  function dealNext(room: Room, id: string, round: unknown) {
    if (room.game !== "impostor" || id !== room.host || round !== room.round) return;
    const ids = onlineIds(room);
    if (ids.length < MIN_PLAYERS) return;
    deal(room, ids);
    broadcast(room);
  }

  // `asking`: the connection that asked to leave, which still needs to hear back.
  function removePlayer(room: Room, id: string, asking?: string) {
    const p = room.players.get(id);
    if (!p || rooms.get(room.code) !== room) return;
    if (id === room.host) return endRoom(room, asking);
    if (p.removeTimer) clearTimeout(p.removeTimer);
    room.players.delete(id);
    if (room.game === "thieves") room.thieves.removed(id); // out of the game too
    broadcast(room);
  }

  // The host has left: the game is over for everyone. Each phone is told, and its connection is
  // closed too, so pages from before "ended" reconnect, find the game gone, and say it has ended.
  function endRoom(room: Room, asking?: string) {
    rooms.delete(room.code);
    if (room.game === "thieves") room.thieves.stop();
    for (const p of room.players.values()) {
      if (p.removeTimer) clearTimeout(p.removeTimer);
      for (const sid of p.sockets) {
        const s = io.sockets.sockets.get(sid);
        if (!s) continue;
        s.data = {};
        s.emit("ended", { code: room.code });
        if (sid !== asking) s.conn.close();
      }
    }
  }

  // The socket's player, if it has one in a room that still exists.
  function seatOf(socket: ClientSocket) {
    const { room: code, player: id } = socket.data;
    const room = code ? rooms.get(code) : undefined;
    const player = id ? room?.players.get(id) : undefined;
    return room && player && id ? { room, id, player } : null;
  }

  // A disconnected socket stops speaking for its player, who keeps their place while offline.
  function detach(socket: ClientSocket) {
    const seat = seatOf(socket);
    socket.data = {};
    if (!seat) return;
    seat.player.sockets.delete(socket.id);
    if (isOnline(seat.player)) return;
    // unref: a pending removal never keeps the process alive on its own
    seat.player.removeTimer = setTimeout(() => removePlayer(seat.room, seat.id), offlineRemoveMs).unref();
    broadcast(seat.room);
  }

  function attach(socket: ClientSocket, room: Room, id: string) {
    const old = seatOf(socket);
    socket.data = { room: room.code, player: id };
    let p = room.players.get(id);
    if (!p) {
      p = { sockets: new Set(), removeTimer: null };
      room.players.set(id, p);
    }
    if (p.removeTimer) clearTimeout(p.removeTimer);
    p.removeTimer = null;
    p.sockets.add(socket.id);
    // A socket that takes another seat has given up the old one (phones leave on a new connection),
    // so that player goes at once: one connection can't leave players behind in many rooms. Only
    // after the new seat is taken, so a room isn't emptied and closed by a switch inside it.
    if (!old || (old.room === room && old.id === id)) return;
    old.player.sockets.delete(socket.id);
    if (!isOnline(old.player)) removePlayer(old.room, old.id);
  }

  // At the limit, close the oldest game nobody is connected to (rooms keep creation order), so a
  // pile of abandoned rooms can't block every new game until their offline timers run out.
  function dropIdleRoom() {
    for (const room of rooms.values()) {
      if ([...room.players.values()].some(isOnline)) continue;
      for (const p of room.players.values()) if (p.removeTimer) clearTimeout(p.removeTimer);
      if (room.game === "thieves") room.thieves.stop();
      rooms.delete(room.code);
      return true;
    }
    return false;
  }

  io.on("connection", (socket) => {
    socket.data = {};
    // A phone that reconnects names its seat as it connects, so it is back in it before anything it
    // sent while the connection was down is read (that arrives before its join, and would be ignored).
    const seat = (socket.handshake.auth ?? {}) as Partial<Seat>;
    const back = typeof seat.code === "string" ? rooms.get(normalizeCode(seat.code)) : undefined;
    if (back && isId(seat.player) && back.players.has(seat.player)) {
      attach(socket, back, seat.player);
      broadcast(back);
    }
    const current = () => {
      const { room: code, player: id } = socket.data;
      const room = code ? rooms.get(code) : undefined;
      return room && id && room.players.has(id) ? { room, id } : null;
    };

    socket.on("create", (a, reply) => {
      if (typeof reply !== "function") return;
      const game = a?.game ?? "impostor"; // pages from before name no game
      const impostor = game === "impostor" ? parseSettings(a?.settings) : null;
      const thieves = game === "thieves" ? parseThievesSettings(a?.settings) : null;
      if ((!impostor && !thieves) || !isId(a?.player)) return reply({ ok: false, error: "bad_request" });
      if (rooms.size >= maxRooms && !dropIdleRoom()) return reply({ ok: false, error: "busy" });
      const base: Base = { code: newCode(), host: a.player, players: new Map() };
      let room: Room;
      if (thieves) {
        const r = { ...base, game: "thieves" } as ThievesRoom;
        r.thieves = new Thieves(thieves, a.player, {
          changed: () => rooms.get(r.code) === r && broadcast(r),
          online: (id) => !!r.players.get(id) && isOnline(r.players.get(id)!),
          ids: () => [...r.players.keys()],
          random,
          second,
        });
        room = r;
      } else room = { ...base, game: "impostor", settings: impostor!, round: 0, impostors: 0, cards: new Map(), deck: [], lastPair: -1 };
      rooms.set(room.code, room);
      attach(socket, room, a.player);
      reply({ ok: true, code: room.code });
      broadcast(room);
    });

    // Also sent again after every reconnect, so it must be safe to repeat.
    socket.on("join", (a, reply) => {
      if (typeof reply !== "function") return;
      if (!isId(a?.player) || typeof a?.code !== "string") return reply({ ok: false, error: "bad_request" });
      const room = rooms.get(normalizeCode(a.code));
      // Pages from before can only show Impostor: for them, other games don't exist.
      const can = Array.isArray(a.can) ? a.can : ["impostor"];
      if (!room || !can.includes(room.game)) return reply({ ok: false, error: "not_found" });
      if (!room.players.has(a.player) && room.players.size >= MAX_ROOM_PLAYERS) return reply({ ok: false, error: "full" });
      attach(socket, room, a.player);
      reply({ ok: true });
      broadcast(room);
    });

    // Host only. Pages from before the host dealt every round send no round: they deal the first one.
    socket.on("deal", (round) => {
      const c = current();
      if (c) dealNext(c.room, c.id, round ?? 0);
    });

    // From pages from before the host dealt every round, where everyone tapped Next round: the host's
    // tap deals, the others' do nothing.
    socket.on("ready", (on, round) => {
      const c = current();
      if (c?.room.game === "impostor" && on === true) dealNext(c.room, c.id, round ?? c.room.round);
    });

    // Thieves & Police: a name, a choice, and the host's Next (server/thieves.ts checks them).
    socket.on("name", (a, reply) => {
      if (typeof reply !== "function") return;
      const c = current();
      const name = c?.room.game === "thieves" ? c.room.thieves.setName(c.id, a?.name) : undefined;
      reply(name === undefined ? { ok: false, error: "bad_request" } : { ok: true, name });
    });
    socket.on("pick", (a) => {
      const c = current();
      if (c?.room.game === "thieves") c.room.thieves.pick(c.id, a?.id, a?.seat);
    });
    socket.on("next", (id) => {
      const c = current();
      if (c?.room.game === "thieves") c.room.thieves.next(c.id, id);
    });

    // The message names the seat, which may be one this socket lost while reconnecting.
    socket.on("leave", (a, reply) => {
      const named = isId(a?.player) && typeof a?.code === "string" ? rooms.get(normalizeCode(a.code)) : undefined;
      const c = named?.players.has(a.player) ? { room: named, id: a.player } : current();
      if (c) {
        for (const sid of c.room.players.get(c.id)!.sockets) {
          const s = io.sockets.sockets.get(sid);
          if (s) s.data = {};
        }
        removePlayer(c.room, c.id, socket.id);
      }
      detach(socket); // and any other seat this connection still holds
      if (typeof reply === "function") reply();
    });

    socket.on("disconnect", () => detach(socket));
  });

  return io;
}
