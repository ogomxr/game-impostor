"use client";

// Wolves: the game's screens. The rules are in lib/wolves.ts; the game itself runs on the game server
// (server/wolves.ts), which sends each phone only what it may know. Who sees what:
//   players     their card, their turn at night, then the talk, the nominations and the vote
//   the mayor   when the host is the mayor (settings.mayor "host"): the host doesn't play, sees every
//               role, reads out the calls and moves the game on
//   the host    when the app is the mayor: plays too after entering a name, or else is a shared screen,
//               such as a TV. Either way its device speaks the calls (useVoice).
// Every role's card looks the same from a step away (RoleArt.tsx). Rendered only in the browser, so
// window and storage can be read directly.

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import type { Lang, Strings } from "@/lib/i18n";
import { wolvesStrings, type WolvesStrings } from "@/lib/i18n-wolves";
import {
  MIN_PLAYERS,
  NAME_MAX,
  ROLES,
  SPECIALS,
  TURN_ROLE,
  castFor,
  nightSteps,
  type Cast,
  type Check,
  type Player,
  type Role,
  type Stage,
  type Step,
  type WolvesView,
} from "@/lib/wolves";
import { rulesStrings } from "@/lib/i18n-rules";
import { WolvesShow } from "./WolvesShow";
import { primeSpeech } from "./speech";
import { ConfirmEnd, Invite, Moon, Spinner } from "./Parts";
import { Disguise, RoleArt } from "./RoleArt";
import { RoleList } from "./RoleList";
import { RoleRules } from "./RoleRules";
import { SecretCard } from "./SecretCard";
import type { useRoom } from "./useRoom";
import { useVoice } from "./useVoice";

type Room = ReturnType<typeof useRoom>;
type Props = { t: Strings; lang: Lang; room: Room; v: WolvesView; trouble: string | null; onLeave: () => void };

// What every part of the screen needs.
type G = {
  t: Strings;
  tt: WolvesStrings;
  lang: Lang;
  room: Room;
  v: WolvesView;
  app: boolean; // the app is the mayor
  mayor: boolean; // this device is the mayor: the host, when the app isn't
  screen: boolean; // a shared screen, such as a TV: the host's device without a name, when the app is the mayor
  player: boolean; // dealt into this game
  me: Player | undefined; // this phone's player
  name: (seat: number | null | undefined) => string;
  unlock: () => void; // lets the app's voice speak: browsers play sound only after a tap
};

const NAME_KEY = "ominigames-name"; // localStorage: the name last entered, for the next game
const SCREEN_KEY = "wolves-screen"; // sessionStorage: the host chose to use this device as a shared screen
const DAY: readonly Stage[] = ["hunter", "talk", "nominate", "vote", "verdict"]; // the day's stages

export function WolvesScreen({ t, lang, room, v, trouble, onLeave }: Props) {
  const tt = wolvesStrings(lang);
  const [ending, setEnding] = useState(false); // the host is being asked whether to end the game
  const app = v.settings.mayor === "app";
  const voice = useVoice(lang, v.host && app);
  const g: G = {
    t,
    tt,
    lang,
    room,
    v,
    app,
    mayor: v.host && !app,
    screen: v.host && app && v.you === null && v.role === null,
    player: v.role !== null,
    me: v.players.find((p) => p.seat === v.you),
    name: (seat) => (seat == null ? tt.noOne : (v.players.find((p) => p.seat === seat)?.name ?? "?")),
    unlock: voice.unlock,
  };

  // At night every phone goes dark.
  useEffect(() => {
    document.body.classList.toggle("night", v.stage === "night");
  }, [v.stage]);
  useEffect(() => () => document.body.classList.remove("night"), []);

  // The app's voice says each new stage and turn once, but not the one on screen when the page opened.
  const first = useRef<number | null>(null);
  useEffect(() => {
    if (first.current === null) first.current = v.id;
    else if (v.id !== first.current) voice.say(spoken(g), v.id);
  }, [v.id]);

  const label =
    v.stage === "lobby"
      ? tt.mayorIs[v.settings.mayor]
      : v.stage === "cards"
        ? tt.cards
        : v.stage === "night"
          ? tt.night(v.day)
          : v.stage === "end"
            ? tt.over
            : tt.day(v.day);

  let body: ReactNode;
  if (v.stage === "lobby") body = <Lobby g={g} />;
  else if (v.stage === "cards") body = <Cards g={g} />;
  else if (v.stage === "night") body = <Night g={g} />;
  else if (v.stage === "hunter") body = <HunterShot g={g} />;
  else if (v.stage === "talk") body = <Talk g={g} />;
  else if (v.stage === "nominate" || v.stage === "vote") body = <Ballot g={g} />;
  else if (v.stage === "verdict") body = <Verdict g={g} />;
  else body = <End g={g} />;

  return (
    <>
      <div className="top">
        <span className="pill">{label}</span>
        <span className="tools">
          {v.host && app && (
            <button
              className="link icon"
              aria-pressed={voice.on}
              aria-label={voice.on ? tt.voiceOn : tt.voiceOff}
              title={voice.on ? tt.voiceOn : tt.voiceOff}
              onClick={voice.toggle}
            >
              <Speaker on={voice.on} />
            </button>
          )}
          {/* Leaving takes this phone out of the game. The host leaving ends it for everyone, so it asks first. */}
          <button className="link" onClick={v.host ? () => setEnding(true) : onLeave}>
            {v.host ? t.endGame : t.leave}
          </button>
        </span>
      </div>
      {!room.connected && (
        <p className="banner" role="status">
          <Spinner />
          {trouble || t.reconnecting}
        </p>
      )}
      {ending && v.host && <ConfirmEnd t={t} onEnd={onLeave} onCancel={() => setEnding(false)} />}
      {/* A new key at each stage and turn: what was open or chosen on the last one starts afresh. */}
      <div key={v.id} className={g.screen && v.stage !== "lobby" ? "tv" : undefined}>
        {body}
      </div>
      {/* Outside the stage's own part, so that it stays open from one stage of the day to the next. */}
      {DAY.includes(v.stage) && v.cast && <DayRoles g={g} />}
    </>
  );
}

