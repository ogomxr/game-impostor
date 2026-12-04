// Werewolf's animated rules (components/WolvesShow.tsx): what each scene shows, beat by beat. Only
// data, so the tests can check that every beat has its caption in each language (lib/i18n-rules.ts).

import type { Mayor, Role, Turn } from "./wolves";

export type Chapter = "game" | "night" | "day" | "win" | "mayor";
export const CHAPTERS: readonly Chapter[] = ["game", "night", "day", "win", "mayor"];

export type SceneId =
  | "village"
  | "nightfall"
  | "wolves"
  | "seer"
  | "traitor"
  | "doctor"
  | "witch"
  | "morning"
  | "talk"
  | "nominate"
  | "vote"
  | "verdict"
  | "tie"
  | "hunter"
  | "villager"
  | "villageWins"
  | "wolvesWin"
  | "finePrint"
  | "mayor";

// The village in every scene: ten people, three of them werewolves, as in a game of ten with the
// default roles. Seat 9 is the traitor in the scenes about him.
export const VILLAGE: readonly Role[] = ["villager", "wolf", "seer", "villager", "wolf", "doctor", "hunter", "wolf", "witch", "villager"];
export const WOLVES: readonly number[] = [1, 4, 7];
export const TRAITOR = 9;

// What the mayor says aloud: a key of `say` in lib/i18n-wolves.ts.
export type Call = "cards" | "sleep" | "city" | "hunter" | "talk" | "nominate" | "vote" | `wake.${Turn}` | `sleepTurn.${Turn}`;

// A mark on one person: the werewolves' choice, the doctor's protection, the seer's answer, the
// witch's potions, someone talking, or nominated in the vote.
export type Mark = "kill" | "shield" | "wolf" | "ok" | "save" | "poison" | "talk" | "nominated";

// A line from one person to another: the werewolves choosing, the seer looking, the traitor seeing
// the werewolves, the witch's poison, the hunter's shot, or a vote.
export type Line = [from: number, to: number, kind: "kill" | "check" | "sees" | "poison" | "shot" | "vote"];

export type Beat = {
  night?: boolean;
  roles?: "none" | "cards" | "all"; // what is on the badges above the heads: nothing, cards face down, or the roles (the default)
  awake?: readonly number[]; // at night, the ones with their eyes open. By day everyone is awake.
  glow?: readonly number[]; // in the spotlight
  dead?: readonly number[];
  marks?: readonly [seat: number, mark: Mark][];
  lines?: readonly Line[];
  votes?: Readonly<Record<number, number>>; // votes counted, above the heads
  call?: Call;
  mayor?: Mayor | "both"; // shows this mayor, whichever one is chosen
  score?: boolean; // werewolves alive against everyone else alive
  won?: "village" | "wolves";
  traitor?: boolean; // seat 9 is the traitor
  need?: Role; // only for games with this role
};

export type Scene = { id: SceneId; chapter: Chapter; role?: Role; beats: readonly Beat[] };

const W = WOLVES;
const N = true; // night

