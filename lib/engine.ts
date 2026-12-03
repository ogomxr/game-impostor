// Game rules shared by the browser and the game server. The server deals the cards (server/rooms.ts).

import { CATEGORIES, type Pair, type Word } from "./words";

export type Mode = 0 | 1 | 2; // 0 classic, 1 with hint, 2 undercover

// What one player sees on their card. In Undercover the impostor gets a normal-looking card with the other word.
export type Card = { first: boolean } & ({ impostor: false; word: Word } | { impostor: true; hint: Word | null });

// 0 = Mixed (all categories), 1..n = CATEGORIES[i - 1]
export const CATEGORY_COUNT = CATEGORIES.length + 1;
export const MIN_PLAYERS = 3;

export const maxImpostors = (players: number) => Math.max(1, Math.min(3, Math.floor((players - 1) / 2)));

export function shuffle<T>(arr: T[], r: () => number): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function pairPool(category: number): readonly Pair[] {
  return category === 0 ? CATEGORIES.flatMap((c) => c.pairs) : CATEGORIES[category - 1].pairs;
}

export function makeCard(mode: Mode, word: Word, alt: Word, impostor: boolean, first: boolean): Card {
  if (!impostor) return { first, impostor: false, word };
  if (mode === 2) return { first, impostor: false, word: alt };
  return { first, impostor: true, hint: mode === 1 ? alt : null };
}
