"use client";

// Werewolf's rules as a short animated show, over the whole screen: a village of ten, three of them
// werewolves, goes through a night and a day, then the two ways to win. Each beat changes the picture
// and its caption, and plays on by itself; chapters, back and next jump around. A voice reads each
// caption aloud (speech.ts), and the beat waits for it. The night's calls are said by the app or read
// out by a host: the viewer chooses which (`mayor`). What each beat shows is in lib/explainer.ts, the
// captions in lib/i18n-rules.ts.

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { CHAPTERS, playlist, roleAt, score, VILLAGE, type Beat, type Call, type Line, type Mark } from "@/lib/explainer";
import type { Lang } from "@/lib/i18n";
import { caption, rulesStrings, type RulesStrings } from "@/lib/i18n-rules";
import { wolvesStrings, type WolvesStrings } from "@/lib/i18n-wolves";
import type { Mayor, Role, Turn } from "@/lib/wolves";
import { RoleGlyph } from "./RoleArt";
import { primeSpeech, sayLines, voiceFor } from "./speech";

type Props = {
  lang: Lang;
  mayor: Mayor; // the game's mayor, shown first
  roles?: readonly Role[]; // the game's roles: the scenes of the others are left out
  start?: Role | "win"; // a role's scene, which plays and stops, or the chapter on who wins
  quiet?: boolean; // no voice: on a player's own phone in a game, a sound would tell the room their role
  onClose: () => void;
};

const SOUND_KEY = "ominigames-rules-sound"; // localStorage: "off" when the viewer turned the voice off

// Without the voice: long enough to read the caption and the call, slowly.
const readMs = (text: string, call: string | null) => Math.min(12000, Math.max(3800, 1400 + text.length * 52 + (call?.length ?? 0) * 22));
// With it: about as long as the voice takes. The beat also waits for the voice to finish.
const voiceMs = (chars: number) => Math.max(2500, 600 + chars * 58);

