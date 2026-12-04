// Impostor's animated rules (components/ImpostorShow.tsx): what each scene shows, beat by beat. Six
// friends, one of them the impostor; the word, the clues they say and the captions are in
// lib/i18n-rules.ts. Only data, so the tests can check that every beat has its caption in each language.

export type ImpostorChapter = "game" | "round" | "win" | "modes";
export const IMPOSTOR_CHAPTERS: readonly ImpostorChapter[] = ["game", "round", "win", "modes"];

export type ImpostorSceneId = "deal" | "clues" | "vote" | "caught" | "missed" | "modes";

export const PLAYERS = 6;
export const IMPOSTOR = 4; // the impostor's seat

// The cards over the heads: none, face down, or face up (the word, or the impostor's card).
export type Cards = "none" | "down" | "up";
type Vote = [from: number, to: number];

export type ImpostorBeat = {
  cards?: Cards; // default "down"
  shown?: number[]; // cards shown to everyone, face up whatever `cards` says
  secret?: boolean; // the impostor's mask is hidden: the viewer doesn't know yet who it is
  impostors?: number[]; // default [IMPOSTOR]
  undercover?: boolean; // the impostors' cards have the other word
  said?: [seat: number, clue: number][]; // words said aloud: the clues in lib/i18n-rules.ts
  glow?: number[];
  votes?: Vote[]; // drawn from voter to voted, and counted
  tally?: Vote[]; // only counted
  caught?: number; // the one with the most votes
  guess?: { word: "word" | "alt"; right: boolean }; // the caught impostor's guess at the word
  won?: "players" | "impostor";
};

export type ImpostorScene = { id: ImpostorSceneId; chapter: ImpostorChapter; beats: ImpostorBeat[] };

// One word each, going round. The impostor's (4) is vague: they don't know the word. Clue 6 is the
// undercover impostor's: about their own, similar word.
const CLUES: [number, number][] = [0, 1, 2, 3, 4, 5].map((seat) => [seat, seat]);
const VOTES: Vote[] = [
  [0, IMPOSTOR],
  [1, IMPOSTOR],
  [2, IMPOSTOR],
  [3, 1],
  [IMPOSTOR, 3],
  [5, IMPOSTOR],
];
const MISSED: Vote[] = [
  [0, 1],
  [1, IMPOSTOR],
  [2, 1],
  [3, 1],
  [IMPOSTOR, 1],
  [5, 2],
];

export const IMPOSTOR_SCENES: readonly ImpostorScene[] = [
  {
    id: "deal",
    chapter: "game",
    beats: [{ cards: "none", secret: true }, { secret: true }, { cards: "up" }, { cards: "up", glow: [IMPOSTOR] }],
  },
  {
    id: "clues",
    chapter: "round",
    beats: [{ said: CLUES.slice(0, 1), glow: [0] }, { said: CLUES.slice(0, 4), glow: [IMPOSTOR] }, { said: CLUES.slice(0, 5), glow: [IMPOSTOR] }, { said: CLUES }],
  },
  {
    id: "vote",
    chapter: "round",
    beats: [
      { cards: "none", votes: VOTES },
      { cards: "none", tally: VOTES, caught: IMPOSTOR, shown: [IMPOSTOR] },
    ],
  },
  // Who wins: the most important part
  {
    id: "caught",
    chapter: "win",
    beats: [
      { cards: "none", caught: IMPOSTOR, shown: [IMPOSTOR], glow: [IMPOSTOR] },
      { cards: "none", caught: IMPOSTOR, shown: [IMPOSTOR], guess: { word: "alt", right: false }, won: "players" },
      { cards: "none", caught: IMPOSTOR, shown: [IMPOSTOR], guess: { word: "word", right: true }, won: "impostor" },
    ],
  },
  {
    id: "missed",
    chapter: "win",
    beats: [{ cards: "none", tally: MISSED, caught: 1, shown: [1], won: "impostor" }, { said: CLUES }],
  },
  {
    id: "modes",
    chapter: "modes",
    beats: [
      { cards: "up", glow: [IMPOSTOR] },
      { cards: "up", undercover: true, glow: [IMPOSTOR] },
      { undercover: true, said: [...CLUES.slice(0, 4), [IMPOSTOR, 6]], glow: [IMPOSTOR] },
      { cards: "up", impostors: [1, IMPOSTOR] },
      {},
    ],
  },
];

export const impostorPlaylist = () => IMPOSTOR_SCENES.flatMap((scene) => scene.beats.map((beat, index) => ({ scene, beat, index })));