// ---- The stages

// Everyone enters a name; the host deals once at least 4 are in.
function Lobby({ g }: { g: G }) {
  const { t, tt, v } = g;
  const ready = v.players.filter((p) => p.online).length; // the players a deal would include
  return (
    <>
      {v.host && <Invite t={t} code={v.code} kind="wolves" />}
      {!g.mayor && <Naming g={g} />}
      {v.players.length > 0 && (
        <>
          <h3>
            {tt.players} · {v.players.length}
          </h3>
          <Roster g={g} players={v.players} />
        </>
      )}
      {v.waiting > 0 && <p className="small mute center">{tt.waitingNames(v.waiting)}</p>}
      {ready >= MIN_PLAYERS && <CastLine g={g} cast={castFor(v.settings, ready)} players={ready} />}
      <div className="stack">
        {v.host ? (
          <>
            <HostButton g={g} label={t.dealCards} disabled={ready < MIN_PLAYERS} />
            {ready < MIN_PLAYERS && <p className="small mute center">{tt.needFour}</p>}
          </>
        ) : (
          <WaitHost g={g} text={tt.waitDeal} />
        )}
      </div>
      <Watch g={g} />
    </>
  );
}

// Everyone looks at their card. The host starts the night when they're ready.
function Cards({ g }: { g: G }) {
  const { tt, v } = g;
  return (
    <>
      {g.mayor && <Say g={g} />}
      {g.player ? (
        <>
          <div className="dealt">
            <RoleCard g={g} />
          </div>
          <MyRole g={g} />
          <p className="center mute">{tt.lookAtCard}</p>
        </>
      ) : g.screen ? (
        <p className="call">{tt.say.cards}</p>
      ) : (
        !g.mayor && <Spectator g={g} />
      )}
      {v.cast && <CastLine g={g} cast={v.cast} />}
      <div className="stack">{v.host ? <HostButton g={g} label={tt.startNight} /> : <WaitHost g={g} />}</div>
      {g.mayor && (
        <>
          <h3>{tt.players}</h3>
          <Roster g={g} players={dealt(v)} roles />
        </>
      )}
    </>
  );
}

// The village sleeps. Whoever's turn it is chooses on their phone; everyone else sees the moon.
function Night({ g }: { g: G }) {
  const { v } = g;
  if (g.mayor) return <MayorNight g={g} />;
  const step = v.step;
  const myTurn = !!step && step !== "sleep" && !!g.me?.alive && TURN_ROLE[step] === v.role;
  if (myTurn && step === "witch" && v.witch && v.act) return <WitchTurn g={g} />;
  if (myTurn && v.act) return <NightAction g={g} />;
  if (myTurn && step === "traitor") return <TraitorLook g={g} />;
  return <Sleeping g={g} />;
}

function Sleeping({ g }: { g: G }) {
  const { tt, v } = g;
  const awake = tt.awake[v.step ?? "sleep"];
  return (
    <div className="sleep">
      <Moon className="moon" />
      {g.screen ? (
        <p className="call">{awake}</p>
      ) : (
        <>
          <p>{g.player && !g.me?.alive ? tt.youreOut : tt.sleeping}</p>
          <p className="small mute">{awake}</p>
        </>
      )}
    </div>
  );
}

