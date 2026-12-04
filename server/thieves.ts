// One game room of Thieves & Police (the rules are in lib/thieves.ts), kept in the game server's
// memory. It deals the roles, keeps the night's choices and runs the clock: the talk, the
// nominations and the vote, and the whole night when the app is the mayor. Every phone gets a view
// with only what it may know (view()).

import {
  MIN_PLAYERS,
  NOMINATE_SECONDS,
  TURN_ROLE,
  VOTE_SECONDS,
  castFor,
  cleanName,
  dealRoles,
  nightSteps,
  thievesChoice,
  verdict,
  winner,
  type Action,
  type Cast,
  type Check,
  type Choice,
  type Out,
  type Outcome,
  type Player,
  type Role,
  type Stage,
  type Step,
  type ThievesSettings,
  type ThievesView,
  type Turn,
  type Winner,
} from "../lib/thieves";

// When the app is the mayor, the night's parts last this many seconds. A turn ends once it's taken,
// but not before its shortest time, and a turn nobody is left to take still lasts a while: how long
// the night takes mustn't give away who is still in the game.
const SLEEP = 6;
const ACCOMPLICE = 8; // she only looks at the thieves
const TURN: Record<"thieves" | "police" | "doctor", [shortest: number, longest: number]> = {
  thieves: [12, 45],
  police: [10, 30],
  doctor: [10, 30],
};
const ABSENT_EXTRA = 6;
const VERDICT = 8; // then night falls

type Member = { id: string; seat: number; name: string; role: Role; alive: boolean; out?: Out; outDay?: number };
type Tally<T> = { seat: T; by: number[] }[]; // who chose whom

export type ThievesHooks = {
  changed(): void; // send every phone its view again
  online(id: string): boolean; // whether this player's phone is connected
  ids(): string[]; // the players in the room
  random(): number;
  second: number; // milliseconds in a second of the game's clock (tests make it short)
};

export class Thieves {
  private names = new Map<string, { seat: number; name: string }>(); // everyone in the room who entered a name
  private nextSeat = 1;
  private members = new Map<string, Member>(); // this game's players, by player id
  private cast: Cast | null = null;
  private steps: Step[] = [];
  private stage: Stage = "lobby";
  private step: Step | null = null;
  private id = 0;
  private day = 0;
  private started = 0; // when this stage or turn began
  private deadline: number | null = null; // when its clock runs out
  private timer: NodeJS.Timeout | null = null;
  // tonight
  private kills = new Map<string, number | null>(); // each thief's choice
  private checked = false;
  private heal: number | null = null;
  private lastHeal: number | null = null;
  private checks: Check[] = [];
  private died: number | null = null;
  private saved: number | null = null;
  // today
  private nominations = new Map<string, number | null>(); // null: nobody
  private votes = new Map<string, number | null>(); // null: no one
  private ballots: Tally<number | null> = []; // the vote as it was counted, for its verdict
  private out: number | null = null;
  private outcome: Outcome | null = null;
  private won: Winner | null = null;

  constructor(
    readonly settings: ThievesSettings,
    private readonly host: string,
    private readonly hooks: ThievesHooks,
  ) {}

  private get app() {
    return this.settings.mayor === "app";
  }
  private get playing() {
    return this.stage !== "lobby" && this.stage !== "end";
  }
  private living() {
    return [...this.members.values()].filter((m) => m.alive);
  }
  private actors(turn: Turn) {
    return this.living().filter((m) => m.role === TURN_ROLE[turn]);
  }
  private at(seat: number) {
    for (const m of this.members.values()) if (m.seat === seat) return m;
    return undefined;
  }

  // A phone's name, which puts it in the next game; null takes it out again (the host's phone used
  // as a shared screen, such as a TV). Returns the name given, made unique, or undefined if refused:
  // the mayor doesn't play, and players keep their names until their game is over.
  setName(id: string, raw: unknown): string | null | undefined {
    if ((id === this.host && !this.app) || (this.members.has(id) && this.playing)) return undefined;
    if (raw === null) {
      this.names.delete(id);
      this.hooks.changed();
      return null;
    }
    const name = cleanName(raw);
    if (!name) return undefined;
    const taken = new Set([...this.names].filter(([other]) => other !== id).map(([, n]) => n.name.toLowerCase()));
    let unique = name;
    for (let n = 2; taken.has(unique.toLowerCase()); n++) unique = `${name} ${n}`;
    this.names.set(id, { seat: this.names.get(id)?.seat ?? this.nextSeat++, name: unique });
    this.hooks.changed();
    return unique;
  }

