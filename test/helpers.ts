// Starts the real game server on a free port (without Next.js) and connects fake phones to it.

import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { io as connect, type Socket } from "socket.io-client";
import { GAMES, type ClientToServer, type Result, type RoomSettings, type RoomView, type ServerToClient } from "../lib/protocol";
import type { ThievesSettings, ThievesView } from "../lib/thieves";
import { startRooms, type RoomsOptions } from "../server/rooms";

export type Phone = {
  id: string;
  socket: Socket<ServerToClient, ClientToServer>;
  view: RoomView | null; // the latest Impostor room state this phone received
  tv: ThievesView | null; // the latest Thieves & Police room state this phone received
  ended: string | null; // the code of the game the server said had ended
  until(check: (v: RoomView) => boolean, what: string, ms?: number): Promise<RoomView>;
  untilT(check: (v: ThievesView) => boolean, what: string, ms?: number): Promise<ThievesView>;
  untilEnded(ms?: number): Promise<string>; // the code of the game that ended
  create(settings: RoomSettings): Promise<Result<{ code: string }>>;
  createThieves(settings: ThievesSettings): Promise<Result<{ code: string }>>;
  join(code: string): Promise<Result>; // as today's pages, which can show every game
  // Thieves & Police
  setName(name: string | null): Promise<Result<{ name: string | null }>>;
  pick(seat: number | null): void; // in the stage on this phone's screen
  next(): void; // the host's Next, for the stage on its screen
  leave(code: string): Promise<void>; // resolves when the server confirms
  // Resolves once the server has handled everything this phone sent, and this phone has received what
  // that caused (socket.io keeps each connection's messages in order; joining "" changes nothing).
  settle(): Promise<void>;
};

export type TestServer = Awaited<ReturnType<typeof startTestServer>>;

let counter = 0;

export async function startTestServer(options?: RoomsOptions) {
  const http = createServer();
  const logs: string[] = []; // what the server logged
  const io = startRooms(http, { log: (m) => logs.push(m), ...options });
  await new Promise<void>((resolve) => http.listen(0, "127.0.0.1", resolve));
  const url = `http://127.0.0.1:${(http.address() as AddressInfo).port}`;
  const sockets: Socket[] = [];

  // `id` reuses a player id, like the same browser tab coming back after a reload.
  async function phone(id = `test-player-${++counter}`): Promise<Phone> {
    const socket: Phone["socket"] = connect(url, { transports: ["websocket"], forceNew: true, reconnection: false });
    sockets.push(socket);
    const waiters = new Set<() => void>();
    // Resolves with what `found` returns once it isn't null, checked after every message.
    const waitFor = <T>(found: () => T | null, what: string, ms: number) =>
      new Promise<T>((resolve, reject) => {
        const timer = setTimeout(() => {
          waiters.delete(test);
          reject(new Error(`Timed out waiting for: ${what}. Last view: ${JSON.stringify(p.view)}`));
        }, ms);
        const test = () => {
          const value = found();
          if (value === null) return;
          waiters.delete(test);
          clearTimeout(timer);
          resolve(value);
        };
        waiters.add(test);
        test();
      });
    const p: Phone = {
      id,
      socket,
      view: null,
      tv: null,
      ended: null,
      until: (check, what, ms = 3000) => waitFor(() => (p.view && check(p.view) ? p.view : null), what, ms),
      untilT: (check, what, ms = 3000) => waitFor(() => (p.tv && check(p.tv) ? p.tv : null), what, ms),
      untilEnded: (ms = 3000) => waitFor(() => p.ended, "the game to end", ms),
      create: (settings) => socket.emitWithAck("create", { player: id, settings }),
      createThieves: (settings) => socket.emitWithAck("create", { player: id, settings, game: "thieves" }),
      join: (code) => socket.emitWithAck("join", { player: id, code, can: [...GAMES] }),
      setName: (name) => socket.emitWithAck("name", { name }),
      pick: (seat) => socket.emit("pick", { id: p.tv!.id, seat }),
      next: () => socket.emit("next", p.tv!.id),
      leave: async (code) => {
        await socket.timeout(2000).emitWithAck("leave", { player: id, code });
      },
      settle: async () => {
        await socket.emitWithAck("join", { player: id, code: "" });
      },
    };
    socket.on("room", (v) => {
      if (v.game === "thieves") p.tv = v;
      else p.view = v;
      for (const w of [...waiters]) w();
    });
    socket.on("ended", (a) => {
      p.ended = a.code;
      for (const w of [...waiters]) w();
    });
    await new Promise<void>((resolve, reject) => {
      socket.once("connect", resolve);
      socket.once("connect_error", reject);
    });
    return p;
  }

  async function close() {
    for (const s of sockets) s.close();
    await new Promise<void>((resolve) => io.close(() => resolve()));
  }

  return { url, io, logs, phone, close };
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
