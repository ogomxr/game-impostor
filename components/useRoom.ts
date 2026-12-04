"use client";

// The connection to an online game: a WebSocket to the game server (omini-game-backend, on Vercel), open only
// while this tab is in a game. The start page keeps none. The tab's player id, and the game it is in,
// are kept in sessionStorage, so a reload or a dropped connection rejoins the same game with the same
// card. The messages are in lib/protocol.ts.

import { useEffect, useMemo, useRef, useState } from "react";
import {
  GAMES,
  type ClientMessage,
  type CreateGame,
  type Result,
  type RoomError,
  type RoomSettings,
  type RoomView,
  type ServerMessage,
} from "@/lib/protocol";
import type { WitchMove, WolvesSettings, WolvesView } from "@/lib/wolves";

// What failed. "rejoin" is going back into a game this tab was in (after a reload or a dropped
// connection): not_found then means that game has ended. "ended" during "play": the host ended the game
// this phone was in.
export type RoomFailure = { error: RoomError; during: "create" | "join" | "rejoin" } | { error: "ended"; during: "play" };
// Why the game server can't be reached at the moment:
//   offline  this phone has no network
//   down     the game server doesn't answer
export type Trouble = "offline" | "down";
// A new game: which one, and its settings.
export type NewGame = { game: "impostor"; settings: RoomSettings } | { game: "wolves"; settings: WolvesSettings };

const PING_MS = 10_000; // a ping this often while connected: the server closes connections silent for 25 s
const SILENT_MS = 25_000; // and the page closes one the server has been silent on this long
const LEAVE_MS = 60_000; // how long a phone that left keeps trying to tell the server
// The game server's host (Vercel) ends each WebSocket after 5 minutes: a new one takes over before.
const ROTATE_MS = 270_000;
const retryIn = (attempt: number) => Math.min(5000, 500 * 2 ** attempt); // 0.5 s, 1 s, 2 s, 4 s, then 5 s

// The game server, fixed at build time by next.config.ts (see lib/config.ts). ":8787" (a port alone) is
// that port on the address these pages came from, as during development, so phones on the same Wi-Fi
// reach it too.
function serverURL() {
  const url = process.env.GAME_SERVER_URL ?? "";
  return url.startsWith(":") ? `${location.protocol}//${location.hostname}${url}` : url;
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

// The game this tab was in when it was last reloaded or closed, if any.
export const savedGame = () => session(ROOM_KEY);

let fallbackId = "";
function playerId(): string {
  const saved = session(PLAYER_KEY);
  if (saved) return saved;
  // crypto.randomUUID needs HTTPS; getRandomValues also works on http://192.168.x.x during development.
  fallbackId ||= Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, "0")).join("");
  session(PLAYER_KEY, fallbackId);
  return fallbackId;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
// A POST to the game server. Throws if it can't be reached: no network, or no answer in time.
async function post<T>(path: string, body: unknown, ms = 15_000): Promise<Result<T>> {
  const res = await fetch(serverURL() + path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    keepalive: true, // a leave still goes if the page is closing
    signal: AbortSignal.timeout(ms),
  });
  return res.json();
}

