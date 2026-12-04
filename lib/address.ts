// A game's own address on the site is its code, as in /4209 (app/[code]/page.tsx).

import { CODE_LENGTH } from "./protocol";

const GAME_PATH = new RegExp(`^/(\\d{${CODE_LENGTH}})$`);

export const gamePath = (code: string) => `/${code}`;

// The game a path is the address of, or null.
export const gameAt = (path: string) => GAME_PATH.exec(path)?.[1] ?? null;
