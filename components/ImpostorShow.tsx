"use client";

// Impostor's rules as a short animated show (RulesShow.tsx plays it): six friends in a room, one of
// them the impostor, play a round, then the ways to win and the modes. What each beat shows is in
// lib/impostor-show.ts, the captions and words in lib/i18n-rules.ts. The Read tab has the steps of a
// game as text.

import { useMemo } from "react";
import { IMPOSTOR, IMPOSTOR_CHAPTERS, impostorPlaylist, PLAYERS, type ImpostorBeat } from "@/lib/impostor-show";
import { strings, type Lang } from "@/lib/i18n";
import { rulesStrings, type RulesStrings } from "@/lib/i18n-rules";
import { Banner, RulesShow, type ShowBeat } from "./RulesShow";

type Props = { lang: Lang; onClose: () => void };

export function ImpostorShow({ lang, onClose }: Props) {
  const rr = rulesStrings(lang);
  const items = useMemo(() => impostorPlaylist(), []);
  const beats = useMemo(
    () => items.map(({ scene, index }): ShowBeat => ({ scene: scene.id, chapter: scene.chapter, caption: rr.impostor.scenes[scene.id][index] })),
    [items, rr],
  );
  return (
    <RulesShow
      lang={lang}
      chapters={IMPOSTOR_CHAPTERS.map((c) => ({ id: c, label: rr.impostor.chapters[c], key: c === "win" }))}
      beats={beats}
      stage={(i) => <Stage beat={items[i].beat} before={items[i - 1]?.beat} rr={rr} />}
      text={
        <>
          <h3>{rr.text.steps}</h3>
          <ol className="xSteps">
            {strings(lang).how.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </>
      }
      onClose={onClose}
    />
  );
}

// ---- The picture: 400 × 250, six friends standing in a room, their cards over their heads.

const X = (seat: number) => 45 + seat * 62; // where each person stands
const FEET = 222;
const S = 1.45; // people are drawn at this size
const at = (seat: number) => `translate(${X(seat)} ${FEET}) scale(${S})`;
const SEATS = Array.from({ length: PLAYERS }, (_, seat) => seat);
const SHIRTS = ["#8ab8ff", "#ffd23f", "#7fd6a4", "#ff9fb2", "#c39bff", "#ffb870"];
const CARD_Y = -62; // over the head
const OVER_Y = -86; // over the card: what they say, or their votes

type Words = RulesStrings["impostor"];

function Stage({ beat, before, rr }: { beat: ImpostorBeat; before?: ImpostorBeat; rr: RulesStrings }) {
  const w = rr.impostor;
  const impostors = beat.impostors ?? [IMPOSTOR];
  const votes = beat.votes ?? beat.tally ?? [];
  const counts = SEATS.map((seat) => votes.filter(([, to]) => to === seat).length);
  // What was said before this beat is already there; the new words pop in one after another.
  const fresh = (beat.said ?? []).filter(([seat]) => !before?.said?.some(([s]) => s === seat));
  return (
    <svg className="stage room" viewBox="0 0 400 250" aria-hidden="true">
      <defs>
        <linearGradient id="xi-wall" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fdf0da" />
          <stop offset="1" stopColor="#f3d6ac" />
        </linearGradient>
        <linearGradient id="xi-beam" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffc400" stopOpacity="0" />
          <stop offset="1" stopColor="#ffc400" stopOpacity="0.5" />
        </linearGradient>
      </defs>
      <rect width="400" height="250" fill="url(#xi-wall)" />
      <g className="window">
        <rect x="22" y="22" width="74" height="62" rx="3" />
        <path d="M 59 22 V 84 M 22 53 H 96" />
      </g>
      <g className="frame">
        <rect x="178" y="24" width="44" height="32" rx="2" />
        <path d="M 184 51 L 196 37 L 204 45 L 210 39 L 216 51 Z" />
      </g>
      <g className="lamp">
        <path className="cord" d="M 352 0 V 20" />
        <path d="M 340 34 L 344 20 H 360 L 364 34 Z" />
      </g>
      <rect className="floor" x="0" y="190" width="400" height="60" />
      <path className="skirting" d="M 0 190 H 400" />

      {SEATS.map((seat) => (
        <Person key={seat} seat={seat} beat={beat} impostor={!beat.secret && impostors.includes(seat)} />
      ))}
      {(beat.votes ?? []).map((vote, i) => (
        <VoteLine key={vote.join("-")} vote={vote} i={i} />
      ))}
      {SEATS.map((seat) => (
        <g key={seat} transform={at(seat)}>
          <CardView seat={seat} beat={beat} impostor={impostors.includes(seat)} w={w} />
          {beat.said
            ?.filter(([s]) => s === seat)
            .map(([, clue]) => (
              <Bubble key={clue} text={w.clues[clue]} delay={Math.max(0, fresh.findIndex(([s]) => s === seat)) * 420} />
            ))}
          {beat.guess && beat.caught === seat && <Guess text={beat.guess.word === "word" ? w.word : w.alt} right={beat.guess.right} />}
          {counts[seat] > 0 && !beat.guess && (
            <g transform={`translate(0 ${OVER_Y})`}>
              <g key={counts[seat]} className="pop count">
                <circle r="9" />
                <text y="3.6">{counts[seat]}</text>
              </g>
            </g>
          )}
        </g>
      ))}
      {beat.won && <Banner good={beat.won === "players"} text={w.wins[beat.won]} y={40} />}
    </svg>
  );
}

function Person({ seat, beat, impostor }: { seat: number; beat: ImpostorBeat; impostor: boolean }) {
  const glow = !!beat.glow?.includes(seat);
  return (
    <g transform={at(seat)}>
      <path className={"beam" + (glow ? " on" : "")} d="M -4 -180 L 4 -180 L 20 3 L -20 3 Z" />
      <g className="person">
        <ellipse className="shadow" cx="0" cy="1" rx="13" ry="3" />
        <path className="body" style={{ fill: SHIRTS[seat] }} d="M -13 0 C -13 -16 -9 -24 0 -24 C 9 -24 13 -16 13 0 Z" />
        <circle className="head" cy="-33" r="9.5" />
        <g className="eyes">
          <circle cx="-3.3" cy="-34" r="1.5" />
          <circle cx="3.3" cy="-34" r="1.5" />
        </g>
        {/* the impostor's mask: the viewer knows, the others don't */}
        <g className={"facemask" + (impostor ? " on" : "")}>
          <path
            transform="translate(-8.5 -38.6) scale(0.17)"
            fillRule="evenodd"
            d="M6 22C6 10 26 6 50 15C74 6 94 10 94 22C94 42 76 52 62 43C56 39 44 39 38 43C24 52 6 42 6 22ZM22 26C22 33 34 35 40 28C38 22 26 19 22 26ZM78 26C78 33 66 35 60 28C62 22 74 19 78 26Z"
          />
        </g>
        {beat.caught === seat && <ellipse className="pop ring" cx="0" cy="1" rx="18" ry="5" />}
      </g>
    </g>
  );
}

// A card over someone's head: face down, the word, or the impostor's mask.
function CardView({ seat, beat, impostor, w }: { seat: number; beat: ImpostorBeat; impostor: boolean; w: Words }) {
  const shown = !!beat.shown?.includes(seat);
  const cards = shown ? "up" : (beat.cards ?? "down");
  if (cards === "none") return null;
  const face = cards === "down" ? "down" : impostor ? (beat.undercover ? "alt" : "impostor") : "word";
  return (
    <g transform={`translate(0 ${CARD_Y})`}>
      {/* a new key when the card turns over: it pops in again */}
      <g key={face} className={"pop xcard " + face} style={{ animationDelay: `${shown ? 0 : seat * 70}ms` }}>
        <rect x="-19" y="-11" width="38" height="22" rx="3.5" />
        {face === "down" && <text y="4">?</text>}
        {(face === "word" || face === "alt") && <text y="3">{face === "word" ? w.word : w.alt}</text>}
        {face === "impostor" && (
          <path
            transform="translate(-11 -6.6) scale(0.22)"
            fillRule="evenodd"
            d="M6 22C6 10 26 6 50 15C74 6 94 10 94 22C94 42 76 52 62 43C56 39 44 39 38 43C24 52 6 42 6 22ZM22 26C22 33 34 35 40 28C38 22 26 19 22 26ZM78 26C78 33 66 35 60 28C62 22 74 19 78 26Z"
          />
        )}
      </g>
    </g>
  );
}

// A word said aloud, in a speech bubble over the card: a pill, its tail toward the speaker.
const halfWidth = (text: string) => [...text].length * 2.35 + 6;
const speech = (h: number) => `M ${7.5 - h} -7.5 H ${h - 7.5} A 7.5 7.5 0 0 1 ${h - 7.5} 7.5 H 4 L 0 12 L -4 7.5 H ${7.5 - h} A 7.5 7.5 0 0 1 ${7.5 - h} -7.5 Z`;

function Bubble({ text, delay }: { text: string; delay: number }) {
  return (
    <g transform={`translate(0 ${OVER_Y})`}>
      <g className="pop bubble" style={{ animationDelay: `${delay}ms` }}>
        <path d={speech(halfWidth(text))} />
        <text y="2.9">{text}</text>
      </g>
    </g>
  );
}

// The caught impostor's one guess at the word, and whether it's right.
function Guess({ text, right }: { text: string; right: boolean }) {
  const label = text + (right ? "!" : "?");
  const h = halfWidth(label);
  return (
    <g transform={`translate(0 ${OVER_Y})`}>
      <g key={label} className="pop bubble">
        <path d={speech(h)} />
        <text y="2.9">{label}</text>
      </g>
      <g transform={`translate(${h + 2} -8)`}>
        <g key={label} className={"pop verdict " + (right ? "right" : "wrong")} style={{ animationDelay: "700ms" }}>
          <circle r="6.5" />
          <path d={right ? "M -3 0.2 L -0.9 2.4 L 3.1 -2.2" : "M -2.4 -2.4 L 2.4 2.4 M 2.4 -2.4 L -2.4 2.4"} />
        </g>
      </g>
    </g>
  );
}

// From the voter's head to the one they vote for, over the heads.
function VoteLine({ vote: [a, b], i }: { vote: [number, number]; i: number }) {
  const x1 = X(a);
  const x2 = X(b);
  const y = FEET - 44 * S;
  const lift = 18 + Math.abs(x1 - x2) * 0.22;
  return (
    <g className="line vote">
      <path className="draw" pathLength={1} d={`M ${x1} ${y} Q ${(x1 + x2) / 2} ${y - lift} ${x2} ${y}`} style={{ animationDelay: `${i * 140}ms` }} />
      <circle className="pop end" cx={x2} cy={y} r={2.6} style={{ animationDelay: `${i * 140 + 600}ms` }} />
    </g>
  );
}
