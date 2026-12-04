// Thieves & Police (Хулгайч цагдаа): the rules, shared by the phones and the game server, which runs
// each game (server/thieves.ts). A party game like Mafia. At night the city sleeps: the thieves choose
// someone to kill, the police check one person, the doctor heals one. By day everyone talks,
// nominates suspects and votes one of them out. The city wins once every thief is out; the thieves
// win once they are as many as everyone else.

import { shuffle } from "./engine";

export type Role = "thief" | "police" | "doctor" | "accomplice" | "citizen";
export const ROLES: readonly Role[] = ["thief", "police", "doctor", "accomplice", "citizen"];
export type Cast = Record<Role, number>; // how many of each role a game has

// A game's stages. "cards": everyone looks at their role. Then night, talk, nominations, vote and its
// verdict repeat until one side has won.
export type Stage = "lobby" | "cards" | "night" | "talk" | "nominate" | "vote" | "verdict" | "end";
// The night's turns: everyone closes their eyes ("sleep"), then each role wakes in turn.
export type Step = "sleep" | Turn;
export type Turn = "thieves" | "police" | "accomplice" | "doctor";
export const TURN_ROLE: Record<Turn, Role> = { thieves: "thief", police: "police", accomplice: "accomplice", doctor: "doctor" };
export type Winner = "city" | "thieves";
// Who runs the game. "app": the app calls each role at night, keeps the time and counts the votes,
// and everyone plays. "host": the host is the mayor, who reads out the calls, presses the buttons
// and doesn't play.
export type Mayor = "app" | "host";
export type ThievesSettings = { mayor: Mayor; thieves: number; police: boolean; doctor: boolean; accomplice: boolean; talk: number };

export const MIN_PLAYERS = 4;
export const ACCOMPLICE_FROM = 6; // players a game needs for an accomplice
export const TALK_SECONDS: readonly number[] = [60, 120, 180, 300];
export const NOMINATE_SECONDS = 20;
export const VOTE_SECONDS = 20;
export const NAME_MAX = 20;
export const DEFAULT_SETTINGS: ThievesSettings = { mayor: "app", thieves: 1, police: true, doctor: true, accomplice: true, talk: 120 };

// 1 thief up to 6 players, 2 from 7, 3 from 10.
export const maxThieves = (players: number) => Math.max(1, Math.min(3, Math.floor((players - 1) / 3)));

// The roles a game of `players` gets with these settings. Everyone else is a citizen.
export function castFor(s: ThievesSettings, players: number): Cast {
  const thief = Math.min(s.thieves, maxThieves(players));
  const police = s.police ? 1 : 0;
  const doctor = s.doctor ? 1 : 0;
  const accomplice = s.accomplice && players >= ACCOMPLICE_FROM ? 1 : 0;
  return { thief, police, doctor, accomplice, citizen: Math.max(0, players - thief - police - doctor - accomplice) };
}

// The night's steps, in order, for the roles a game has.
export function nightSteps(cast: Cast): Step[] {
  const steps: Step[] = ["sleep", "thieves"];
  if (cast.police) steps.push("police");
  if (cast.accomplice) steps.push("accomplice");
  if (cast.doctor) steps.push("doctor");
  return steps;
}

// Settings from a message or from storage, if they are valid.
export function parseThievesSettings(raw: unknown): ThievesSettings | null {
  if (!raw || typeof raw !== "object") return null;
  const { mayor, thieves, police, doctor, accomplice, talk } = raw as Record<string, unknown>;
  if (mayor !== "app" && mayor !== "host") return null;
  if (!Number.isInteger(thieves) || (thieves as number) < 1 || (thieves as number) > 3) return null;
  if (typeof police !== "boolean" || typeof doctor !== "boolean" || typeof accomplice !== "boolean") return null;
  if (typeof talk !== "number" || !TALK_SECONDS.includes(talk)) return null;
  return { mayor, thieves: thieves as number, police, doctor, accomplice, talk };
}

// Each player's role, at random.
export function dealRoles<T>(players: T[], cast: Cast, random: () => number): Map<T, Role> {
  const order = shuffle([...players], random);
  const roles = new Map<T, Role>();
  let i = 0;
  for (const role of ROLES) for (let k = 0; k < cast[role] && i < order.length; k++) roles.set(order[i++], role);
  return roles;
}