  // Host only. `id` is the stage on the host's screen, so a double tap doesn't skip one.
  next(by: string, id: unknown) {
    if (by !== this.host || id !== this.id) return;
    if (this.app && this.stage === "night") return; // the app runs the night: nobody can hurry a turn
    this.advance();
  }

  private advance() {
    switch (this.stage) {
      case "lobby":
        return this.deal();
      case "cards":
      case "verdict":
        return this.nightfall();
      case "night": {
        const next = this.steps[this.steps.indexOf(this.step!) + 1];
        return next ? this.go("night", next) : this.dawn();
      }
      case "talk":
        return this.go("nominate");
      case "nominate":
        if (this.nominees().length) return this.go("vote");
        this.outcome = "nobody";
        return this.go("verdict");
      case "vote":
        return this.count();
      case "end":
        this.members = new Map();
        this.cast = null;
        return this.go("lobby");
    }
  }

  // To everyone online who entered a name.
  private deal() {
    const ids = [...this.names.keys()].filter((id) => this.hooks.online(id));
    if (ids.length < MIN_PLAYERS) return;
    this.cast = castFor(this.settings, ids.length);
    const roles = dealRoles(ids, this.cast, this.hooks.random);
    this.members = new Map(ids.map((id) => [id, { id, ...this.names.get(id)!, role: roles.get(id)!, alive: true }]));
    this.steps = nightSteps(this.cast);
    this.day = 0;
    this.lastHeal = null;
    this.checks = [];
    this.ballots = [];
    this.died = this.out = this.outcome = this.won = null;
    this.go("cards");
  }

  private nightfall() {
    this.day += 1;
    this.kills.clear();
    this.checked = false;
    this.heal = this.died = this.saved = this.out = this.outcome = null;
    this.nominations.clear();
    this.votes.clear();
    this.ballots = [];
    this.go("night", "sleep");
  }

  // Morning: the thieves' choice is killed, unless the doctor healed them.
  private dawn() {
    const target = thievesChoice(
      this.actors("thieves").map((m) => this.kills.get(m.id) ?? null),
      this.hooks.random,
    );
    const victim = target === null ? undefined : this.at(target);
    if (victim?.alive) {
      if (this.heal === victim.seat) this.saved = victim.seat;
      else {
        this.remove(victim, "night");
        this.died = victim.seat;
      }
    }
    this.lastHeal = this.heal;
    if (!this.over()) this.go("talk");
  }

  // The vote's verdict. Votes for someone who has left meanwhile don't count.
  private count() {
    this.ballots = this.tally(this.votes, true); // before whoever is voted out is out
    const ballots = this.living()
      .map((m) => this.votes.get(m.id))
      .filter((b): b is number | null => b === null || (b !== undefined && !!this.at(b)?.alive));
    const { out, tie } = verdict(ballots);
    const m = out === null ? undefined : this.at(out);
    this.died = null;
    if (m) {
      this.remove(m, "vote");
      this.out = m.seat;
      this.outcome = "out";
    } else this.outcome = tie ? "tie" : "none";
    if (!this.over()) this.go("verdict");
  }

  private remove(m: Member, how: Out) {
    m.alive = false;
    m.out = how;
    m.outDay = this.day;
  }

  // Ends the game once a side has won.
  private over() {
    const w = winner(this.living().map((m) => m.role));
    if (!w) return false;
    this.won = w;
    this.go("end");
    return true;
  }

  private nominees() {
    const seats = new Set<number>();
    for (const [id, seat] of this.nominations) if (seat !== null && this.members.get(id)?.alive && this.at(seat)?.alive) seats.add(seat);
    return [...seats].sort((a, b) => a - b);
  }

  private go(stage: Stage, step: Step | null = null) {
    this.stage = stage;
    this.step = step;
    this.id += 1;
    this.started = Date.now();
    this.stopClock();
    if (stage === "night") this.startTurn();
    else if (stage === "talk") this.clock(this.settings.talk, this.app); // the mayor starts the vote
    else if (stage === "nominate") this.clock(NOMINATE_SECONDS, true);
    else if (stage === "vote") this.clock(VOTE_SECONDS, true);
    else if (stage === "verdict" && this.app) this.clock(VERDICT, true);
    this.hooks.changed();
  }

