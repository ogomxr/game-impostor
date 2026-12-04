// Starts the real game server on a free port (without Next.js) and connects fake phones to it.

import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { io as connect, type Socket } from "socket.io-client";
import type { ClientToServer, Result, RoomSettings, RoomView, ServerToClient } from "../lib/protocol";
import { startRooms, type RoomsOptions } from "../server/rooms";

export type Phone = {
  id: string;
  socket: Socket<ServerToClient, ClientToServer>;
  view: RoomView | null; // the latest room state this phone received
  ended: string | null; // the code of the game the server said had ended
  until(check: (v: RoomView) => boolean, what: string, ms?: number): Promise<RoomView>;
  untilEnded(ms?: number): Promise<string>; // the code of the game that ended
  create(settings: RoomSettings): Promise<Result<{ code: string }>>;
  join(code: string): Promise<Result>;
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
      ended: null,
      until: (check, what, ms = 3000) => waitFor(() => (p.view && check(p.view) ? p.view : null), what, ms),
      untilEnded: (ms = 3000) => waitFor(() => p.ended, "the game to end", ms),
      create: (settings) => socket.emitWithAck("create", { player: id, settings }),
      join: (code) => socket.emitWithAck("join", { player: id, code }),
      leave: async (code) => {
        await socket.timeout(2000).emitWithAck("leave", { player: id, code });
      },
      settle: async () => {
        await socket.emitWithAck("join", { player: id, code: "" });
      },
    };
    socket.on("room", (v) => {
      p.view = v;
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
