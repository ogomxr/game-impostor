// Messages between the phones and the game server over socket.io. Shared by both sides.
// The pages (Vercel) and the server (Render) deploy separately, and phones keep old pages open all
// evening, so old pages meet a new server and the other way round: only ever add to these messages.

import { CATEGORY_COUNT, type Card, type Mode } from "./engine";

// Goes up when the game server changes how a game plays. The server reports it at /version, so the
// live check can tell that the live server is still the previous one (see e2e/game.spec.ts).
//   1  everyone tapped Next round
//   2  the host deals every round, and the game ends when the host leaves; no With hint mode
//   3  game codes are 4 digits; no card says who goes first
export const GAME_VERSION = 3;

// Game codes are 4 digits, 1000 to 9999, so phones type them on the number pad.
export const CODE_LENGTH = 4;
export const MAX_ROOM_PLAYERS = 30;

export type RoomSettings = { impostors: number; category: number; mode: Mode };
export type RoomError = "not_found" | "full" | "busy" | "bad_request";

const isInt = (v: unknown, min: number, max: number): v is number =>
  Number.isInteger(v) && (v as number) >= min && (v as number) <= max;

// Settings from a message or from storage, if they are valid. Mode 1 (With hint, now gone) is Classic.
export function parseSettings(raw: unknown): RoomSettings | null {
  if (!raw || typeof raw !== "object") return null;
  const { impostors, category, mode } = raw as Record<string, unknown>;
  if (!isInt(impostors, 1, 3) || !isInt(category, 0, CATEGORY_COUNT - 1) || !isInt(mode, 0, 2)) return null;
  return { impostors, category, mode: mode === 2 ? 2 : 0 };
}

// One player's view of the room. It never contains anyone else's card.
export type RoomView = {
  code: string;
  settings: RoomSettings;
  round: number; // 0 = lobby, waiting for the first deal
  players: number; // everyone in the room, including phones that are offline for now
  online: number;
  impostors: number; // this round's impostors (in the lobby: how many there would be right now)
  host: boolean; // you created the game: you deal every round, and the game ends when you leave
  hostOnline: boolean; // nobody can deal while the host is offline
  card: Card | null; // null in the lobby, or if this round was dealt while you weren't online
  // Read by pages from before the host dealt every round, when everyone tapped Next round.
  ready: 0;
  youReady: false;
  skippable: 0;
};

export type Result<T = object> = ({ ok: true } & T) | { ok: false; error: RoomError };
type Reply<T = object> = (r: Result<T>) => void;
// A player's place in a game. Pages also send it as socket.io's handshake auth on every connection,
// so a reconnecting phone is back in its seat at once. Pages from before send none.
export type Seat = { player: string; code: string };

export interface ClientToServer {
  create: (a: { player: string; settings: RoomSettings }, reply: Reply<{ code: string }>) => void;
  join: (a: Seat, reply: Reply) => void;
  // Host only: deal the next round to everyone online. `round` is the round on the host's screen (0 in
  // the lobby), so a second tap that lands after the deal doesn't skip a round. Pages from before send
  // none, and only deal the first round.
  deal: (round?: number) => void;
  // From pages from before the host dealt every round, where everyone had a Next round button: the
  // host's tap deals the next round, the others' do nothing. (Their "skip" is ignored.)
  ready: (on: boolean, round?: number) => void;
  // Names the seat, so leaving also works from a connection that lost it while reconnecting.
  // Pages from before send nothing and expect no reply.
  leave: (a: Seat, reply: () => void) => void;
}

export interface ServerToClient {
  room: (view: RoomView) => void;
  // The game is over for everyone: the host left it, or stayed offline too long.
  ended: (a: { code: string }) => void;
}

// A typed code without spaces or dashes. Letters stay: game servers before version 3 made codes with
// letters, and new pages meet such a server while Render deploys (the live check plays against it).
export const normalizeCode = (raw: string) => raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
