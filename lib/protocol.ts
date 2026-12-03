// Messages between the phones and the game server over socket.io. Shared by both sides.

import type { Card, Mode } from "./engine";

export const CODE_LENGTH = 4;
export const CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"; // no 0/O or 1/I to avoid typos
export const MAX_ROOM_PLAYERS = 30;

export type RoomSettings = { impostors: number; category: number; mode: Mode };
export type RoomError = "not_found" | "full" | "busy" | "bad_request";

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

export interface ClientToServer {
  create: (a: { player: string; settings: RoomSettings }, reply: Reply<{ code: string }>) => void;
  join: (a: { player: string; code: string }, reply: Reply) => void;
  deal: () => void;
  ready: (on: boolean) => void;
  skip: () => void;
  leave: () => void;
}

export interface ServerToClient {
  room: (view: RoomView) => void;
}

export const normalizeCode = (raw: string) => raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