// The wolves choose whom to kill, the seer whom to check, the doctor whom to protect.
function NightAction({ g }: { g: G }) {
  const { tt, v, room } = g;
  const act = v.act!;
  const [checking, setChecking] = useState<number | null>(null); // the seer's choice until confirmed: a check can't be taken back
  const picks = v.picks ?? []; // the wolves' choices so far
  const agreed = picks.length > 1 && picks[0].pick !== null && picks.every((x) => x.pick === picks[0].pick) ? picks[0].pick : null;
  const others = act.kind === "kill" ? mates(g) : [];
  // The doctor also sees last night's patient, who can't be protected two nights running.
  const rows = dealt(v).filter((p) => p.alive && (act.options.includes(p.seat) || (act.kind === "heal" && p.seat === v.healed)));
  const result = act.done ? v.checks?.at(-1) : undefined;
  return (
    <>
      <h2>{tt.awake[v.step ?? "sleep"]}</h2>
      <p className="mute">{tt.choose[act.kind]}</p>
      {others.length > 0 && (
        <p className="small">
          {tt.otherWolves} <b>{others.join(", ")}</b>
        </p>
      )}
      {picks.length > 1 && <p className="small">{agreed !== null ? tt.agreed(g.name(agreed)) : tt.agree}</p>}
      {result ? (
        <CheckLine g={g} check={result} />
      ) : (
        <div className="choices">
          {rows.map((p) => {
            const open = act.options.includes(p.seat);
            const wolves = picks.filter((x) => x.pick === p.seat && x.seat !== v.you).map((x) => g.name(x.seat));
            const on = act.kind === "check" ? checking === p.seat : act.pick === p.seat;
            return (
              <button
                key={p.seat}
                aria-pressed={on}
                disabled={!room.connected || !open}
                onClick={() => (act.kind === "check" ? setChecking(p.seat) : room.pick(v.id, p.seat))}
              >
                <span>
                  {p.name}
                  {p.seat === v.you && <span className="mute"> ({tt.you})</span>}
                </span>
                {!open && <small>{tt.healedLast}</small>}
                {wolves.length > 0 && <small>{wolves.join(", ")}</small>}
              </button>
            );
          })}
        </div>
      )}
      {act.kind === "check" && !act.done && checking !== null && (
        <button disabled={!room.connected} onClick={() => room.pick(v.id, checking)}>
          {tt.checkBtn(g.name(checking))}
        </button>
      )}
      <Checks g={g} before={v.day} />
      <Clock g={g} />
    </>
  );
}

// The witch learns whom the wolves chose. She can save them with one potion and poison someone with
// the other, and change her mind until she taps Done.
function WitchTurn({ g }: { g: G }) {
  const { tt, v, room } = g;
  const w = v.witch!;
  const act = v.act!;
  if (w.done)
    return (
      <>
        <h2>{tt.awake.witch}</h2>
        <p className="news">{tt.witchWait}</p>
      </>
    );
  const you = (seat: number) => (seat === v.you ? ` (${tt.you})` : "");
  return (
    <>
      <h2>{tt.awake.witch}</h2>
      <p className="news">{w.target === null ? tt.wolvesChoseNobody : tt.wolvesChose(g.name(w.target) + you(w.target))}</p>
      {w.target !== null && w.canSave && (
        <div className="choices">
          <button aria-pressed={w.save} disabled={!room.connected} onClick={() => room.pick(v.id, w.save ? null : w.target, "save")}>
            <span>{tt.saveBtn(g.name(w.target))}</span>
          </button>
        </div>
      )}
      {!w.canSave && <p className="small mute">{tt.saveUsed}</p>}
      {w.canPoison ? (
        <>
          <p className="mute">{tt.choose.poison}</p>
          <div className="choices">
            {act.options.map((seat) => (
              <button
                key={seat}
                aria-pressed={w.poison === seat}
                disabled={!room.connected}
                onClick={() => room.pick(v.id, w.poison === seat ? null : seat, "poison")}
              >
                <span>{g.name(seat)}</span>
              </button>
            ))}
          </div>
        </>
      ) : (
        <p className="small mute">{tt.poisonUsed}</p>
      )}
      <button disabled={!room.connected} onClick={() => room.pick(v.id, null, "done")}>
        {tt.witchDone}
      </button>
      <Clock g={g} />
    </>
  );
}

// The traitor wakes only to see who the wolves are.
function TraitorLook({ g }: { g: G }) {
  const { tt, v } = g;
  return (
    <>
      <h2>{tt.awake.traitor}</h2>
      <p>{tt.seeWolves}</p>
      <Roster g={g} players={dealt(v).filter((p) => p.role === "wolf")} />
      <Clock g={g} />
    </>
  );
}