// Whom the thieves kill: the one they agreed on, or else the one most of them chose (a tie decided at
// random). Nobody if none of them chose.
export function thievesChoice(picks: (number | null)[], random: () => number): number | null {
  const counts = new Map<number, number>();
  for (const p of picks) if (p !== null) counts.set(p, (counts.get(p) ?? 0) + 1);
  if (counts.size === 0) return null;
  const top = Math.max(...counts.values());
  const best = [...counts].filter(([, n]) => n === top).map(([seat]) => seat);
  return best[Math.floor(random() * best.length)];
}

// The vote's result. Each ballot names a nominee, or null for "no one". The nominee with the most
// votes is out, unless another nominee, or "no one", has as many.
export function verdict(ballots: (number | null)[]): { out: number | null; tie: boolean } {
  const counts = new Map<number | null, number>();
  for (const b of ballots) counts.set(b, (counts.get(b) ?? 0) + 1);
  if (counts.size === 0) return { out: null, tie: false };
  const top = Math.max(...counts.values());
  const best = [...counts].filter(([, n]) => n === top).map(([seat]) => seat);
  return best.length > 1 ? { out: null, tie: true } : { out: best[0], tie: false };
}

// Who has won, from the roles still in the game. The accomplice counts with the city here: she can't
// kill, only help the thieves by talking.
export function winner(roles: Role[]): Winner | null {
  const thieves = roles.filter((r) => r === "thief").length;
  if (thieves === 0) return "city";
  return thieves >= roles.length - thieves ? "thieves" : null;
}

// A name as typed, tidied: no control characters, single spaces, at most NAME_MAX characters.
export function cleanName(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const name = raw.replace(/\p{C}/gu, "").replace(/\s+/g, " ").trim();
  return [...name].slice(0, NAME_MAX).join("").trim() || null;
}

// ---- What a phone receives (see server/thieves.ts). Only ever add to these: phones keep old pages open.

export type Out = "night" | "vote" | "left";
export type Player = {
  seat: number; // this player's number in the room, which choices name
  name: string;
  online: boolean;
  playing: boolean; // dealt into this game (nobody is in the lobby; people who joined later aren't)
  alive: boolean; // still in this game
  out?: Out; // how they went out of it
  outDay?: number; // on which night or day
  // Only when you may know it: everyone's once the game is over, all of them for the mayor, fellow
  // thieves for a thief, and the thieves for the accomplice. Your own is `role` in the view.
  role?: Role;
};
export type Choice = "kill" | "check" | "heal" | "nominate" | "vote";
export type Action = {
  kind: Choice;
  options: number[]; // the seats you can choose
  pick: number | null; // your choice so far
  passed: boolean; // nominate, vote: you chose nobody
  done: boolean; // check: made, and the answer is in `checks`
};
export type Check = { seat: number; thief: boolean; day: number };
// Why the verdict is what it is: someone is out, a tie, "no one" won the vote, nobody was nominated.
export type Outcome = "out" | "tie" | "none" | "nobody";

export type ThievesView = {
  game: "thieves";
  code: string;
  settings: ThievesSettings;
  host: boolean; // you created the game: you run it (and are the mayor, if settings.mayor is "host")
  hostOnline: boolean;
  you: number | null; // your seat; null until you enter a name (and always for the mayor)
  waiting: number; // phones in the room that haven't entered a name yet
  players: Player[]; // everyone who entered a name, by seat
  cast: Cast | null; // this game's roles; null in the lobby
  stage: Stage;
  step: Step | null; // the night's turn
  id: number; // goes up at every stage and turn: choices and the host's Next name it, so a late tap doesn't count for the next one
  day: number; // night 1 is followed by day 1
  left: number | null; // milliseconds left on the clock, if there's one you should see
  role: Role | null; // your role in this game
  act: Action | null; // what you can choose right now
  picks?: { seat: number; pick: number | null }[]; // the thieves' turn, for the thieves and the mayor: each thief's choice
  checks?: Check[]; // the police's checks, for the police and the mayor
  healed?: number | null; // for the doctor and the mayor: who was healed last night, who can't be healed tonight
  heal?: number | null; // for the mayor: whom the doctor heals tonight
  saved?: number | null; // for the mayor, by day: whom the doctor saved last night
  died?: number | null; // by day, and at the end: who was killed last night (null: nobody)
  nominated?: { seat: number; by: number[] }[]; // the nominations, the vote and its verdict: who was nominated, by whom
  votes?: { seat: number | null; by: number[] }[]; // the vote and its verdict: who voted for whom (null: no one)
  out?: number | null; // the verdict, and the end: who was voted out
  outcome?: Outcome | null;
  winner?: Winner | null; // the end
};
