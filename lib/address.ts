// The site's addresses. Each has its page in app/, and all of them show components/Game.tsx, which
// reads where it is from the address:
//   /                  the start page: the list of games
//   /impostor          a game's own page: its settings, and Create game
//   /werewolf
//   /join              joining with a code
//   /werewolf/4209     a game being played, the address its QR code links to
//   /4209              a code alone: short for the game's address, for codes typed in and QR codes
//                      from before games had their own page. The page finds the game, then shows its
//                      full address.

import { CODE_LENGTH, GAMES, type GameKind } from "./protocol";

export type Place =
  | { page: "home" }
  | { page: "join" }
  | { page: "setup"; kind: GameKind } // a game's own page
  | { page: "game"; code: string; kind: GameKind | null }; // kind: null at a code alone

// Each game's name in its addresses.
export const SLUG: Record<GameKind, string> = { impostor: "impostor", wolves: "werewolf" };

export const HOME = "/";
export const JOIN = "/join";
export const setupPath = (kind: GameKind) => `/${SLUG[kind]}`;
export const gamePath = (code: string, kind: GameKind | null) => (kind ? `/${SLUG[kind]}/${code}` : `/${code}`);

const CODE = new RegExp(`^\\d{${CODE_LENGTH}}$`);
export const isCode = (s: string) => CODE.test(s);
const kindOf = (slug: string) => GAMES.find((k) => SLUG[k] === slug) ?? null;

// Where an address is, or null when it is no page of the site.
export function placeAt(path: string): Place | null {
  const parts = path.split("/").filter(Boolean);
  if (parts.length === 0) return { page: "home" };
  const [first, second] = parts;
  const kind = kindOf(first);
  if (parts.length === 1) {
    if (first === "join") return { page: "join" };
    if (kind) return { page: "setup", kind };
    if (isCode(first)) return { page: "game", code: first, kind: null };
  }
  if (parts.length === 2 && kind && isCode(second)) return { page: "game", code: second, kind };
  return null;
}

// The game an address is the address of, or null.
export function gameAt(path: string): string | null {
  const place = placeAt(path);
  return place?.page === "game" ? place.code : null;
}