// The mayor reads out each call, sees what the night's roles choose and moves on with Next.
function MayorNight({ g }: { g: G }) {
  const { tt, v } = g;
  const step = v.step ?? "sleep";
  const tonight = v.checks?.find((c) => c.day === v.day);
  const last = v.cast ? nightSteps(v.cast).at(-1) === step : false;
  const w = v.witch;
  return (
    <>
      <Say g={g} />
      {step === "wolves" && (
        <ul className="roster">
          {(v.picks ?? []).map((x) => (
            <li key={x.seat}>
              <span className="who">{g.name(x.seat)}</span>
              <span className="tag">{x.pick === null ? tt.noPick : `→ ${g.name(x.pick)}`}</span>
            </li>
          ))}
        </ul>
      )}
      {step === "seer" && tonight && <CheckLine g={g} check={tonight} />}
      {step === "doctor" && (
        <p className="center">
          {tt.heals} <b>{v.heal == null ? tt.noPick : g.name(v.heal)}</b>
        </p>
      )}
      {step === "witch" && w && (
        <>
          <p className="center">{w.target === null ? tt.wolvesChoseNobody : tt.wolvesChose(g.name(w.target))}</p>
          <p className="center">
            <b>
              {[w.save && w.target !== null && tt.witchSaves(g.name(w.target)), w.poison !== null && tt.witchPoisons(g.name(w.poison))]
                .filter(Boolean)
                .join(" · ") || tt.witchNothing}
            </b>
          </p>
        </>
      )}
      {step === "witch" && <Potions g={g} />}
      <div className="stack">
        <HostButton g={g} label={last ? tt.wakeCity : tt.next} />
      </div>
      <h3>{tt.players}</h3>
      <Roster g={g} players={dealt(v)} roles />
    </>
  );
}

// A hunter has died: by night (this is the morning) or by vote. He chooses on his phone whom to take
// with him, and everyone sees whom he shot.
function HunterShot({ g }: { g: G }) {
  const { tt, v, room } = g;
  const h = v.hunter!;
  const fromNight = (v.died ?? []).includes(h.seat);
  const aiming = h.shot === undefined;
  const act = v.act?.kind === "shoot" ? v.act : null;
  return (
    <>
      {g.mayor && <Say g={g} />}
      {fromNight && <p className="news">{tt.died(names(g, v.died))}</p>}
      <p className="center">
        <b>{tt.wasHunter(g.name(h.seat))}</b>
      </p>
      {aiming && act ? (
        <>
          <h2>{tt.choose.shoot}</h2>
          <div className="choices">
            {act.options.map((seat) => (
              <button key={seat} disabled={!room.connected} onClick={() => room.pick(v.id, seat)}>
                <span>{g.name(seat)}</span>
              </button>
            ))}
            <button className="pass" disabled={!room.connected} onClick={() => room.pick(v.id, null)}>
              <span>{tt.noOne}</span>
            </button>
          </div>
        </>
      ) : aiming ? (
        <p className="center mute">{tt.hunterAims}</p>
      ) : (
        <p className="news">{shotText(g)}</p>
      )}
      {!aiming && g.app && !fromNight && <p className="center mute small">{tt.nightIn}</p>}
      <Clock g={g} />
      {v.host && !aiming && (
        <div className="stack">
          <HostButton g={g} label={fromNight ? tt.next : tt.startNight} />
        </div>
      )}
      {!act && <You g={g} />}
      {g.mayor && (
        <>
          <h3>{tt.players}</h3>
          <Roster g={g} players={dealt(v)} roles />
        </>
      )}
    </>
  );
}

// Morning: who died, then time to talk. The vote starts when the time is up (the app) or when the
// host starts it.
function Talk({ g }: { g: G }) {
  const { tt, v } = g;
  return (
    <>
      {g.mayor && <Say g={g} />}
      <p className="news">{tt.died(names(g, v.died))}</p>
      {v.hunter && (
        <p className="center">
          {tt.wasHunter(g.name(v.hunter.seat))} {shotText(g)}
        </p>
      )}
      {(v.saved ?? []).length > 0 && <p className="small mute center">{tt.saved(names(g, v.saved))}</p>}
      <Clock g={g} big />
      <p className="center mute">{tt.talkTip}</p>
      {v.host && (
        <div className="stack">
          <HostButton g={g} label={tt.startVote} />
        </div>
      )}
      <You g={g} />
      <h3>{tt.players}</h3>
      <Roster g={g} players={dealt(v)} roles={g.mayor} />
      {v.cast && <CastLine g={g} cast={v.cast} />}
    </>
  );
}

// The nominations, then the vote on the nominees: 20 seconds each, or until everyone has chosen.
function Ballot({ g }: { g: G }) {
  const { tt, v } = g;
  const vote = v.stage === "vote";
  const tally = (vote ? v.votes : v.nominated) ?? [];
  const by = (seat: number | null) => tally.find((x) => x.seat === seat)?.by ?? [];
  const seats = vote ? (v.nominated ?? []).map((x) => x.seat) : dealt(v).filter((p) => p.alive).map((p) => p.seat);
  const you = (seat: number) => (seat === v.you ? ` (${tt.you})` : "");
  return (
    <>
      {g.mayor && <Say g={g} />}
      <h2>{tt.choose[vote ? "vote" : "nominate"]}</h2>
      {!vote && v.act && <p className="small mute">{tt.nominateTip}</p>}
      <Clock g={g} />
      <div className="choices">
        {seats.map((seat) => (
          <Choice key={seat} g={g} seat={seat} label={g.name(seat) + you(seat)} voters={by(seat)} />
        ))}
        {(v.act || by(null).length > 0) && <Choice g={g} seat={null} label={vote ? tt.noOne : tt.nobody} voters={by(null)} />}
      </div>
      {v.host && (
        <div className="stack">
          <HostButton g={g} ghost label={vote ? tt.endVote : tt.endNominations} />
        </div>
      )}
      <You g={g} />
    </>
  );
}

