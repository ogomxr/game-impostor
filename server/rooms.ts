// Online games. Each room lives in this server's memory, and the server deals the cards,
// so a phone only ever receives its own card. Rooms are lost when the server restarts.
//
// Players have no seats: whoever opens the room's link or code is added to it.
// The host deals round 1. After that, a new round is dealt once everyone in the room has tapped
// Next round. A phone that goes offline (locked screen, lost signal) keeps its place, so the others
// wait for it; if it is really gone, any ready player can deal without it.

import { randomInt } from "node:crypto";
import type { Server as HttpServer } from "node:http";
import { Server, type Socket } from "socket.io";
import { MIN_PLAYERS, makeCard, maxImpostors, pairPool, shuffle, type Card } from "../lib/engine";
import {
  CODE_ALPHABET,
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

const OFFLINE_REMOVE_MS = 15 * 60_000; // default: a phone offline this long is taken out of the room
const MAX_ROOMS = 5000;

type Player = { sockets: Set<string>; removeTimer: NodeJS.Timeout | null };
type Room = {
  code: string;
  settings: RoomSettings;
  players: Map<string, Player>; // by player id, in join order; the first online player is the host
  round: number;
  impostors: number;
  cards: Map<string, Card>; // this round's cards, by player id
  ready: Set<string>; // player ids that tapped Next round
  deck: number[]; // indexes of word pairs not used yet in this room
  lastPair: number; // index of the pair dealt last, -1 before the first deal
};
type SocketData = { room?: string; player?: string };
type ClientSocket = Socket<ClientToServer, ServerToClient, Record<string, never>, SocketData>;

const random = () => randomInt(2 ** 32) / 2 ** 32;
const pick = <T>(items: T[]) => items[Math.floor(random() * items.length)];
const isId = (v: unknown): v is string => typeof v === "string" && /^[A-Za-z0-9_-]{8,64}$/.test(v);

export type RoomsOptions = {
  offlineRemoveMs?: number;
  maxRooms?: number;
  // Sites whose pages may connect, e.g. "https://ominigames.vercel.app"; * matches one name part.
  // Empty: any site. The server's own address is always allowed.
  allowedOrigins?: string[];
  log?: (message: string) => void; // default console.warn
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
  { offlineRemoveMs = OFFLINE_REMOVE_MS, maxRooms = MAX_ROOMS, allowedOrigins = [], log = console.warn }: RoomsOptions = {},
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

  function newCode() {
    for (;;) {
      let code = "";
      for (let i = 0; i < CODE_LENGTH; i++) code += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
      if (!rooms.has(code)) return code;
    }
  }

  // Offline players who haven't tapped Next round, if they are the only ones the round is waiting for.
  function skippable(room: Room) {
    if (room.round === 0 || room.ready.size < MIN_PLAYERS) return 0;
    let offline = 0;
    for (const [id, p] of room.players) {
      if (room.ready.has(id)) continue;
      if (isOnline(p)) return 0;
      offline++;
    }
    return offline;
  }

  function view(room: Room, id: string): RoomView {
    const online = onlineIds(room);
    return {
      code: room.code,
      settings: room.settings,
      round: room.round,
      players: room.players.size,
      online: online.length,
      impostors: room.round ? room.impostors : Math.min(room.settings.impostors, maxImpostors(online.length)),
      ready: room.ready.size,
      youReady: room.ready.has(id),
      skippable: skippable(room),
      host: online[0] === id,
      card: room.cards.get(id) ?? null,
    };
  }

  function broadcast(room: Room) {
    for (const [id, p] of room.players) {
      const v = view(room, id);
      for (const sid of p.sockets) io.to(sid).emit("room", v);
    }
  }

  function deal(room: Room, ids: string[]) {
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
    // Who goes first: someone with the word, or in Undercover anyone, because undercover players
    // don't know it themselves (otherwise going first would tell them they're safe).
    const first = pick(room.settings.mode === 2 ? order : order.slice(k));
    room.cards = new Map(ids.map((id) => [id, makeCard(room.settings.mode, word, alt, impostors.has(id), id === first)]));
    room.impostors = k;
    room.round += 1;
    room.ready.clear();
  }

  function dealIfAllReady(room: Room) {
    if (room.round === 0 || room.players.size < MIN_PLAYERS) return;
    for (const id of room.players.keys()) if (!room.ready.has(id)) return;
    deal(room, [...room.players.keys()]);
  }

  function removePlayer(room: Room, id: string) {
    const p = room.players.get(id);
    if (!p || rooms.get(room.code) !== room) return;
    if (p.removeTimer) clearTimeout(p.removeTimer);
    room.players.delete(id);
    room.ready.delete(id);
    if (room.players.size === 0) {
      rooms.delete(room.code);
      return;
    }
    dealIfAllReady(room);
    broadcast(room);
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
      const settings = parseSettings(a?.settings);
      if (!settings || !isId(a?.player)) return reply({ ok: false, error: "bad_request" });
      if (rooms.size >= maxRooms && !dropIdleRoom()) return reply({ ok: false, error: "busy" });
      const room: Room = {
        code: newCode(),
        settings,
        players: new Map(),
        round: 0,
        impostors: 0,
        cards: new Map(),
        ready: new Set(),
        deck: [],
        lastPair: -1,
      };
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
      if (!room) return reply({ ok: false, error: "not_found" });
      if (!room.players.has(a.player) && room.players.size >= MAX_ROOM_PLAYERS) return reply({ ok: false, error: "full" });
      attach(socket, room, a.player);
      reply({ ok: true });
      broadcast(room);
    });

    // Host only: deal round 1 to everyone online.
    socket.on("deal", () => {
      const c = current();
      if (!c || c.room.round !== 0) return;
      const ids = onlineIds(c.room);
      if (ids[0] !== c.id || ids.length < MIN_PLAYERS) return;
      deal(c.room, ids);
      broadcast(c.room);
    });

    socket.on("ready", (on, round) => {
      const c = current();
      if (!c || c.room.round === 0 || (round !== undefined && round !== c.room.round)) return;
      if (on === true) c.room.ready.add(c.id);
      else c.room.ready.delete(c.id);
      dealIfAllReady(c.room);
      broadcast(c.room);
    });

    // Deal without the offline players who haven't tapped Next round.
    socket.on("skip", () => {
      const c = current();
      if (!c || !c.room.ready.has(c.id) || skippable(c.room) === 0) return;
      deal(c.room, [...c.room.ready]);
      broadcast(c.room);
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
        removePlayer(c.room, c.id);
      }
      detach(socket); // and any other seat this connection still holds
      if (typeof reply === "function") reply();
    });

    socket.on("disconnect", () => detach(socket));
  });

  return io;
}