  // The stage's clock. `advance`: when it runs out, the game goes on by itself.
  private clock(seconds: number, advance: boolean) {
    this.deadline = this.started + seconds * this.hooks.second;
    if (advance) this.wake(this.deadline);
  }

  private wake(at: number) {
    if (this.timer) clearTimeout(this.timer);
    const id = this.id;
    this.timer = setTimeout(() => this.id === id && this.advance(), Math.max(0, at - Date.now()));
    this.timer.unref?.(); // a game's clock never keeps the process alive on its own
  }

  private stopClock() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.deadline = null;
  }

  // The room is closing.
  stop() {
    this.stopClock();
  }

  // When the app is the mayor, it moves the night on. The mayor does it with Next.
  private startTurn() {
    if (!this.app) return;
    const step = this.step!;
    if (step === "sleep") return this.clock(SLEEP, true);
    if (step === "accomplice") return this.clock(ACCOMPLICE, true);
    const [shortest, longest] = TURN[step];
    if (this.actors(step).length === 0) return this.clock(shortest + this.hooks.random() * ABSENT_EXTRA, true);
    this.clock(longest, true);
  }

  // When the app is the mayor, a turn that has been taken ends early, but not before its shortest time.
  private taken() {
    const step = this.step;
    if (!this.app || this.stage !== "night" || (step !== "thieves" && step !== "police" && step !== "doctor")) return;
    const actors = this.actors(step);
    let done = actors.length === 0; // the last of them left
    if (!done && step === "thieves") {
      const picks = actors.map((m) => this.kills.get(m.id) ?? null);
      done = picks[0] !== null && picks.every((p) => p === picks[0]);
    } else if (!done) done = step === "police" ? this.checked : this.heal !== null;
    if (!done) return;
    const end = Math.max(this.started + TURN[step][0] * this.hooks.second, Date.now());
    if (this.deadline !== null && end >= this.deadline) return;
    this.deadline = end;
    this.wake(end);
  }

  // What this player can choose right now, if anything.
  private options(m: Member | undefined): { kind: Choice; seats: number[] } | null {
    if (!m?.alive) return null;
    const living = this.living();
    const others = living.filter((o) => o !== m).map((o) => o.seat);
    if (this.stage === "nominate") return { kind: "nominate", seats: others };
    if (this.stage === "vote") return { kind: "vote", seats: this.nominees().filter((s) => s !== m.seat) };
    const step = this.step;
    if (this.stage !== "night" || !step || step === "sleep" || step === "accomplice" || TURN_ROLE[step] !== m.role) return null;
    if (step === "thieves") return { kind: "kill", seats: living.filter((o) => o.role !== "thief").map((o) => o.seat) };
    if (step === "police") return { kind: "check", seats: others };
    return { kind: "heal", seats: living.map((o) => o.seat).filter((s) => s !== this.lastHeal) }; // not the same person two nights running
  }

  // `id` is the stage on the player's screen: a choice made for one that is over doesn't count.
  pick(by: string, id: unknown, seat: unknown) {
    const o = this.options(this.members.get(by));
    if (!o || id !== this.id || !(seat === null || (typeof seat === "number" && o.seats.includes(seat)))) return;
    if (o.kind === "kill") this.kills.set(by, seat);
    else if (o.kind === "check") {
      if (seat === null || this.checked) return; // one check a night, and it can't be taken back
      this.checked = true;
      this.checks.push({ seat, thief: this.at(seat)!.role === "thief", day: this.day });
    } else if (o.kind === "heal") this.heal = seat;
    else if (o.kind === "nominate") this.nominations.set(by, seat);
    else this.votes.set(by, seat);
    if (!this.settle()) this.hooks.changed();
  }

  // After a choice, or someone leaving: the nominations and the vote end once everyone still in has
  // chosen, and a night turn once it is taken. Returns true if the game moved on (and told everyone).
  private settle() {
    if (this.stage === "nominate" || this.stage === "vote") {
      const chosen = this.stage === "nominate" ? this.nominations : this.votes;
      if (this.living().every((m) => chosen.has(m.id))) {
        this.advance();
        return true;
      }
    }
    this.taken();
    return false;
  }

  // A player has left the room, or stayed offline too long. In a game, they're out of it.
  removed(id: string) {
    this.names.delete(id);
    const m = this.members.get(id);
    if (!m?.alive || !this.playing) return;
    this.remove(m, "left");
    this.kills.delete(id);
    this.nominations.delete(id);
    this.votes.delete(id);
    // A game that ends because someone left ends without news of a death or a vote.
    if (winner(this.living().map((p) => p.role))) this.died = this.out = this.outcome = null;
    if (!this.over()) this.settle();
  }

  // Who chose whom, by seat, with "no one" last. Only the choices of players still in, for players
  // still in, count.
  private tally(choices: Map<string, number | null>, keepNull: boolean): Tally<number | null> {
    const groups = new Map<number | null, number[]>();
    for (const [pid, target] of choices) {
      const voter = this.members.get(pid);
      if (!voter?.alive || (target === null ? !keepNull : !this.at(target)?.alive)) continue;
      groups.set(target, [...(groups.get(target) ?? []), voter.seat].sort((a, b) => a - b));
    }
    return [...groups].map(([seat, by]) => ({ seat, by })).sort((a, b) => (a.seat ?? Infinity) - (b.seat ?? Infinity));
  }

  view(id: string, room: { code: string; host: boolean; hostOnline: boolean }): ThievesView {
    const mayor = id === this.host && !this.app;
    const me = this.members.get(id);
    const ended = this.stage === "end";
    const knows = (m: Member) => m === me || ended || mayor || (m.role === "thief" && (me?.role === "thief" || me?.role === "accomplice"));
    const online = (pid: string) => this.hooks.ids().includes(pid) && this.hooks.online(pid);

    const players: Player[] = [];
    if (this.stage !== "lobby")
      for (const m of this.members.values())
        players.push({
          seat: m.seat,
          name: m.name,
          online: online(m.id),
          playing: true,
          alive: m.alive,
          ...(m.out && { out: m.out, outDay: m.outDay }),
          ...(knows(m) && { role: m.role }),
        });
    for (const [pid, n] of this.names)
      if (!this.members.has(pid) || this.stage === "lobby") players.push({ ...n, online: online(pid), playing: false, alive: true });
    players.sort((a, b) => a.seat - b.seat);

    // At night, only those taking the turn (and the mayor) see its clock.
    const step = this.stage === "night" ? this.step : null;
    const myTurn = !!step && step !== "sleep" && !!me?.alive && TURN_ROLE[step] === me.role;
    const left = this.deadline !== null && (!step || mayor || myTurn) ? Math.max(0, this.deadline - Date.now()) : null;

    const o = this.options(me);
    const chosen = o?.kind === "nominate" ? this.nominations : o?.kind === "vote" ? this.votes : null;
    const pick = !o
      ? null
      : o.kind === "kill"
        ? this.kills.get(id)
        : o.kind === "heal"
          ? this.heal
          : o.kind === "check"
            ? this.checked
              ? this.checks.at(-1)!.seat
              : null
            : chosen!.get(id);
    const act: Action | null = o && {
      kind: o.kind,
      options: o.seats,
      pick: pick ?? null,
      passed: chosen?.get(id) === null,
      done: o.kind === "check" && this.checked,
    };

    const day = this.stage === "nominate" || this.stage === "vote" || this.stage === "verdict";

    return {
      game: "thieves",
      code: room.code,
      settings: this.settings,
      host: room.host,
      hostOnline: room.hostOnline,
      you: this.names.get(id)?.seat ?? me?.seat ?? null,
      waiting: this.hooks.ids().filter((pid) => pid !== this.host && !this.names.has(pid)).length,
      players,
      cast: this.cast,
      stage: this.stage,
      step: this.step,
      id: this.id,
      day: this.day,
      left,
      role: me?.role ?? null,
      act,
      ...(step === "thieves" &&
        (mayor || (me?.alive && me.role === "thief")) && {
          picks: this.actors("thieves").map((m) => ({ seat: m.seat, pick: this.kills.get(m.id) ?? null })),
        }),
      ...((mayor || me?.role === "police") && { checks: this.checks }),
      ...((mayor || me?.role === "doctor") && { healed: this.lastHeal }),
      ...(mayor && step && { heal: this.heal }),
      ...(mayor && this.stage === "talk" && { saved: this.saved }),
      ...((this.stage === "talk" || ended) && { died: this.died }),
      ...(day && { nominated: this.tally(this.nominations, false) as Tally<number> }),
      ...(this.stage === "vote" && { votes: this.tally(this.votes, true) }),
      ...(this.stage === "verdict" && { votes: this.ballots }),
      ...((this.stage === "verdict" || ended) && { out: this.out, outcome: this.outcome }),
      ...(ended && { winner: this.won }),
    };
  }
}