// The vote's result. Then night falls, or a hunter who was voted out shoots: by itself after a few
// seconds (the app), or when the host says so.
function Verdict({ g }: { g: G }) {
  const { tt, v } = g;
  const votes = v.votes ?? [];
  const hunter = v.hunter && v.hunter.shot === undefined ? v.hunter : null; // he shoots next
  return (
    <>
      {g.mayor && <Say g={g} />}
      <p className="news">{outcomeText(g)}</p>
      {hunter && (
        <p className="center">
          <b>{tt.wasHunter(g.name(hunter.seat))}</b> {tt.hunterNext}
        </p>
      )}
      {votes.length > 0 && (
        <div className="choices">
          {votes.map((x) => (
            <Choice key={x.seat ?? "none"} g={g} seat={x.seat} label={g.name(x.seat)} voters={x.by} />
          ))}
        </div>
      )}
      {g.app && (
        <>
          <p className="center mute small">{hunter ? tt.hunterIn : tt.nightIn}</p>
          <Clock g={g} />
        </>
      )}
      {v.host && (
        <div className="stack">
          <HostButton g={g} label={hunter ? tt.next : tt.startNight} />
        </div>
      )}
      <You g={g} />
    </>
  );
}

function End({ g }: { g: G }) {
  const { tt, v } = g;
  return (
    <>
      {g.mayor && <Say g={g} />}
      <h2 className="win">{winnerText(g)}</h2>
      {(v.died ?? []).length > 0 && <p className="center">{tt.died(names(g, v.died))}</p>}
      {v.out != null && <p className="center">{tt.isOut(g.name(v.out))}</p>}
      {v.hunter && <p className="center">{shotText(g)}</p>}
      <h3>{tt.whoWasWho}</h3>
      <Roster g={g} players={dealt(v)} roles />
      <div className="stack">{v.host ? <HostButton g={g} label={tt.newGame} /> : <WaitHost g={g} text={tt.waitNew} />}</div>
    </>
  );
}

// ---- Parts

// Below the day's stages: your role, for a look, or why you aren't playing.
function You({ g }: { g: G }) {
  if (g.player)
    return (
      <>
        {!g.me?.alive && <p className="note">{g.tt.youreOut}</p>}
        <RoleStrip g={g} />
      </>
    );
  return g.v.host ? null : <Spectator g={g} />;
}

// In the room but not in this game: joined after it started, or hasn't entered a name.
function Spectator({ g }: { g: G }) {
  return (
    <>
      <p className="note">{g.tt.spectator}</p>
      {g.v.you === null && <Naming g={g} />}
    </>
  );
}

// Each player enters a name before the game. When the app is the mayor, the host's device plays too,
// or stays a shared screen, such as a TV, that doesn't.
function Naming({ g }: { g: G }) {
  const { tt, v, room } = g;
  const [editing, setEditing] = useState(false);
  const [tv, setTv] = useState(() => v.host && session(SCREEN_KEY) === "1");
  const chooseTv = (on: boolean) => {
    setTv(on);
    session(SCREEN_KEY, on ? "1" : null);
    setEditing(false);
    if (on && g.me) void room.setName(null);
  };
  if (g.me && !editing) {
    return (
      <p className="center">
        <button className="link" onClick={() => setEditing(true)}>
          {tt.rename}
        </button>
      </p>
    );
  }
  if (v.host && tv && !g.me) {
    return (
      <div className="stack">
        <p className="center mute">{tt.shared}</p>
        <button className="ghost" onClick={() => chooseTv(false)}>
          {tt.playHere}
        </button>
      </div>
    );
  }
  return (
    <>
      {v.host && <p className="small mute center">{tt.nameHint}</p>}
      <NameForm g={g} initial={g.me?.name} onDone={() => setEditing(false)} onCancel={g.me ? () => setEditing(false) : undefined} />
      {v.host && (
        <p className="center">
          <button className="link" onClick={() => chooseTv(true)}>
            {tt.shared}
          </button>
        </p>
      )}
    </>
  );
}