export function Explainer({ lang, mayor: gameMayor, roles, start, quiet, onClose }: Props) {
  const rr = rulesStrings(lang);
  const tt = wolvesStrings(lang);
  const items = useMemo(() => playlist(roles), [roles]);
  const first = Math.max(
    0,
    start === "win" ? items.findIndex((x) => x.scene.chapter === "win") : start ? items.findIndex((x) => x.scene.role === start) : 0,
  );
  const [at, setAt] = useState(first);
  const [playing, setPlaying] = useState(true);
  const [done, setDone] = useState(false); // stopped at the end, or at the end of the role's scene
  const [mayor, setMayor] = useState(gameMayor);
  const [full, setFull] = useState(false);
  const canTalk = !quiet && voiceFor(lang) !== null;
  const [sound, setSound] = useState(() => {
    try {
      return localStorage.getItem(SOUND_KEY) !== "off";
    } catch {
      return true;
    }
  });
  const talking = canTalk && sound;
  // A role's own scene plays alone, then stops: Next goes on with the rest.
  const until = useRef(start && start !== "win" ? items.map((x) => x.scene).lastIndexOf(items[first].scene) : null);
  const ref = useRef<HTMLDialogElement>(null);
  const playButton = useRef<HTMLButtonElement>(null);
  const entered = useRef(false); // this dialog put the page in full screen

  const item = items[at];
  const beat = item.beat;
  const shown: Mayor = beat.mayor && beat.mayor !== "both" ? beat.mayor : mayor;
  const text = caption(rr.scenes[item.scene.id][item.index], shown);
  const call = beat.call ? callText(tt, beat.call) : null;
  const callNew = !!call && items[at - 1]?.beat.call !== beat.call; // said aloud where it starts, not again
  const ms = talking ? voiceMs(text.length + (callNew ? call.length : 0)) : readMs(text, call);

  // The beat's clock: it keeps what is left of the beat while paused. The next beat comes when the
  // time is up and the voice has finished. Paused, the voice stops, and says the beat again on Play.
  const key = `${at}:${shown}:${ms}`;
  const clock = useRef({ key: "", left: 0 });
  useEffect(() => {
    if (clock.current.key !== key) clock.current = { key, left: ms };
    if (!playing) return;
    const mine = clock.current;
    const began = Date.now();
    let timeUp = false;
    let said = !talking;
    const next = () => {
      if (!timeUp || !said) return;
      if (at === until.current || at === items.length - 1) {
        until.current = null;
        setPlaying(false);
        setDone(true);
      } else setAt(at + 1);
    };
    const timer = setTimeout(() => {
      mine.left = 0;
      timeUp = true;
      next();
    }, mine.left);
    const hush = talking
      ? sayLines(lang, callNew ? [{ text: call, pitch: 0.85 }, { text }] : [{ text }], () => {
          said = true;
          next();
        })
      : () => {};
    return () => {
      clearTimeout(timer);
      hush();
      mine.left = Math.max(0, mine.left - (Date.now() - began));
    };
  }, [key, playing, talking]);

  const toggleSound = () => {
    const on = !sound;
    setSound(on);
    try {
      localStorage.setItem(SOUND_KEY, on ? "on" : "off");
    } catch {}
    if (on) primeSpeech();
  };

  const go = (i: number) => {
    setAt(Math.max(0, Math.min(items.length - 1, i)));
    setDone(false);
    setPlaying(true);
  };
  const toggle = () => {
    if (done) go(at === items.length - 1 ? 0 : at + 1);
    else setPlaying(!playing);
  };

  // Open as a modal dialog, over everything, with the page behind it still.
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    playButton.current?.focus();
    const root = document.documentElement;
    const overflow = root.style.overflow;
    root.style.overflow = "hidden";
    const onFull = () => setFull(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFull);
    return () => {
      root.style.overflow = overflow;
      document.removeEventListener("fullscreenchange", onFull);
      if (entered.current && document.fullscreenElement) document.exitFullscreen().catch(() => {});
    };
  }, []);
  // The whole page goes full screen: the dialog covers it. Phones that can't (iPhone) show the
  // dialog over the whole window anyway.
  const canFull = typeof document !== "undefined" && document.fullscreenEnabled;
  const toggleFull = () => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else {
      entered.current = true;
      document.documentElement.requestFullscreen().catch(() => {});
    }
  };

  // The current chapter's chip stays in view, on a narrow screen too.
  const chapters = useRef<HTMLElement>(null);
  useEffect(() => {
    chapters.current?.querySelector("[aria-current]")?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
  }, [item.scene.chapter]);

  const onKey = (e: KeyboardEvent) => {
    if (e.key === "ArrowRight") go(at + 1);
    else if (e.key === "ArrowLeft") go(at - 1);
    else if (e.key === " " && !(e.target instanceof HTMLButtonElement)) toggle();
    else return;
    e.preventDefault();
  };

  const playLabel = done && at === items.length - 1 ? rr.again : playing ? rr.pause : rr.play;
  const sceneItems = items.filter((x) => x.scene === item.scene);
  const chapter = item.scene.chapter;
  const step = sceneItems.indexOf(item);
  return (
    <dialog
      ref={ref}
      className="explainer"
      aria-label={rr.watch}
      onCancel={(e) => {
        e.preventDefault(); // Escape: closed by unmounting, so React and the dialog agree
        onClose();
      }}
      onKeyDown={onKey}
      onPointerUp={primeSpeech} // lets the voice speak on phones that need a tap first
    >
      <div className="xTop">
        <nav ref={chapters} className="xChapters" aria-label={rr.watch}>
          {CHAPTERS.map((c) => (
            <button
              key={c}
              className={c === "win" ? "key" : undefined}
              aria-current={c === chapter ? "step" : undefined}
              onClick={() => go(items.findIndex((x) => x.scene.chapter === c))}
            >
              {c === "win" && <Star />}
              {rr.chapters[c]}
            </button>
          ))}
        </nav>
        <span className="xTools">
          {canTalk && (
            <button className="xIcon" aria-label={sound ? rr.soundOff : rr.soundOn} title={sound ? rr.soundOff : rr.soundOn} onClick={toggleSound}>
              <Icon name={sound ? "sound" : "muted"} />
            </button>
          )}
          {canFull && (
            <button className="xIcon" aria-label={full ? rr.exitFullScreen : rr.fullScreen} title={full ? rr.exitFullScreen : rr.fullScreen} onClick={toggleFull}>
              <Icon name={full ? "shrink" : "expand"} />
            </button>
          )}
          <button className="xIcon" aria-label={rr.close} title={rr.close} onClick={onClose}>
            <Icon name="close" />
          </button>
        </span>
      </div>
      <div className="xBars" aria-hidden="true">
        {sceneItems.map((x, i) => (
          <span key={i}>
            {(i < step || (i === step && done)) && <i />}
            {i === step && !done && <i key={key} className="run" style={{ animationDuration: `${ms}ms`, animationPlayState: playing ? "running" : "paused" }} />}
          </span>
        ))}
      </div>
      <div className="xStage" onClick={toggle}>
        <Stage beat={beat} mayor={shown} rr={rr} tt={tt} />
      </div>
      <div className="xText">
        {call && (
          <p className="xCall">
            <span className="xWho">
              <Icon name={shown === "app" ? "phone" : "host"} />
              {rr.says[shown]}
            </span>
            <q>{call}</q>
          </p>
        )}
        <p className="xCaption" aria-live="polite">
          {text}
        </p>
      </div>
      <div className="xControls">
        <div className="xMayor" role="group" aria-label={rr.mayor}>
          <small>{rr.mayor}</small>
          <span>
            {(["app", "host"] as const).map((m) => (
              <button key={m} aria-pressed={mayor === m} onClick={() => setMayor(m)}>
                {rr.mayors[m]}
              </button>
            ))}
          </span>
        </div>
        <div className="xPlay">
          <button className="xIcon" aria-label={rr.back} title={rr.back} disabled={at === 0} onClick={() => go(at - 1)}>
            <Icon name="back" />
          </button>
          <button
            ref={playButton}
            className="xIcon big"
            aria-label={playLabel}
            title={playLabel}
            onClick={toggle}
          >
            <Icon name={done && at === items.length - 1 ? "again" : playing ? "pause" : "play"} />
          </button>
          <button className="xIcon" aria-label={rr.next} title={rr.next} disabled={at === items.length - 1} onClick={() => go(at + 1)}>
            <Icon name="next" />
          </button>
        </div>
      </div>
    </dialog>
  );
}

