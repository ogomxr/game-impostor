"use client";

// Werewolf's rules as a short animated show (RulesShow.tsx plays it): a village of ten, three of them
// werewolves, gets its cards, goes through a night, sees who does what, has a day, then the two ways
// to win. The night's calls are said by the app or read out by a host: the viewer chooses which
// (`mayor`). What each beat shows is in lib/wolves-show.ts, the captions in lib/i18n-rules.ts. The
// Read tab has the rules as text: how a game goes, who does what, who wins.

import { useMemo, useState, type ReactNode } from "react";
import { CHAPTERS, playlist, roleAt, score, VILLAGE, type Beat, type Call, type Line, type Mark } from "@/lib/wolves-show";
import type { Lang } from "@/lib/i18n";
import { caption, rulesStrings, type RulesStrings } from "@/lib/i18n-rules";
import { wolvesStrings, type WolvesStrings } from "@/lib/i18n-wolves";
import { ROLES, type Mayor, type Role, type Turn } from "@/lib/wolves";
import { RoleArt, RoleGlyph } from "./RoleArt";
import { RoleList, WinLines } from "./RoleList";
import { Banner, Icon, RulesShow, type ShowBeat } from "./RulesShow";

type Props = {
  lang: Lang;
  mayor: Mayor; // the game's mayor, shown first
  roles?: readonly Role[]; // the game's roles: the scenes of the others are left out
  start?: Role | "win"; // a role's scene, which plays and stops, or the chapter on who wins
  quiet?: boolean; // no voice: on a player's own phone in a game, a sound would tell the room their role
  onClose: () => void;
};

export function WolvesShow({ lang, mayor: gameMayor, roles, start, quiet, onClose }: Props) {
  const rr = rulesStrings(lang);
  const tt = wolvesStrings(lang);
  const items = useMemo(() => playlist(roles), [roles]);
  const [mayor, setMayor] = useState(gameMayor);
  const first = Math.max(
    0,
    start === "win" ? items.findIndex((x) => x.scene.chapter === "win") : start ? items.findIndex((x) => x.scene.role === start) : 0,
  );
  // A role's own scene plays alone, then stops.
  const until = start && start !== "win" ? items.map((x) => x.scene).lastIndexOf(items[first].scene) : null;
  const shown = roles ?? ROLES; // on "Who does what"
  const beats = useMemo(
    () =>
      items.map(
        ({ scene, beat, index }): ShowBeat => ({
          scene: scene.id,
          chapter: scene.chapter,
          caption: caption(rr.scenes[scene.id][index], mayor),
          call: beat.call && {
            text: callText(tt, beat.call),
            who: (
              <>
                <Icon name={mayor === "app" ? "phone" : "host"} />
                {rr.says[mayor]}
              </>
            ),
          },
        }),
      ),
    [items, mayor, lang],
  );
  return (
    <RulesShow
      lang={lang}
      chapters={CHAPTERS.map((c) => ({ id: c, label: rr.chapters[c], key: c === "win" }))}
      beats={beats}
      first={first}
      until={until}
      stage={(i) => (
        <>
          <Stage beat={items[i].beat} mayor={mayor} rr={rr} tt={tt} />
          {items[i].beat.legend && <Legend roles={shown} rr={rr} tt={tt} />}
        </>
      )}
      footer={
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
      }
      text={<Read lang={lang} roles={shown} />}
      quiet={quiet}
      onClose={onClose}
    />
  );
}

// The Read tab: the steps of a game, then who does what, then who wins.
function Read({ lang, roles }: { lang: Lang; roles: readonly Role[] }) {
  const rr = rulesStrings(lang);
  const tt = wolvesStrings(lang);
  return (
    <>
      <h3>{rr.text.steps}</h3>
      <ol className="xSteps">
        {tt.how.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <h3>{rr.text.roles}</h3>
      <RoleList lang={lang} roles={roles} />
      <h3>{rr.text.win}</h3>
      <WinLines lang={lang} />
    </>
  );
}

// "Who does what": each of the game's roles and what it does, in a few words, over the picture.
function Legend({ roles, rr, tt }: { roles: readonly Role[]; rr: RulesStrings; tt: WolvesStrings }) {
  return (
    <ul className="xLegend">
      {roles.map((role) => (
        <li key={role} className={role === "wolf" || role === "traitor" ? "bad" : "good"}>
          <span className="art">
            <RoleArt role={role} bold />
          </span>
          <span>
            <b>{tt.role[role][0]}</b>
            <small>{rr.does[role]}</small>
          </span>
        </li>
      ))}
    </ul>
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

      {beat.call && <Caller mayor={mayor} />}
      {/* "Who does what" is over the sky alone: the people would show through it */}
      {!beat.legend &&
        SEATS.map((seat) => (
          <Person key={seat} seat={seat} beat={beat} />
        ))}
      {(beat.lines ?? []).map((line, i) => (
        <LineView key={line.join("-")} line={line} i={i} />
      ))}
      {SEATS.map((seat) => (
        <Marks key={seat} seat={seat} beat={beat} rr={rr} />
      ))}
      {beat.score && <Score beat={beat} rr={rr} />}
      {beat.won && <Banner good={beat.won === "village"} text={beat.won === "village" ? tt.villageWins : tt.wolvesWin} y={106} />}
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

// Who runs the night, speaking: the app, on the host's phone or a TV, or a host who reads the calls out.
function Caller({ mayor }: { mayor: Mayor }) {
  const waves = (x: number, y: number) => (
    <g className="waves" transform={`translate(${x} ${y})`}>
      <path d="M 0 -5 Q 5 0 0 5" />
      <path d="M 5 -9 Q 13 0 5 9" />
    </g>
  );
  return (
    <g className="caller">
      {mayor === "app" ? (
        <g transform="translate(28 46)">
          <g className="pop">
            <rect className="phone" x="-10" y="-19" width="20" height="36" rx="4" />
            <rect className="screen" x="-7" y="-14" width="14" height="24" rx="1.5" />
            <circle className="screen" cx="0" cy="13.5" r="1.4" />
          </g>
          {waves(14, -2)}
        </g>
      ) : (
        <g transform="translate(30 84)">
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