function NameForm({ g, initial, onDone, onCancel }: { g: G; initial?: string; onDone: () => void; onCancel?: () => void }) {
  const { t, tt, room } = g;
  const [name, setName] = useState(() => initial ?? stored(NAME_KEY));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setError(tt.badName);
    setBusy(true);
    setError(null);
    const r = await room.setName(name);
    setBusy(false);
    if (!r.ok) return setError(t.tryAgain);
    try {
      localStorage.setItem(NAME_KEY, name.trim());
    } catch {}
    onDone();
  };
  return (
    <form className="stack" onSubmit={submit}>
      <input
        className="nameInput"
        value={name}
        onChange={(e) => setName(e.target.value)}
        maxLength={NAME_MAX}
        autoComplete="nickname"
        enterKeyHint="go"
        spellCheck={false}
        placeholder={tt.yourName}
        aria-label={tt.yourName}
      />
      {error && (
        <p className="err" role="alert">
          {error}
        </p>
      )}
      <button type="submit" disabled={busy || !room.connected} aria-busy={busy}>
        {busy && <Spinner />}
        {tt.joinGame}
      </button>
      {onCancel && (
        <button type="button" className="link" onClick={onCancel}>
          {tt.cancel}
        </button>
      )}
    </form>
  );
}

// Everyone in the game, by seat. Roles only where everyone may see them: the mayor's screen, and the
// end. A wolf's fellow wolves are behind a tap (RoleStrip), out of sight of the neighbours.
function Roster({ g, players, roles = false }: { g: G; players: Player[]; roles?: boolean }) {
  const { tt, v } = g;
  if (!players.length) return null;
  return (
    <ul className="roster">
      {players.map((p) => {
        const tags = [
          roles && p.role && tt.role[p.role][0],
          p.out && tt.outHow[p.out](p.outDay ?? 0),
          !p.online && p.out !== "left" && tt.offline,
        ].filter(Boolean);
        const className = [!p.alive && "out", !p.online && "off", p.seat === v.you && "me"].filter(Boolean).join(" ");
        return (
          <li key={p.seat} className={className || undefined}>
            <span className="who">
              {p.name}
              {p.seat === v.you && <span className="mute"> ({tt.you})</span>}
            </span>
            {tags.length > 0 && <span className="tag">{tags.join(" · ")}</span>}
          </li>
        );
      })}
    </ul>
  );
}

// The roles a game has, such as "Wolf · Seer · Witch · Villager ×3".
function CastLine({ g, cast, players }: { g: G; cast: Cast; players?: number }) {
  const parts = ROLES.filter((r) => cast[r] > 0).map((r) => (cast[r] > 1 ? `${g.tt.role[r][0]} ×${cast[r]}` : g.tt.role[r][0]));
  return (
    <p className="small mute center">
      {players !== undefined && `${g.tt.castWith(players)} `}
      {parts.join(" · ")}
    </p>
  );
}

// A name to choose in the nominations or the vote, and who has chosen it so far. Only a row to look
// at for those who aren't choosing.
function Choice({ g, seat, label, voters }: { g: G; seat: number | null; label: string; voters: number[] }) {
  const { v, room } = g;
  const act = v.act;
  const content = (
    <>
      <span>{label}</span>
      {voters.length > 0 && (
        <small>
          <b>{voters.length}</b> · {voters.map((s) => g.name(s)).join(", ")}
        </small>
      )}
    </>
  );
  const pass = seat === null ? "pass" : undefined;
  if (!act) return <div className={["row", pass].filter(Boolean).join(" ")}>{content}</div>;
  return (
    <button
      className={pass}
      aria-pressed={seat === null ? act.passed : act.pick === seat}
      disabled={!room.connected || (seat !== null && !act.options.includes(seat))}
      onClick={() => room.pick(v.id, seat)}
    >
      {content}
    </button>
  );
}

// The wolves this player knows: the other wolves for a wolf, all of them for the traitor.
const mates = (g: G) => dealt(g.v).filter((p) => p.role === "wolf" && p.seat !== g.v.you).map((p) => p.name);

// A role's name, hidden among letters of no meaning: as many as the longest name has, and a few more.
function RoleName({ g, role }: { g: G; role: Role }) {
  const { tt, v } = g;
  const length = Math.max(...ROLES.map((r) => [...tt.role[r][0]].length)) + 3;
  return <Disguise word={tt.role[role][0]} length={length} seed={`${v.code}:${v.you}:${role}`} lang={g.lang} />;
}

// Every card looks the same from a step away: the same colours, a name as long as any other and a
// faint drawing of the role. Its owner, close up, reads it easily.
function RoleCard({ g }: { g: G }) {
  const { tt, v } = g;
  const role = v.role!;
  return (
    <SecretCard backLabel={tt.tapToSee} impostor={false}>
      <RoleArt role={role} className="roleArt" />
      <small>{tt.youAre}</small>
      <RoleName g={g} role={role} />
      <span className="tip fine">{tt.role[role][1]}</span>
    </SecretCard>
  );
}