// What the mayor says aloud: the same lines as in a game.
function callText(tt: WolvesStrings, call: Call): string {
  const [key, turn] = call.split(".") as [keyof WolvesStrings["say"], Turn | undefined];
  const line = tt.say[key];
  return typeof line === "string" ? line : line[turn!];
}

// ---- The picture: 400 × 250, ten people standing in a row, the sky above them.

const X = (seat: number) => 29 + seat * 38; // where each person stands
const FEET = 218;
const S = 1.32; // people are drawn at this size, about as wide as the room between them allows
const at = (seat: number) => `translate(${X(seat)} ${FEET}) scale(${S})`;
const SEATS = VILLAGE.map((_, seat) => seat);

function Stage({ beat, mayor, rr, tt }: { beat: Beat; mayor: Mayor; rr: RulesStrings; tt: WolvesStrings }) {
  const night = !!beat.night;
  return (
    <svg className={"stage" + (night ? " night" : "")} viewBox="0 0 400 250" aria-hidden="true">
      <defs>
        <linearGradient id="xp-day" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7cc6f2" />
          <stop offset="1" stopColor="#dff3ff" />
        </linearGradient>
        <linearGradient id="xp-night" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0b0d1d" />
          <stop offset="1" stopColor="#2a2f58" />
        </linearGradient>
        <linearGradient id="xp-beam" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff6c8" stopOpacity="0" />
          <stop offset="1" stopColor="#fff6c8" stopOpacity="0.55" />
        </linearGradient>
        <mask id="xp-moon">
          <rect x="330" y="10" width="60" height="60" fill="#fff" />
          <circle cx="371" cy="31" r="14" fill="#000" />
        </mask>
      </defs>
      <rect width="400" height="250" fill="url(#xp-day)" />
      <rect className="nightOnly" width="400" height="250" fill="url(#xp-night)" />
      <circle className="dayOnly sun" cx="364" cy="38" r="15" />
      <g className="nightOnly">
        <circle cx="362" cy="40" r="17" fill="#f4efcf" mask="url(#xp-moon)" />
        {[
          [40, 22],
          [120, 14],
          [178, 70],
          [250, 20],
          [300, 64],
          [96, 84],
          [330, 98],
        ].map(([x, y], i) => (
          <circle key={i} className="star" cx={x} cy={y} r={1.3} style={{ animationDelay: `${i * 0.37}s` }} />
        ))}
      </g>
      <path className="hill" d="M0 180 C 60 162 120 170 200 166 C 280 162 340 170 400 160 V 250 H 0 Z" />
      <path className="hill nightOnly dark" d="M0 180 C 60 162 120 170 200 166 C 280 162 340 170 400 160 V 250 H 0 Z" />

      {(beat.call || beat.mayor) && <Caller mayor={beat.mayor === "both" ? "both" : mayor} speaking={!!beat.call} />}
      {SEATS.map((seat) => (
        <Person key={seat} seat={seat} beat={beat} />
      ))}
      {(beat.lines ?? []).map((line, i) => (
        <LineView key={line.join("-")} line={line} i={i} />
      ))}
      {SEATS.map((seat) => (
        <Marks key={seat} seat={seat} beat={beat} rr={rr} />
      ))}
      {beat.score && <Score beat={beat} rr={rr} />}
      {beat.won && <Banner won={beat.won} text={beat.won === "village" ? tt.villageWins : tt.wolvesWin} />}
    </svg>
  );
}

