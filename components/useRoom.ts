"use client";

// The socket connection to an online game. The room code and this tab's player id are kept in
// sessionStorage, so a reload or a dropped connection rejoins the same game with the same card.

import { useEffect, useMemo, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import type { ClientToServer, RoomError, RoomSettings, RoomView, ServerToClient } from "@/lib/protocol";

type RoomSocket = Socket<ServerToClient, ClientToServer>;
export type RoomFailure = { error: RoomError; during: "create" | "join" };

// The game server: this site by default, or a separate server when the pages are hosted elsewhere
// (pages on Vercel, game server on Render). Set at build time, e.g. https://impostor-server.onrender.com
const SERVER_URL = (process.env.NEXT_PUBLIC_GAME_SERVER_URL ?? "").replace(/\/$/, "");

// A free Render server sleeps when idle. Wake it as soon as the page opens, so it is up by the time
// someone creates or joins a game.
export function wakeServer() {
  if (SERVER_URL) fetch(`${SERVER_URL}/healthz`, { mode: "no-cors" }).catch(() => {});
}

const ROOM_KEY = "impostor-room";
const PLAYER_KEY = "impostor-player";

function session(key: string, value?: string | null): string | null {
  try {
    if (value === undefined) return sessionStorage.getItem(key);
    if (value === null) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, value);
  } catch {}
  return value ?? null;
}

let fallbackId = "";
function playerId(): string {
  const saved = session(PLAYER_KEY);
  if (saved) return saved;
  // crypto.randomUUID needs HTTPS; getRandomValues also works on http://192.168.x.x during development.
  fallbackId ||= Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, "0")).join("");
  session(PLAYER_KEY, fallbackId);
  return fallbackId;
}

export function useRoom() {
  const socketRef = useRef<RoomSocket | null>(null);
  const codeRef = useRef<string | null>(null);
  const [code, setCode] = useState<string | null>(null);
  const [view, setView] = useState<RoomView | null>(null);
  const [connected, setConnected] = useState(false);
  const [unreachable, setUnreachable] = useState(false); // the last connection attempt failed
  const [failure, setFailure] = useState<RoomFailure | null>(null);

  const actions = useMemo(() => {
    const enter = (c: string | null) => {
      codeRef.current = c;
      setCode(c);
      setView(null);
      session(ROOM_KEY, c);
    };
    const fail = (f: RoomFailure) => {
      enter(null);
      setFailure(f);
    };
    const sendJoin = (s: RoomSocket) => {
      const c = codeRef.current;
      if (!c) return;
      s.emit("join", { code: c, player: playerId() }, (r) => {
        if (!r.ok && codeRef.current === c) fail({ error: r.error, during: "join" });
      });
    };
    const socket = () => {
      if (socketRef.current) return socketRef.current;
      // A connection attempt that hangs counts as failed after 8 s (default 20 s); socket.io then retries.
      const options = { transports: ["websocket", "polling"], tryAllTransports: true, timeout: 8000 };
      const s: RoomSocket = SERVER_URL ? io(SERVER_URL, options) : io(options);
      s.on("connect", () => {
        setConnected(true);
        setUnreachable(false);
        sendJoin(s); // first connect and every reconnect
      });
      s.on("disconnect", () => setConnected(false));
      s.on("connect_error", () => setUnreachable(true)); // socket.io keeps retrying on its own
      s.on("room", (v) => {
        if (v.code === codeRef.current) setView(v);
      });
      socketRef.current = s;
      return s;
    };
    // Game actions are dropped while offline rather than queued, so they can't arrive before the rejoin.
    const send = (fn: (s: RoomSocket) => void) => {
      const s = socketRef.current;
      if (s?.connected && codeRef.current) fn(s);
    };
    const join = (c: string) => {
      enter(c);
      setFailure(null);
      const s = socket();
      if (s.connected) sendJoin(s);
    };

    return {
      create(settings: RoomSettings) {
        enter(null);
        setFailure(null);
        socket().emit("create", { player: playerId(), settings }, (r) => {
          if (r.ok) enter(r.code);
          else fail({ error: r.error, during: "create" });
        });
      },
      join,
      // Rejoin the game this tab was in before a reload. Returns false if there was none.
      resume() {
        const c = session(ROOM_KEY);
        if (c) join(c);
        return !!c;
      },
      leave() {
        const s = socketRef.current;
        if (s) {
          s.emit("leave");
          s.disconnect();
          socketRef.current = null;
        }
        setConnected(false);
        setUnreachable(false);
        enter(null);
      },
      deal: () => send((s) => s.emit("deal")),
      setReady: (on: boolean) => send((s) => s.emit("ready", on)),
      skip: () => send((s) => s.emit("skip")),
    };
  }, []);

  useEffect(
    () => () => {
      socketRef.current?.disconnect();
      socketRef.current = null;
    },
    [],
  );

  return { code, view, connected, unreachable, failure, ...actions };
}