// Your role, for a look at any time by day: hidden until tapped, and again at each new stage.
function RoleStrip({ g }: { g: G }) {
  const { tt, v } = g;
  const [open, setOpen] = useState(false);
  const role = v.role;
  if (!role) return null;
  const known = role === "wolf" || role === "traitor" ? mates(g) : [];
  const strip = (
    <button className={"strip" + (open ? " on" : "")} aria-expanded={open} onClick={() => setOpen(!open)}>
      {open ? (
        <>
          <RoleArt role={role} className="roleArt" />
          <small>{tt.youAre}</small>
          <RoleName g={g} role={role} />
          {known.length > 0 && (
            <span>
              {role === "wolf" ? tt.otherWolves : tt.theWolves} {known.join(", ")}
            </span>
          )}
          {(v.checks ?? []).map((c) => (
            <span key={c.day}>
              {tt.night(c.day)}: {checkText(g, c)}
            </span>
          ))}
          {role === "witch" && <Potions g={g} />}
        </>
      ) : (
        tt.tapForRole
      )}
    </button>
  );
  return (
    <>
      {strip}
      {open && <MyRole g={g} />}
    </>
  );
}

// "What does my role do?": the rules of this player's role, and of who wins.
function MyRole({ g }: { g: G }) {
  const { v } = g;
  const [open, setOpen] = useState(false);
  if (!v.role) return null;
  return (
    <div className="center">
      <button className="link" onClick={() => setOpen(true)}>
        {rulesStrings(g.lang).myRole}
      </button>
      {open && (
        <RoleRules
          lang={g.lang}
          role={v.role}
          name={<RoleName g={g} role={v.role} />}
          mayor={v.settings.mayor}
          roles={gameRoles(v)}
          onClose={() => setOpen(false)}
        />
      )}
    </div>
  );
}

// By day: the roles this game has, how many of each, and what each does, to remind everyone.
function DayRoles({ g }: { g: G }) {
  return (
    <details className="dayRoles">
      <summary>{g.tt.dayRoles}</summary>
      <RoleList lang={g.lang} roles={gameRoles(g.v)} counts={g.v.cast ?? undefined} />
    </details>
  );
}

// "How to play": the rules as a short animated show, for the roles this game has, and as text. In the
// lobby, before the cards: its voice gives nothing away.
function Watch({ g }: { g: G }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="stack">
      <button
        className="ghost watch"
        onClick={() => {
          primeSpeech();
          setOpen(true);
        }}
      >
        {rulesStrings(g.lang).watch}
      </button>
      {open && <WolvesShow lang={g.lang} mayor={g.v.settings.mayor} roles={gameRoles(g.v)} onClose={() => setOpen(false)} />}
    </div>
  );
}

// The roles this game has: those dealt, or before the deal those the settings allow.
const gameRoles = (v: WolvesView): Role[] =>
  v.cast ? ROLES.filter((r) => v.cast![r] > 0) : ["wolf", ...SPECIALS.filter((r) => v.settings[r]), "villager"];

// The witch's potions still full, for the witch and the mayor.
function Potions({ g }: { g: G }) {
  const { tt, v } = g;
  if (!v.potions) return null;
  const left = (["save", "poison"] as const).filter((p) => v.potions![p]).map((p) => tt.potion[p]);
  return (
    <span className="small mute center potions">
      {tt.potionsLeft} {left.join(", ") || tt.noPotions}
    </span>
  );
}

function CheckLine({ g, check }: { g: G; check: Check }) {
  return <p className={"check" + (check.wolf ? " wolf" : "")}>{checkText(g, check)}</p>;
}

// The seer's earlier checks.
function Checks({ g, before }: { g: G; before: number }) {
  const list = (g.v.checks ?? []).filter((c) => c.day < before);
  if (!list.length) return null;
  return (
    <ul className="roster">
      {list.map((c) => (
        <li key={c.day}>
          <span className="who">{checkText(g, c)}</span>
          <span className="tag">{g.tt.night(c.day)}</span>
        </li>
      ))}
    </ul>
  );
}

// The script the mayor reads out (the app's voice says the same).
function Say({ g }: { g: G }) {
  return (
    <div className="say">
      <small>{g.tt.readAloud}</small>
      <p>{spoken(g)}</p>
    </div>
  );
}

// The host's buttons that move the game on. From the tap until the next stage arrives they show that
// they're working and can't be tapped again (the server ignores a tap meant for an earlier stage anyway).
function HostButton({ g, label, disabled = false, ghost = false }: { g: G; label: string; disabled?: boolean; ghost?: boolean }) {
  const { room, v } = g;
  const [tapped, setTapped] = useState<number | null>(null); // the stage on screen when tapped
  const busy = tapped === v.id;
  useEffect(() => {
    if (!busy) return;
    const timer = setTimeout(() => setTapped(null), 5000); // nothing came: let the host try again
    return () => clearTimeout(timer);
  }, [busy]);
  return (
    <button
      className={ghost ? "ghost" : undefined}
      disabled={!room.connected || disabled || busy}
      aria-busy={busy}
      onClick={() => {
        g.unlock();
        setTapped(v.id);
        room.next(v.id);
      }}
    >
      {busy && <Spinner />}
      {label}
    </button>
  );
}