function Person({ seat, beat }: { seat: number; beat: Beat }) {
  const role = roleAt(beat, seat);
  const dead = !!beat.dead?.includes(seat);
  const asleep = !!beat.night && !dead && !beat.awake?.includes(seat);
  const roles = beat.roles ?? "all";
  const wolf = role === "wolf" && roles === "all";
  const glow = !!beat.glow?.includes(seat);
  const cls = ["person", dead && "dead", asleep && "asleep", wolf && "wolf"].filter(Boolean).join(" ");
  return (
    <g transform={at(seat)}>
      <path className={"beam" + (glow ? " on" : "")} d="M -4 -180 L 4 -180 L 20 3 L -20 3 Z" />
      <g className={cls}>
        <ellipse className="shadow" cx="0" cy="1" rx="13" ry="3" />
        <path className="ears" d="M -9 -37 L -8 -49 L -2 -41 Z M 9 -37 L 8 -49 L 2 -41 Z" />
        <path className="body" d="M -13 0 C -13 -16 -9 -24 0 -24 C 9 -24 13 -16 13 0 Z" />
        <circle className="head" cy="-33" r="9.5" />
        <g className="eyes">
          <circle cx="-3.3" cy="-34" r="1.5" />
          <circle cx="3.3" cy="-34" r="1.5" />
        </g>
        <path className="shut" d="M -5.2 -34 Q -3.3 -32.3 -1.4 -34 M 1.4 -34 Q 3.3 -32.3 5.2 -34" />
        <path className="xeyes" d="M -5 -36 L -1.8 -32.6 M -1.8 -36 L -5 -32.6 M 1.8 -36 L 5 -32.6 M 5 -36 L 1.8 -32.6" />
        {asleep && (
          <text className="zz" x="8" y="-45">
            z
          </text>
        )}
        {roles !== "none" && (
          <g transform="translate(0 -60)">
            {/* a new key when the card turns over: it pops in again */}
            <g key={roles + role} className="pop" style={{ animationDelay: `${seat * 60}ms` }}>
              {roles === "cards" ? (
                <g className="card">
                  <rect x="-7.5" y="-10" width="15" height="20" rx="2.5" />
                  <text y="4.5">?</text>
                </g>
              ) : (
                <g className={"badge " + (role === "wolf" || role === "traitor" ? "bad" : "good")}>
                  <circle r="11" />
                  <RoleGlyph role={role} size={15} />
                </g>
              )}
            </g>
          </g>
        )}
      </g>
      <g className={"grave" + (dead ? " on" : "")}>
        <path d="M -9 1 V -13 A 9 9 0 0 1 9 -13 V 1 Z" />
        <path className="cross" d="M 0 -17 V -5 M -4 -12.5 H 4" />
      </g>
    </g>
  );
}

