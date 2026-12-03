// Game engine, shared by the browser and the game server.
// Pass-the-phone games need no server: a 6-character code holds the settings and a random seed,
// so a reload deals the same cards again. Online games are dealt by the server (server/rooms.ts).

import { CATEGORIES, type Pair, type Word } from "./words";

export type Mode = 0 | 1 | 2; // 0 classic, 1 with hint, 2 undercover
export type Settings = { players: number; impostors: number; category: number; mode: Mode };
export type Game = Settings & { seed: number; code: string };
export type Deal = { word: Word; alt: Word; impostors: number[]; starter: number };

// What one player sees on their card. In Undercover the impostor gets a normal-looking card with the other word.
export type Card = { first: boolean } & ({ impostor: false; word: Word } | { impostor: true; hint: Word | null });

// 0 = Mixed (all categories), 1..n = CATEGORIES[i - 1]
export const CATEGORY_COUNT = CATEGORIES.length + 1;
export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 18;

const ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"; // no 0/O or 1/I to avoid typos

export const maxImpostors = (players: number) => Math.max(1, Math.min(3, Math.floor((players - 1) / 2)));

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function rng(seed: number) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(arr: T[], r: () => number): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// 26 bits of data + 4-bit checksum = 30 bits = 6 base-32 characters.
export function createGame(s: Settings): Game {
  const seed = Math.floor(Math.random() * 16384);
  const v26 = ((((s.players - 3) * 16 + s.category) * 4 + s.mode) * 4 + (s.impostors - 1)) * 16384 + seed;
  let v = v26 * 16 + (hash("c" + v26) & 15);
  let code = "";
  for (let i = 0; i < 6; i++) {
    code = ALPHABET[v % 32] + code;
    v = Math.floor(v / 32);
  }
  return { ...s, seed, code };
}

export function decodeGame(raw: string | null | undefined): Game | null {
  const code = String(raw ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (code.length !== 6) return null;
  let v = 0;
  for (const ch of code) {
    const i = ALPHABET.indexOf(ch);
    if (i < 0) return null;
    v = v * 32 + i;
  }
  const v26 = Math.floor(v / 16);
  if ((hash("c" + v26) & 15) !== v % 16) return null;
  const seed = v26 % 16384;
  const rest = Math.floor(v26 / 16384);
  const impostors = (rest % 4) + 1;
  const mode = Math.floor(rest / 4) % 4;
  const category = Math.floor(rest / 16) % 16;
  const players = Math.floor(rest / 256) + 3;
  if (mode > 2 || category >= CATEGORY_COUNT || impostors > 3 || players > MAX_PLAYERS) return null;
  return { players, impostors, category, mode: mode as Mode, seed, code };
}

export function pairPool(category: number): readonly Pair[] {
  return category === 0 ? CATEGORIES.flatMap((c) => c.pairs) : CATEGORIES[category - 1].pairs;
}

export function deal(game: Game, round: number): Deal {
  const pairs = pairPool(game.category);
  // A fixed shuffled order per game, so words don't repeat until the list runs out.
  const order = shuffle([...pairs.keys()], rng(hash(game.code + "order")));
  const r = rng(hash(game.code + ":" + round));
  let [word, alt] = pairs[order[(round - 1) % pairs.length]];
  if (r() < 0.5) [word, alt] = [alt, word];
  const seats = shuffle(Array.from({ length: game.players }, (_, i) => i + 1), r);
  const impostors = seats.slice(0, game.impostors).sort((a, b) => a - b);
  const others = seats.slice(game.impostors);
  const starter = others[Math.floor(r() * others.length)];
  return { word, alt, impostors, starter };
}

export function makeCard(mode: Mode, word: Word, alt: Word, impostor: boolean, first: boolean): Card {
  if (!impostor) return { first, impostor: false, word };
  if (mode === 2) return { first, impostor: false, word: alt };
  return { first, impostor: true, hint: mode === 1 ? alt : null };
}

export const passCard = (game: Game, d: Deal, player: number): Card =>
  makeCard(game.mode, d.word, d.alt, d.impostors.includes(player), player === d.starter);