export const SCENES: readonly Scene[] = [
  // ---- The game
  {
    id: "village",
    chapter: "game",
    beats: [
      { roles: "none" },
      { roles: "cards", call: "cards" },
      { glow: W },
      { night: N },
      { marks: [[0, "talk"], [4, "talk"], [8, "talk"]] },
    ],
  },

  // ---- The night, in the order the roles are called
  { id: "nightfall", chapter: "night", beats: [{ night: N, call: "sleep" }] },
  {
    id: "wolves",
    chapter: "night",
    role: "wolf",
    beats: [
      { night: N, call: "wake.wolves", awake: W, glow: W },
      { night: N, call: "wake.wolves", awake: W, glow: W, lines: W.map((s) => [s, 3, "kill"] as Line), marks: [[3, "kill"]] },
      { night: N, call: "sleepTurn.wolves", marks: [[3, "kill"]] },
    ],
  },
  {
    id: "seer",
    chapter: "night",
    role: "seer",
    beats: [
      { night: N, call: "wake.seer", awake: [2], glow: [2] },
      { night: N, call: "wake.seer", awake: [2], glow: [2], lines: [[2, 4, "check"]], marks: [[4, "wolf"]] },
      { night: N, call: "sleepTurn.seer", awake: [2], glow: [2], lines: [[2, 0, "check"]], marks: [[0, "ok"]] },
    ],
  },
  {
    id: "traitor",
    chapter: "night",
    role: "traitor",
    beats: [
      { night: N, traitor: true, call: "wake.traitor", awake: [TRAITOR], glow: [TRAITOR], lines: W.map((s) => [TRAITOR, s, "sees"] as Line) },
      { traitor: true, glow: [TRAITOR, ...W], marks: [[TRAITOR, "talk"]] },
    ],
  },
  {
    id: "doctor",
    chapter: "night",
    role: "doctor",
    beats: [
      { night: N, call: "wake.doctor", awake: [5], glow: [5], marks: [[2, "shield"]] },
      { night: N, call: "sleepTurn.doctor", glow: [5], marks: [[3, "kill"], [3, "shield"]] },
    ],
  },
  {
    id: "witch",
    chapter: "night",
    role: "witch",
    beats: [
      { night: N, call: "wake.witch", awake: [8], glow: [8], marks: [[3, "kill"]] },
      { night: N, call: "wake.witch", awake: [8], glow: [8], marks: [[3, "kill"], [3, "save"]] },
      { night: N, call: "sleepTurn.witch", awake: [8], glow: [8], marks: [[3, "save"], [7, "poison"]], lines: [[8, 7, "poison"]] },
    ],
  },
  { id: "morning", chapter: "night", beats: [{ call: "city", dead: [7], marks: [[3, "save"]] }] },

  // ---- The day
  {
    id: "talk",
    chapter: "day",
    beats: [
      { call: "talk", marks: [[0, "talk"], [4, "talk"], [8, "talk"]] },
      { call: "talk", marks: [[2, "talk"], [7, "talk"], [9, "talk"]] },
    ],
  },
  {
    id: "nominate",
    chapter: "day",
    beats: [
      {
        call: "nominate",
        lines: [[0, 4, "vote"], [2, 4, "vote"], [9, 4, "vote"], [1, 3, "vote"]],
        marks: [[4, "nominated"], [3, "nominated"]],
      },
    ],
  },
  {
    id: "vote",
    chapter: "day",
    beats: [
      {
        call: "vote",
        lines: [...[0, 2, 3, 5, 6, 8, 9].map((s) => [s, 4, "vote"] as Line), ...W.filter((s) => s !== 4).map((s) => [s, 3, "vote"] as Line), [4, 3, "vote"]],
        marks: [[4, "nominated"], [3, "nominated"]],
        votes: { 4: 7, 3: 3 },
      },
    ],
  },
  { id: "verdict", chapter: "day", beats: [{ dead: [4], votes: { 4: 7, 3: 3 } }] },
  { id: "tie", chapter: "day", beats: [{ marks: [[4, "nominated"], [3, "nominated"]], votes: { 4: 4, 3: 4 } }] },
  {
    id: "hunter",
    chapter: "day",
    role: "hunter",
    beats: [
      { call: "hunter", dead: [6], glow: [6] },
      { call: "hunter", dead: [6, 1], glow: [6], lines: [[6, 1, "shot"]] },
    ],
  },
  { id: "villager", chapter: "day", role: "villager", beats: [{ glow: [0, 3, 9], marks: [[0, "talk"], [3, "talk"], [9, "talk"]] }] },

  // ---- Who wins: the most important part
  {
    id: "villageWins",
    chapter: "win",
    beats: [{ score: true }, { score: true, dead: W, won: "village" }],
  },
  {
    id: "wolvesWin",
    chapter: "win",
    beats: [
      { score: true, glow: W },
      { score: true, dead: [5, 6] },
      { score: true, night: N, dead: [5, 6, 0], marks: [[0, "kill"]] },
      { score: true, dead: [5, 6, 0, 9], votes: { 9: 5 } },
      { score: true, dead: [5, 6, 0, 9], won: "wolves" },
      { score: true, dead: [5, 6], glow: W },
    ],
  },
  {
    id: "finePrint",
    chapter: "win",
    beats: [
      { score: true, dead: [0, 3, 5] },
      // the werewolves kill the hunter: 1 against 1, but his shot comes before the count
      { score: true, need: "hunter", night: N, dead: [0, 1, 3, 4, 5, 8, 9, 6], glow: [6], marks: [[6, "kill"]] },
      { score: true, need: "hunter", dead: [0, 1, 3, 4, 5, 8, 9, 6, 7], glow: [6], lines: [[6, 7, "shot"]], won: "village" },
      { score: true, need: "traitor", traitor: true, dead: [0, 1, 3, 4, 5, 6], glow: [TRAITOR] },
    ],
  },

  // ---- Who runs the game
  {
    id: "mayor",
    chapter: "mayor",
    beats: [{ roles: "none", mayor: "both" }, { mayor: "app", call: "sleep" }, { mayor: "host", call: "sleep" }],
  },
];

// The beats to play, in order: only the scenes and beats for roles the game has, when it is known.
export type Item = { scene: Scene; beat: Beat; index: number };
export function playlist(roles?: readonly Role[]): Item[] {
  const has = (r: Role | undefined) => !r || !roles || roles.includes(r);
  return SCENES.filter((s) => has(s.role)).flatMap((scene) =>
    scene.beats.map((beat, index) => ({ scene, beat, index })).filter((x) => has(x.beat.need)),
  );
}

// Who is alive in a beat, and the two sides of the count that decides who wins: the werewolves
// against everyone else (the traitor among them).
export function score(beat: Beat): { wolves: number; others: number } {
  const alive = VILLAGE.map((_, seat) => seat).filter((seat) => !beat.dead?.includes(seat));
  const wolves = alive.filter((seat) => VILLAGE[seat] === "wolf").length;
  return { wolves, others: alive.length - wolves };
}

// A seat's role in a beat.
export const roleAt = (beat: Beat, seat: number): Role => (beat.traitor && seat === TRAITOR ? "traitor" : VILLAGE[seat]);