// The marks on one person, over the people and the lines.
function Marks({ seat, beat, rr }: { seat: number; beat: Beat; rr: RulesStrings }) {
  const marks = (beat.marks ?? []).filter(([s]) => s === seat).map(([, m]) => m);
  const votes = beat.votes?.[seat];
  if (!marks.length && votes === undefined) return null;
  return (
    <g transform={at(seat)}>
      {marks.map((m) => (
        <MarkView key={m} mark={m} seat={seat} rr={rr} />
      ))}
      {votes !== undefined && (
        <g transform="translate(0 -86)">
          <g key={votes} className="pop count">
            <circle r="9" />
            <text y="3.6">{votes}</text>
          </g>
        </g>
      )}
    </g>
  );
}

function MarkView({ mark, seat, rr }: { mark: Mark; seat: number; rr: RulesStrings }) {
  if (mark === "kill")
    return (
      <g className="kill">
        {["M -10 -24 L 1 -5", "M -4 -27 L 7 -8", "M 2 -28 L 12 -11"].map((d, i) => (
          <path key={d} className="draw" pathLength={1} d={d} style={{ animationDelay: `${i * 120}ms` }} />
        ))}
      </g>
    );
  if (mark === "wolf" || mark === "ok") {
    // a label above the badge, kept inside the picture
    const text = rr.tag[mark];
    const w = [...text].length * 5.4 + 14;
    const left = Math.min(Math.max(-w / 2, (3 - X(seat)) / S), (397 - X(seat)) / S - w);
    return (
      <g transform="translate(0 -83)">
        <g className={"pop tag " + mark}>
          <rect x={left} y="-8" width={w} height="16" rx="8" />
          <text x={left + w / 2} y="3.6">
            {text}
          </text>
        </g>
      </g>
    );
  }
  const shapes: Record<Exclude<Mark, "kill" | "wolf" | "ok">, ReactNode> = {
    shield: <path className="shield" d="M 0 -54 L 18 -47 L 18 -23 C 18 -9 9 0 0 5 C -9 0 -18 -9 -18 -23 L -18 -47 Z" />,
    save: <path className="heart" d="M 0 -5 C -10 -11 -10 -20 -5 -20 C -2.4 -20 0 -18 0 -15.5 C 0 -18 2.4 -20 5 -20 C 10 -20 10 -11 0 -5 Z" />,
    poison: <path className="drop" d="M 0 -25 C 4.5 -19 6.5 -15.5 6.5 -12 A 6.5 6.5 0 0 1 -6.5 -12 C -6.5 -15.5 -4.5 -19 0 -25 Z" />,
    talk: (
      <g className="talk" transform="translate(8 -42)">
        <path d="M 2 1 L 0 6 L 6 1 Z" />
        <rect x="0" y="-9" width="15" height="11" rx="5" />
        <circle cx="4" cy="-3.5" r="1.1" />
        <circle cx="7.5" cy="-3.5" r="1.1" />
        <circle cx="11" cy="-3.5" r="1.1" />
      </g>
    ),
    nominated: <ellipse className="ring" cx="0" cy="1" rx="18" ry="5" />,
  };
  return <g className="pop">{shapes[mark]}</g>;
}

// From one person's head to another's, over the heads.
function LineView({ line: [a, b, kind], i }: { line: Line; i: number }) {
  const x1 = X(a);
  const x2 = X(b);
  const y = FEET - 44 * S;
  const lift = 18 + Math.abs(x1 - x2) * 0.22;
  const delay = { animationDelay: `${i * 90}ms` };
  return (
    <g className={"line " + kind}>
      <path className="draw" pathLength={1} d={`M ${x1} ${y} Q ${(x1 + x2) / 2} ${y - lift} ${x2} ${y}`} style={delay} />
      <circle className="pop end" cx={x2} cy={y} r={kind === "shot" ? 5 : 2.6} style={{ animationDelay: `${i * 90 + 600}ms` }} />
    </g>
  );
}

