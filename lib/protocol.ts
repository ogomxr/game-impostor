// Messages between the phones and the game server over socket.io. Shared by both sides.
// The pages (Vercel) and the server (Render) deploy separately, and phones keep old pages open all
// evening, so old pages meet a new server and the other way round: only ever add to these messages.

import { CATEGORY_COUNT, type Card, type Mode } from "./engine";
import type { WitchMove, WolvesSettings, WolvesView } from "./wolves";

// Goes up when the game server changes how a game plays. The server reports it at /version, so the
// live check can tell that the live server is still the previous one (see e2e/game.spec.ts).
//   1  everyone tapped Next round
//   2  the host deals every round, and the game ends when the host leaves; no With hint mode
//   3  game codes are 4 digits; no card says who goes first
//   4  a second game, Thieves & Police; every view says which game it is
//   5  Thieves & Police becomes Wolves (lib/wolves.ts), with a witch and a hunter
export const GAME_VERSION = 5;

// The games. Impostor is the first one: pages and servers from before only know it.
export type GameKind = "impostor" | "wolves";
export const GAMES: readonly GameKind[] = ["impostor", "wolves"];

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

// One player's view of an Impostor room. It never contains anyone else's card.
export type RoomView = {
  game?: "impostor"; // servers before version 4 send none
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
  // `game`: which game (Impostor if none, as from pages before version 4), with its settings.
  create: (
    a: { player: string; settings: RoomSettings; game?: "impostor" } | { player: string; settings: WolvesSettings; game: "wolves" },
    reply: Reply<{ code: string }>,
  ) => void;
  // `can`: the games this page can show. Pages from before only show Impostor, so they can't join
  // other games (they're told there's no such game).
  join: (a: Seat & { can?: GameKind[] }, reply: Reply) => void;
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
  // Wolves: your name, which puts you in the next game (null: not playing on this phone, as
  // for the host's shared screen). The reply has the name as given, made unique in the room.
  name: (a: { name: string | null }, reply: Reply<{ name: string | null }>) => void;
  // Wolves: your choice in this stage (`id` from the view): whom to kill, check, protect or poison at
  // night, whom to shoot as the hunter, whom to nominate or vote for by day. null: nobody (or take back
  // a choice). `witch`: the witch's saving potion (seat: the wolves' choice, or null to take it back),
  // her poison (the default), or that she has finished.
  pick: (a: { id: number; seat: number | null; witch?: WitchMove }) => void;
  // Wolves, host only: go on to the next stage (deal, start the night, the mayor's next turn, start
  // the vote, end it early, a new game). `id` is the stage on the host's screen.
  next: (id: number) => void;
}

export interface ServerToClient {
  room: (view: RoomView | WolvesView) => void;
  // The game is over for everyone: the host left it, or stayed offline too long.
  ended: (a: { code: string }) => void;
}

// A typed code without spaces or dashes. Letters stay: game servers before version 3 made codes with
// letters, and new pages meet such a server while Render deploys (the live check plays against it).
export const normalizeCode = (raw: string) => raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
