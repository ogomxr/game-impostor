// Messages between the phones and the game server over socket.io. Shared by both sides.
// The pages (Vercel) and the server (Render) deploy separately, and phones keep old pages open all
// evening, so old pages meet a new server and the other way round: only ever add to these messages.

import { CATEGORY_COUNT, type Card, type Mode } from "./engine";

export const CODE_LENGTH = 4;
export const CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"; // no 0/O or 1/I to avoid typos
export const MAX_ROOM_PLAYERS = 30;

export type RoomSettings = { impostors: number; category: number; mode: Mode };
export type RoomError = "not_found" | "full" | "busy" | "bad_request";

const isInt = (v: unknown, min: number, max: number): v is number =>
  Number.isInteger(v) && (v as number) >= min && (v as number) <= max;

// Settings from a message or from storage, if they are valid.
export function parseSettings(raw: unknown): RoomSettings | null {
  if (!raw || typeof raw !== "object") return null;
  const { impostors, category, mode } = raw as Record<string, unknown>;
  if (!isInt(impostors, 1, 3) || !isInt(category, 0, CATEGORY_COUNT - 1) || !isInt(mode, 0, 2)) return null;
  return { impostors, category, mode: mode as Mode };
}

// One player's view of the room. It never contains anyone else's card.
export type RoomView = {
  code: string;
  settings: RoomSettings;
  round: number; // 0 = lobby, waiting for the first deal
  players: number; // everyone in the room, including phones that are offline for now
  online: number;
  impostors: number; // this round's impostors (in the lobby: how many there would be right now)
  ready: number; // players who tapped Next round
  youReady: boolean;
  skippable: number; // offline players holding up the next round; 0 if the round can't be dealt without them
  host: boolean; // the host deals the first round
  card: Card | null; // null in the lobby, or if you joined after this round was dealt
};

export type Result<T = object> = ({ ok: true } & T) | { ok: false; error: RoomError };
type Reply<T = object> = (r: Result<T>) => void;
// A player's place in a game. Pages also send it as socket.io's handshake auth on every connection,
// so a reconnecting phone is back in its seat at once. Pages from before send none.
export type Seat = { player: string; code: string };

export interface ClientToServer {
  create: (a: { player: string; settings: RoomSettings }, reply: Reply<{ code: string }>) => void;
  join: (a: Seat, reply: Reply) => void;
  deal: () => void;
  // round: the round the tap was for, so a second tap that lands after the next deal doesn't count
  // there. Pages from before it was added leave it out.
  ready: (on: boolean, round?: number) => void;
  skip: () => void;
  // Names the seat, so leaving also works from a connection that lost it while reconnecting.
  // Pages from before send nothing and expect no reply.
  leave: (a: Seat, reply: () => void) => void;
}

export interface ServerToClient {
  room: (view: RoomView) => void;
}

export const normalizeCode = (raw: string) => raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