// Who runs the night: the app, on the host's phone or a TV, or a host who reads the calls out.
function Caller({ mayor, speaking }: { mayor: Mayor | "both"; speaking: boolean }) {
  const waves = (x: number, y: number) =>
    speaking && (
      <g className="waves" transform={`translate(${x} ${y})`}>
        <path d="M 0 -5 Q 5 0 0 5" />
        <path d="M 5 -9 Q 13 0 5 9" />
      </g>
    );
  return (
    <g className="caller">
      {mayor !== "host" && (
        <g transform={`translate(${mayor === "both" ? 24 : 28} 46)`}>
          <g className="pop">
            <rect className="phone" x="-10" y="-19" width="20" height="36" rx="4" />
            <rect className="screen" x="-7" y="-14" width="14" height="24" rx="1.5" />
            <circle className="screen" cx="0" cy="13.5" r="1.4" />
          </g>
          {waves(14, -2)}
        </g>
      )}
      {mayor !== "app" && (
        <g transform={`translate(${mayor === "both" ? 66 : 30} 84)`}>
          <g className="pop person host">
            <path className="body" d="M -13 0 C -13 -16 -9 -24 0 -24 C 9 -24 13 -16 13 0 Z" />
            <path className="sash" d="M -9 -19 L 8 -3" />
            <circle className="head" cy="-33" r="9.5" />
            <g className="eyes">
              <circle cx="-3.3" cy="-34" r="1.5" />
              <circle cx="3.3" cy="-34" r="1.5" />
            </g>
            <path className="crown" d="M -8 -41 L -8 -49 L -4 -45 L 0 -51 L 4 -45 L 8 -49 L 8 -41 Z" />
          </g>
          {waves(13, -33)}
        </g>
      )}
    </g>
  );
}

// The count that decides who wins: the werewolves alive against everyone else alive.
function Score({ beat, rr }: { beat: Beat; rr: RulesStrings }) {
  const { wolves, others } = score(beat);
  const sign = wolves < others ? "<" : wolves === others ? "=" : ">";
  return (
    <g transform="translate(200 32)" className="score">
      <rect className="box" x="-96" y="-22" width="192" height="44" rx="22" />
      <g className="bad">
        <RoleGlyph role="wolf" x={-70} y={0} size={24} />
      </g>
      <text key={`w${wolves}`} className="n pop" x="-36" y="9">
        {wolves}
      </text>
      <text key={sign} className={"sign pop" + (wolves >= others ? " bad" : "")} x="0" y="8">
        {sign}
      </text>
      <text key={`o${others}`} className="n pop" x="36" y="9">
        {others}
      </text>
      <g className="good">
        <RoleGlyph role="villager" x={70} y={0} size={24} />
      </g>
      <text className="label" x="-52" y="35">
        {rr.score.wolves}
      </text>
      <text className="label" x="52" y="35">
        {rr.score.others}
      </text>
    </g>
  );
}

function Banner({ won, text }: { won: "village" | "wolves"; text: string }) {
  const w = Math.min(380, Math.max(180, [...text].length * 11 + 44));
  return (
    <g transform="translate(200 106)">
      <g key={won} className={"pop banner " + won}>
        <rect x={-w / 2} y="-22" width={w} height="44" rx="22" />
        <text y="7">{text}</text>
      </g>
    </g>
  );
}

// ---- Icons

function Star() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="xStar">
      <path fill="currentColor" d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6-4.9-4.6 6.6-.8z" />
    </svg>
  );
}

const ICONS = {
  play: <path fill="currentColor" stroke="none" d="M8 5.5v13l11-6.5z" />,
  pause: <path d="M9 6v12M15 6v12" />,
  again: <path d="M5 12a7 7 0 1 0 2.1-5M5 4v4h4" />,
  back: <path d="M15 5l-7 7 7 7" />,
  next: <path d="M9 5l7 7-7 7" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  expand: <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />,
  shrink: <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" />,
  sound: <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM16 9a4.2 4.2 0 0 1 0 6M18.8 6.3a8 8 0 0 1 0 11.4" />,
  muted: <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM16.5 9.5l5 5M21.5 9.5l-5 5" />,
  phone: (
    <>
      <rect x="7" y="3" width="10" height="18" rx="2" />
      <path d="M11 18h2" />
    </>
  ),
  host: (
    <>
      <circle cx="12" cy="9" r="3.5" />
      <path d="M5 21c0-4 3-7 7-7s7 3 7 7M8.5 4.5L9 2l3 1.5L15 2l.5 2.5" />
    </>
  ),
};

function Icon({ name }: { name: keyof typeof ICONS }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      {ICONS[name]}
    </svg>
  );
}
