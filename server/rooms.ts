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
import { CATEGORY_COUNT, MIN_PLAYERS, makeCard, maxImpostors, pairPool, shuffle, type Card } from "../lib/engine";
import {
  CODE_ALPHABET,
  CODE_LENGTH,
  MAX_ROOM_PLAYERS,
  normalizeCode,
  type ClientToServer,
  type RoomSettings,
  type RoomView,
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
};
type SocketData = { room?: string; player?: string };
type ClientSocket = Socket<ClientToServer, ServerToClient, Record<string, never>, SocketData>;

const random = () => randomInt(2 ** 32) / 2 ** 32;
const isId = (v: unknown): v is string => typeof v === "string" && /^[A-Za-z0-9_-]{8,64}$/.test(v);
const isInt = (v: unknown, min: number, max: number): v is number =>
  Number.isInteger(v) && (v as number) >= min && (v as number) <= max;

function parseSettings(raw: unknown): RoomSettings | null {
  if (!raw || typeof raw !== "object") return null;
  const { impostors, category, mode } = raw as Record<string, unknown>;
  if (!isInt(impostors, 1, 3) || !isInt(category, 0, CATEGORY_COUNT - 1) || !isInt(mode, 0, 2)) return null;
  return { impostors, category, mode: mode as RoomSettings["mode"] };
}

export type RoomsOptions = {
  offlineRemoveMs?: number;
  // Sites whose pages may connect, e.g. "https://ominigames.vercel.app"; * matches one name part.
  // Empty: any site. The server's own address is always allowed.
  allowedOrigins?: string[];
};

// "https://ominigames-*.vercel.app" -> /^https:\/\/ominigames-[^.]+\.vercel\.app$/
const originPattern = (o: string) =>
  new RegExp("^" + o.replace(/[.+?^${}()|[\]\\/]/g, "\\$&").replace(/\*/g, "[^./]+") + "$");

export function startRooms(
  httpServer: HttpServer,
  { offlineRemoveMs = OFFLINE_REMOVE_MS, allowedOrigins = [] }: RoomsOptions = {},
) {
  const patterns = allowedOrigins.map(originPattern);
  const allowed = (origin: string | undefined, host: string | undefined) =>
    !origin || // not a browser (tests, health checks)
    patterns.length === 0 ||
    patterns.some((p) => p.test(origin)) ||
    origin.replace(/^https?:\/\//, "") === host; // the server's own pages
  const io = new Server<ClientToServer, ServerToClient, Record<string, never>, SocketData>(httpServer, {
    // Short heartbeats, so a phone that loses its connection shows as offline within about 20 seconds.
    pingInterval: 10_000,
    pingTimeout: 10_000,
    // Browsers send CORS checks for the HTTP fallback; WebSockets skip CORS, so allowRequest checks both.
    cors: patterns.length ? { origin: patterns } : undefined,
    allowRequest: (req, done) => done(null, allowed(req.headers.origin, req.headers.host)),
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
    // Words don't repeat in a room until the list runs out.
    if (room.deck.length === 0) room.deck = shuffle([...pairs.keys()], random);
    let [word, alt] = pairs[room.deck.pop()!];
    if (random() < 0.5) [word, alt] = [alt, word];
    const order = shuffle([...ids], random);
    const k = Math.min(room.settings.impostors, maxImpostors(ids.length));
    const impostors = new Set(order.slice(0, k));
    const others = order.slice(k);
    const first = others[Math.floor(random() * others.length)];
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

  // A socket stops speaking for its player. The player stays in the room while offline.
  function detach(socket: ClientSocket) {
    const { room: code, player: id } = socket.data;
    socket.data = {};
    const room = code ? rooms.get(code) : undefined;
    const p = id ? room?.players.get(id) : undefined;
    if (!room || !p || !id) return;
    p.sockets.delete(socket.id);
    if (!isOnline(p)) {
      // unref: a pending removal never keeps the process alive on its own
      p.removeTimer = setTimeout(() => removePlayer(room, id), offlineRemoveMs).unref();
      broadcast(room);
    }
  }

  function attach(socket: ClientSocket, room: Room, id: string) {
    if (socket.data.room !== room.code || socket.data.player !== id) detach(socket);
    socket.data = { room: room.code, player: id };
    let p = room.players.get(id);
    if (!p) {
      p = { sockets: new Set(), removeTimer: null };
      room.players.set(id, p);
    }
    if (p.removeTimer) clearTimeout(p.removeTimer);
    p.removeTimer = null;
    p.sockets.add(socket.id);
  }

  io.on("connection", (socket) => {
    socket.data = {};
    const current = () => {
      const { room: code, player: id } = socket.data;
      const room = code ? rooms.get(code) : undefined;
      return room && id && room.players.has(id) ? { room, id } : null;
    };

    socket.on("create", (a, reply) => {
      if (typeof reply !== "function") return;
      const settings = parseSettings(a?.settings);
      if (!settings || !isId(a?.player)) return reply({ ok: false, error: "bad_request" });
      if (rooms.size >= MAX_ROOMS) return reply({ ok: false, error: "busy" });
      const room: Room = {
        code: newCode(),
        settings,
        players: new Map(),
        round: 0,
        impostors: 0,
        cards: new Map(),
        ready: new Set(),
        deck: [],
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

    socket.on("ready", (on) => {
      const c = current();
      if (!c || c.room.round === 0) return;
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

    socket.on("leave", () => {
      const c = current();
      socket.data = {};
      if (!c) return;
      for (const sid of c.room.players.get(c.id)!.sockets) {
        const s = io.sockets.sockets.get(sid);
        if (s) s.data = {};
      }
      removePlayer(c.room, c.id);
    });

    socket.on("disconnect", () => detach(socket));
  });

  return io;
}
