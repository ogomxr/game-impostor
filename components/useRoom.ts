"use client";

// The socket connection to an online game. The room code and this tab's player id are kept in
// sessionStorage, so a reload or a dropped connection rejoins the same game with the same card.

import { useEffect, useMemo, useRef, useState } from "react";
import { io, type ManagerOptions, type Socket, type SocketOptions } from "socket.io-client";
import type { ClientToServer, RoomError, RoomSettings, RoomView, ServerToClient } from "@/lib/protocol";

type RoomSocket = Socket<ServerToClient, ClientToServer>;
// What failed. "rejoin" is going back into a game this tab was in (after a reload or a dropped
// connection): not_found then means that game has ended, for example because the server restarted.
// "ended" during "play": the host ended the game this phone was in.
export type RoomFailure = { error: RoomError; during: "create" | "join" | "rejoin" } | { error: "ended"; during: "play" };
// Why the game server can't be reached at the moment:
//   offline   this phone has no network
//   starting  a free Render server that was asleep is starting up, which takes up to a minute
//   down      it is still failing after that (or the pages' own server failed)
export type Trouble = "offline" | "starting" | "down";
const STARTUP_MS = 90_000;
const LEAVE_MS = 60_000; // how long a phone that left keeps trying to tell the server

// The game server, fixed at build time by next.config.ts (see lib/config.ts): the Render server on
// Vercel, or "" for the same address as these pages (npm run dev, npm start).
const SERVER_URL = process.env.GAME_SERVER_URL ?? "";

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
  const [view, setView] = useState<RoomView | null>(null);
  const [connected, setConnected] = useState(false);
  const [trouble, setTrouble] = useState<Trouble | null>(null); // set when the last connection attempt failed
  const [failure, setFailure] = useState<RoomFailure | null>(null);

  const actions = useMemo(() => {
    let creating: RoomSettings | null = null; // a game asked for and not answered yet
    let wasIn = false; // this tab has been in the game codeRef names, so that game existed
    let round = 0; // the round on screen
    let leaving: { code: string; socket: RoomSocket } | null = null; // a leave not answered yet

    const enter = (c: string | null, known = false) => {
      codeRef.current = c;
      wasIn = known;
      round = 0;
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
        if (codeRef.current !== c) return; // left meanwhile
        if (r.ok) wasIn = true;
        else fail({ error: r.error, during: wasIn ? "rejoin" : "join" });
      });
    };
    // Sent once: socket.io holds it while offline and sends it on connecting. With timeout(), a reply
    // lost because the connection dropped after it was sent comes back as an error (rather than never),
    // and then it is asked again. Sending it again on every connect instead could create two games.
    const sendCreate = (s: RoomSocket, settings: RoomSettings) => {
      s.timeout(60_000).emit("create", { player: playerId(), settings }, (err, r) => {
        if (creating !== settings) return; // left, or asked for another game, meanwhile
        if (err) return void (s.active && sendCreate(s, settings));
        creating = null;
        if (r.ok) enter(r.code, true);
        else fail({ error: r.error, during: "create" });
      });
    };
    const socket = () => {
      if (socketRef.current) return socketRef.current;
      const options: Partial<ManagerOptions & SocketOptions> = {
        transports: ["websocket", "polling"],
        tryAllTransports: true,
        // A connection attempt that hangs counts as failed after 8 s (default 20 s); socket.io then retries.
        timeout: 8000,
        // Each connection names this tab's seat, so after a reconnect the server has the phone back in
        // it before reading what was sent meanwhile (such as a tap right after unlocking the phone).
        auth: (cb) => cb(codeRef.current ? { code: codeRef.current, player: playerId() } : {}),
      };
      const s: RoomSocket = SERVER_URL ? io(SERVER_URL, options) : io(options);
      const opened = Date.now();
      let reached = false;
      // A socket that was left (see leave) may still be closing: only the current one speaks.
      const current = () => socketRef.current === s;
      s.on("connect", () => {
        if (!current()) return;
        reached = true;
        setConnected(true);
        setTrouble(null);
        sendJoin(s); // on every reconnect too: a game this phone is in may have ended meanwhile
      });
      s.on("disconnect", () => current() && setConnected(false));
      // socket.io keeps retrying on its own. A separate server that this page hasn't reached yet may
      // be a sleeping free server starting up, so for a while that is what the player is told.
      s.on("connect_error", () => {
        if (!current()) return;
        if (navigator.onLine === false) setTrouble("offline");
        else setTrouble(SERVER_URL && !reached && Date.now() - opened < STARTUP_MS ? "starting" : "down");
      });
      s.on("room", (v) => {
        if (!current() || v.code !== codeRef.current) return;
        round = v.round;
        setView(v);
      });
      // The host ended the game: this phone is out of it, with nothing to tell the server.
      s.on("ended", (a) => {
        if (!current() || a?.code !== codeRef.current) return;
        socketRef.current = null;
        s.auth = {};
        s.disconnect();
        setConnected(false);
        setTrouble(null);
        fail({ error: "ended", during: "play" });
      });
      socketRef.current = s;
      return s;
    };
    // Game actions need a connection (their buttons are disabled without one).
    const send = (fn: (s: RoomSocket) => void) => {
      const s = socketRef.current;
      if (s?.connected && codeRef.current) fn(s);
    };
    const join = (c: string, known = false) => {
      // Back into the game this phone is still leaving: drop that leave, or it could arrive after the
      // join and take the phone out again. The seat is the same one anyway.
      if (leaving?.code === c) {
        leaving.socket.disconnect();
        leaving = null;
      }
      creating = null;
      enter(c, known);
      setFailure(null);
      const s = socket();
      if (s.connected) sendJoin(s);
    };

    return {
      create(settings: RoomSettings) {
        creating = settings;
        enter(null);
        setFailure(null);
        sendCreate(socket(), settings);
      },
      join: (c: string) => join(c),
      // Rejoin the game this tab was in before a reload. Returns false if there was none.
      resume() {
        const c = session(ROOM_KEY);
        if (c) join(c, true);
        return !!c;
      },
      leave() {
        const s = socketRef.current;
        const c = codeRef.current;
        socketRef.current = null;
        creating = null;
        if (s) {
          s.auth = {}; // if it connects again, it no longer has a seat
          if (c) {
            // Close only once the server has answered: it ignores a leave that is followed at once by a
            // disconnect. While offline, socket.io keeps the message and sends it on reconnecting; one
            // lost on a connection that had died unnoticed is sent again once that comes to light.
            const seat = { player: playerId(), code: c };
            const until = Date.now() + LEAVE_MS;
            const bye = () =>
              s.timeout(Math.max(1, until - Date.now())).emit("leave", seat, (err) => {
                if (err && s.active && Date.now() < until) return bye();
                s.disconnect();
                if (leaving?.socket === s) leaving = null;
              });
            leaving = { code: c, socket: s };
            bye();
          } else s.disconnect();
        }
        setConnected(false);
        setTrouble(null);
        enter(null);
      },
      // Host only: deal the next round. With the round on screen, so a second tap that lands after the
      // deal doesn't skip a round.
      deal: () => send((s) => s.emit("deal", round)),
    };
  }, []);

  useEffect(
    () => () => {
      socketRef.current?.disconnect();
      socketRef.current = null;
    },
    [],
  );

  return { view, connected, trouble, failure, ...actions };
}