export function useRoom() {
  const wsRef = useRef<WebSocket | null>(null);
  const codeRef = useRef<string | null>(null);
  const [code, setCode] = useState<string | null>(null); // the game this tab is in, or is joining
  const [creating, setCreating] = useState(false); // a new game is asked for, and its code isn't here yet
  const [view, setView] = useState<RoomView | WolvesView | null>(null);
  const [connected, setConnected] = useState(false);
  const [trouble, setTrouble] = useState<Trouble | null>(null); // set when attempts keep failing
  const [failure, setFailure] = useState<RoomFailure | null>(null);

  const actions = useMemo(() => {
    let asked: NewGame | null = null; // a game asked for and not answered yet
    let wasIn = false; // this tab has been in the game codeRef names, so that game existed
    let round = 0; // the round on screen
    let attempt = 0; // connection attempts that failed in a row
    let retry: ReturnType<typeof setTimeout> | null = null; // the next attempt
    let ping: ReturnType<typeof setInterval> | null = null;
    let rotate: ReturnType<typeof setTimeout> | null = null; // when a new connection takes over
    let heard = 0; // when the server last said anything
    let named = 0; // the last "name" message's number
    const naming = new Map<number, (r: Result<{ name: string | null }>) => void>();
    let leaving: { code: string; stop: () => void } | null = null; // a leave not confirmed yet

    const troubled = () => setTrouble(navigator.onLine === false ? "offline" : "down");
    const enter = (c: string | null, known = false) => {
      codeRef.current = c;
      wasIn = known;
      round = 0;
      setCode(c);
      setView(null);
      session(ROOM_KEY, c);
    };
    const ask = (game: NewGame | null) => {
      asked = game;
      setCreating(game !== null);
    };
    // Out of every game, so the connection closes too: the start page keeps none open.
    const disconnect = () => {
      const ws = wsRef.current;
      wsRef.current = null;
      if (retry) clearTimeout(retry);
      if (ping) clearInterval(ping);
      if (rotate) clearTimeout(rotate);
      retry = ping = rotate = null;
      attempt = 0;
      ws?.close(1000);
      for (const resolve of naming.values()) resolve({ ok: false, error: "busy" });
      naming.clear();
      setConnected(false);
      setTrouble(null);
    };
    const fail = (f: RoomFailure) => {
      ask(null);
      disconnect();
      enter(null);
      setFailure(f);
    };

    // The connection now in use is open.
    const opened = (ws: WebSocket) => {
      attempt = 0;
      heard = Date.now();
      setConnected(true);
      setTrouble(null);
      if (ping) clearInterval(ping);
      if (rotate) clearTimeout(rotate);
      // A connection that has died unnoticed (a phone that slept, a lost signal) is closed, and opened again.
      ping = setInterval(() => {
        if (Date.now() - heard > SILENT_MS) ws.close(4008);
        else if (ws.readyState === WebSocket.OPEN) ws.send("ping");
      }, PING_MS);
      rotate = setTimeout(() => connect(ws), ROTATE_MS);
    };

    // The game's WebSocket. Connecting puts this phone in the game, back in its seat if it was in it
    // already. When it closes, it opens again, until the game is left or has ended. `replacing`: a
    // connection about to be ended by the server's host, which this one takes over from once the
    // game's first message arrives on it, so the game stays on screen without a gap.
    const connect = (replacing?: WebSocket) => {
      const c = codeRef.current;
      if (!c || (replacing ? wsRef.current !== replacing : wsRef.current)) return;
      const ws = new WebSocket(`${serverURL().replace(/^http/, "ws")}/games/${c}?player=${playerId()}&can=${GAMES.join(",")}`);
      if (!replacing) wsRef.current = ws;
      const current = () => wsRef.current === ws;
      ws.onopen = () => {
        if (current()) opened(ws);
      };
      ws.onmessage = (e) => {
        if (replacing) {
          const old = replacing;
          replacing = undefined;
          if (wsRef.current !== old) return void ws.close(1000); // gone meanwhile: another one is in use
          wsRef.current = ws;
          setTimeout(() => old.close(1000), 2000); // after any answer it still has on the way
          opened(ws);
        }
        let m: ServerMessage | null = null; // null: "pong"
        try {
          m = JSON.parse(e.data);
        } catch {}
        if (m?.t === "named") {
          // On the connection it was asked on, also one just taken over from.
          naming.get(m.n)?.(m.r);
          naming.delete(m.n);
        }
        if (!current()) return;
        heard = Date.now();
        if (!m) return;
        if (m.t === "room" && m.view.code === codeRef.current) {
          wasIn = true;
          if (m.view.game !== "wolves") round = m.view.round;
          setView(m.view);
        } else if (m.t === "ended" && m.code === codeRef.current) fail({ error: "ended", during: "play" });
        else if (m.t === "refused") fail({ error: m.error, during: wasIn ? "rejoin" : "join" });
      };
      ws.onclose = () => {
        if (!current()) return;
        wsRef.current = null;
        if (ping) clearInterval(ping);
        if (rotate) clearTimeout(rotate);
        ping = rotate = null;
        setConnected(false);
        if (attempt > 0) troubled(); // failed twice in a row: say why
        retry = setTimeout(() => {
          retry = null;
          connect();
        }, retryIn(attempt++));
      };
    };
    // Back on the network, or back on this page after the phone slept: try again now, not at the next try.
    const wake = () => {
      if (document.visibilityState === "hidden" || !codeRef.current) return;
      const ws = wsRef.current;
      if (ws) {
        if (ws.readyState === WebSocket.OPEN && Date.now() - heard > PING_MS) ws.send("ping"); // still there?
        return;
      }
      if (retry) clearTimeout(retry);
      retry = null;
      connect();
    };

    // Asked again while the server can't be reached. (An answer lost on the way could make a second
    // game: its host never connects to it, so it ends by itself.)
    const sendCreate = async (game: NewGame) => {
      for (let tries = 0; asked === game; tries++) {
        try {
          const r = await post<{ code: string }>("/games", { player: playerId(), ...game } satisfies CreateGame);
          if (asked !== game) return; // left, or asked for another game, meanwhile
          ask(null);
          setTrouble(null);
          if (!r.ok) return fail({ error: r.error, during: "create" });
          enter(r.code, true);
          connect();
          return;
        } catch {
          if (asked !== game) return;
          if (tries > 0) troubled();
          await sleep(retryIn(tries));
        }
      }
    };
    // Kept trying for a while: a phone that is offline as it leaves tells the server once it is back.
    const sendLeave = (c: string) => {
      let stopped = false;
      const until = Date.now() + LEAVE_MS;
      const me = { code: c, stop: () => (stopped = true) };
      leaving = me;
      void (async () => {
        for (let tries = 0; !stopped && Date.now() < until; tries++) {
          try {
            await post(`/games/${c}/leave`, { player: playerId() });
            break;
          } catch {
            await sleep(retryIn(tries));
          }
        }
        if (leaving === me) leaving = null;
      })();
    };
    // Game actions need a connection (their buttons are disabled without one).
    const send = (m: ClientMessage) => {
      const ws = wsRef.current;
      if (ws?.readyState === WebSocket.OPEN && codeRef.current) ws.send(JSON.stringify(m));
    };

    return {
      wake,
      create(game: NewGame) {
        disconnect();
        ask(game);
        enter(null);
        setFailure(null);
        void sendCreate(game);
      },
      // Into the game with this code: a tab that was in it (a reload) is back in its seat.
      join(c: string) {
        if (c === codeRef.current) return; // in it already, or on the way
        // Back into the game this phone is still leaving: stop telling the server it left.
        if (leaving?.code === c) {
          leaving.stop();
          leaving = null;
        }
        ask(null);
        disconnect();
        enter(c, savedGame() === c);
        setFailure(null);
        connect();
      },
      leave() {
        const c = codeRef.current;
        ask(null);
        disconnect();
        enter(null);
        if (c) sendLeave(c);
      },
      // Away from the game without leaving it (the browser's Back button): the connection closes, and
      // this phone is offline in the game, which keeps its place and card for a while.
      close() {
        ask(null);
        disconnect();
        enter(null);
      },
      // Impostor, host only: deal the next round. With the round on screen, so a second tap that lands
      // after the deal doesn't skip a round.
      deal: () => send({ t: "deal", round }),
      // Wolves: this phone's name (null: not playing on it). Resolves with the server's answer.
      setName: (name: string | null) =>
        new Promise<Result<{ name: string | null }>>((resolve) => {
          const ws = wsRef.current;
          if (ws?.readyState !== WebSocket.OPEN || !codeRef.current) return resolve({ ok: false, error: "busy" });
          const n = ++named;
          naming.set(n, resolve);
          setTimeout(() => naming.delete(n) && resolve({ ok: false, error: "busy" }), 10_000);
          ws.send(JSON.stringify({ t: "name", n, name } satisfies ClientMessage));
        }),
      // Wolves: a choice in the stage on screen (`id`), and the host's Next. `witch`: the witch's move.
      pick: (id: number, seat: number | null, witch?: WitchMove) => send(witch ? { t: "pick", id, seat, witch } : { t: "pick", id, seat }),
      next: (id: number) => send({ t: "next", id }),
    };
  }, []);

  useEffect(() => {
    const { wake } = actions;
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("online", wake);
    return () => {
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("online", wake);
      wsRef.current?.close(1000);
      wsRef.current = null;
    };
  }, [actions]);

  return { view, connected, trouble, failure, code, creating, ...actions };
}