function WaitHost({ g, text }: { g: G; text?: string }) {
  const line = g.v.hostOnline ? text : g.t.hostOffline;
  return line ? <p className="center mute">{line}</p> : null;
}

// The time left on this stage's clock, if this phone may see it.
function Clock({ g, big = false }: { g: G; big?: boolean }) {
  const seconds = useSeconds(g.v);
  if (seconds === null) return null;
  const text = seconds === 0 && g.v.stage === "talk" ? g.tt.timeUp : `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  return (
    <p className={"clock" + (big ? " big" : "")} role="timer">
      {text}
    </p>
  );
}

// Counts down from the time left that the view had when it arrived. Every view brings it afresh.
function useSeconds(v: WolvesView): number | null {
  const [clock, setClock] = useState(() => ({ v, end: endOf(v) }));
  const [, tick] = useState(0);
  if (clock.v !== v) setClock({ v, end: endOf(v) });
  const end = clock.v === v ? clock.end : endOf(v);
  useEffect(() => {
    if (end === null) return;
    const timer = setInterval(() => tick((n) => n + 1), 250);
    return () => clearInterval(timer);
  }, [end]);
  return end === null ? null : Math.max(0, Math.ceil((end - Date.now()) / 1000));
}

const endOf = (v: WolvesView) => (v.left === null ? null : Date.now() + v.left);

function Speaker({ on }: { on: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <path fill="currentColor" d="M3 9v6h4l5 4V5L7 9H3z" />
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        d={on ? "M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" : "M16 9.5l5 5M21 9.5l-5 5"}
      />
    </svg>
  );
}

// ---- Text

// What the mayor says at this point of the game: the app's voice, or the host reading it out.
function spoken(g: G): string {
  const { tt, v } = g;
  const steps = v.cast ? nightSteps(v.cast) : [];
  const sleep = (step: Step | undefined) => (step && step !== "sleep" ? tt.say.sleepTurn[step] : "");
  const line = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(" ");
  const morning = () => line(sleep(steps.at(-1)), tt.say.city, tt.died(names(g, v.died)));
  const h = v.hunter;
  switch (v.stage) {
    case "cards":
      return tt.say.cards;
    case "night": {
      const step = v.step ?? "sleep";
      if (step === "sleep") return tt.say.sleep;
      return line(sleep(steps[steps.indexOf(step) - 1]), tt.say.wake[step]);
    }
    case "hunter": {
      if (!h) return "";
      if (h.shot !== undefined) return shotText(g);
      // Died at night: this is the morning. Voted out: the verdict has already said who he was.
      return (v.died ?? []).includes(h.seat) ? line(morning(), tt.wasHunter(g.name(h.seat)), tt.say.hunter) : tt.say.hunter;
    }
    case "talk":
      return h ? tt.say.talk : morning(); // after a hunter's shot, the morning's news has been said
    case "nominate":
      return tt.say.nominate;
    case "vote":
      return tt.say.vote;
    case "verdict":
      return line(outcomeText(g), h && h.shot === undefined && `${tt.wasHunter(g.name(h.seat))} ${tt.hunterNext}`);
    case "end":
      // A hunter's last shot ended it: what came before has been said.
      if (h) return line(shotText(g), winnerText(g));
      return line((v.died ?? []).length > 0 && morning(), v.out != null && tt.isOut(g.name(v.out)), winnerText(g));
    default:
      return "";
  }
}

function outcomeText(g: G): string {
  const { tt, v } = g;
  if (v.outcome === "out") return tt.isOut(g.name(v.out));
  if (v.outcome === "tie") return tt.tie;
  if (v.outcome === "nobody") return tt.nobodyNominated;
  return tt.noneOut;
}

const winnerText = ({ tt, v }: G) => (v.winner === "wolves" ? tt.wolvesWin : v.winner === "village" ? tt.villageWins : tt.over);

const checkText = (g: G, c: Check) => (c.wolf ? g.tt.isWolf(g.name(c.seat)) : g.tt.notWolf(g.name(c.seat)));

// Whom a dead hunter shot, once he has.
function shotText(g: G): string {
  const shot = g.v.hunter?.shot;
  if (shot === undefined) return "";
  return shot === null ? g.tt.hunterMissed : g.tt.hunterShot(g.name(shot));
}

const names = (g: G, seats: number[] | undefined) => (seats ?? []).map((s) => g.name(s));

// This game's players (not those who joined after it started).
const dealt = (v: WolvesView) => v.players.filter((p) => p.playing);

function stored(key: string): string {
  try {
    return localStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}

function session(key: string, value?: string | null): string | null {
  try {
    if (value === undefined) return sessionStorage.getItem(key);
    if (value === null) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, value);
  } catch {}
  return null;
}
