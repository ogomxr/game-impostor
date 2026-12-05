"use client";

// A game's rules as a short animated show, over the whole screen (and in full screen where the
// browser allows it), laid out like a video: the chapter's title, the picture in the middle, its
// caption under it like a subtitle, then a dot for each chapter and the play buttons. Each beat
// changes the picture and its caption, and plays on by itself; the dots, back, next and the arrow
// keys jump around. A voice reads each caption aloud (speech.ts),
// and the beat waits for it. Each game gives its beats and draws its own picture: WolvesShow.tsx,
// ImpostorShow.tsx. Its Read tab has the same rules as text, for those who'd rather read them: the
// show pauses, and its voice stops, while it is open.

import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import type { Lang } from "@/lib/i18n";
import { rulesStrings } from "@/lib/i18n-rules";
import { primeSpeech, sayLines, voiceFor } from "./speech";

export type ShowBeat = {
  scene: string; // the beats of one scene share the progress bars
  chapter: string;
  caption: string;
  call?: { text: string; who: ReactNode } | null; // what the game's mayor says aloud, and who says it
};
export type ShowChapter = { id: string; label: string; key?: boolean }; // key: the most important one

type Props = {
  lang: Lang;
  chapters: readonly ShowChapter[];
  beats: readonly ShowBeat[];
  first?: number; // the beat it starts at
  until?: number | null; // the beat it stops after (a role's own scene); Next goes on with the rest
  stage: (at: number) => ReactNode; // the picture of a beat
  text?: ReactNode; // the rules as text, on the Read tab
  quiet?: boolean; // no voice: on a player's own phone in a game, a sound could tell the room a secret
  onClose: () => void;
};

const SOUND_KEY = "ominigames-rules-sound"; // localStorage: "off" when the viewer turned the voice off

// Without the voice: long enough to read the caption and the call, slowly.
const readMs = (text: string, call: string | null) => Math.min(12000, Math.max(3800, 1400 + text.length * 52 + (call?.length ?? 0) * 22));
// With it: about as long as the voice takes. The beat also waits for the voice to finish.
const voiceMs = (chars: number) => Math.max(2500, 600 + chars * 58);

export function RulesShow({ lang, chapters, beats, first = 0, until: stopAt = null, stage, text: page, quiet, onClose }: Props) {
  const rr = rulesStrings(lang);
  const [reading, setReading] = useState(false); // the Read tab is open
  const [at, setAt] = useState(first);
  const [playing, setPlaying] = useState(true);
  const [done, setDone] = useState(false); // stopped at the end, or after the beat it was to stop at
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
  const until = useRef(stopAt);
  const ref = useRef<HTMLDialogElement>(null);
  const playButton = useRef<HTMLButtonElement>(null);
  const entered = useRef(false); // this dialog put the page in full screen

  const last = beats.length - 1;
  const beat = beats[at];
  const text = beat.caption;
  const call = beat.call?.text ?? null;
  const callNew = !!call && beats[at - 1]?.call?.text !== call; // said aloud where it starts, not again
  const ms = talking ? voiceMs(text.length + (callNew ? call.length : 0)) : readMs(text, call);

  // The beat's clock: it keeps what is left of the beat while paused. The next beat comes when the
  // time is up and the voice has finished. Paused, the voice stops, and says the beat again on Play.
  const key = `${at}:${text}:${ms}`;
  const clock = useRef({ key: "", left: 0 });
  useEffect(() => {
    if (clock.current.key !== key) clock.current = { key, left: ms };
    if (!playing || reading) return;
    const mine = clock.current;
    const began = Date.now();
    let timeUp = false;
    let said = !talking;
    const next = () => {
      if (!timeUp || !said) return;
      if (at === until.current || at === last) {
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
  }, [key, playing, talking, reading]);

  const toggleSound = () => {
    const on = !sound;
    setSound(on);
    try {
      localStorage.setItem(SOUND_KEY, on ? "on" : "off");
    } catch {}
    if (on) primeSpeech();
  };

  const go = (i: number) => {
    setAt(Math.max(0, Math.min(last, i)));
    setDone(false);
    setPlaying(true);
  };
  const toggle = () => {
    if (done) go(at === last ? 0 : at + 1);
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

  const onKey = (e: KeyboardEvent) => {
    if (reading) return;
    if (e.key === "ArrowRight") go(at + 1);
    else if (e.key === "ArrowLeft") go(at - 1);
    else if (e.key === " " && !(e.target instanceof HTMLButtonElement)) toggle();
    else return;
    e.preventDefault();
  };

  const playLabel = done && at === last ? rr.again : playing ? rr.pause : rr.play;
  const chapter = chapters.find((c) => c.id === beat.chapter);
  // How far into its chapter the show is: the current dot fills up beat by beat.
  const inChapter = beats.flatMap((b, i) => (b.chapter === beat.chapter ? [i] : []));
  const pos = inChapter.indexOf(at);
  const from = `${(pos / inChapter.length) * 100}%`;
  const to = `${((pos + 1) / inChapter.length) * 100}%`;
  const tabs = ([false, true] as const).map((read) => (
    <button
      key={String(read)}
      role="tab"
      id={read ? "x-read" : "x-watch"}
      aria-selected={reading === read}
      aria-controls="x-panel"
      tabIndex={reading === read ? 0 : -1}
      onClick={() => setReading(read)}
      onKeyDown={(e) => {
        if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
        e.preventDefault();
        e.stopPropagation(); // not the show's own arrow keys
        setReading(!read);
        (e.currentTarget.parentElement?.querySelector(`#${read ? "x-watch" : "x-read"}`) as HTMLElement | null)?.focus();
      }}
    >
      <Icon name={read ? "text" : "play"} />
      {read ? rr.tabs.read : rr.tabs.watch}
    </button>
  ));
  return (
    <dialog
      ref={ref}
      className={"explainer" + (reading ? " reading" : "")}
      aria-label={rr.watch}
      onCancel={(e) => {
        e.preventDefault(); // Escape: closed by unmounting, so React and the dialog agree
        onClose();
      }}
      onKeyDown={onKey}
      onPointerUp={primeSpeech} // lets the voice speak on phones that need a tap first
    >
      <div className="xTop">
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
        </span>
        {page && (
          <div className="xTabs" role="tablist" aria-label={rr.watch}>
            {tabs}
          </div>
        )}
        <button className="xIcon xClose" aria-label={rr.close} title={rr.close} onClick={onClose}>
          <Icon name="close" />
        </button>
      </div>
      {reading ? (
        <div className="xRead" id="x-panel" role="tabpanel" aria-labelledby="x-read" tabIndex={0}>
          {page}
        </div>
      ) : (
        <>
          <p className={"xTitle" + (chapter?.key ? " key" : "")}>
            {chapter?.key && <Star />}
            {chapter?.label}
          </p>
          <div className="xStage" onClick={toggle} {...(page ? { id: "x-panel", role: "tabpanel", "aria-labelledby": "x-watch" } : {})}>
            {stage(at)}
          </div>
          <div className="xText">
            {beat.call && (
              <p className="xCall">
                <span className="xWho">{beat.call.who}</span>
                <q>{beat.call.text}</q>
              </p>
            )}
            <p className="xCaption" aria-live="polite">
              {text}
            </p>
          </div>
          <nav className="xDots" aria-label={rr.chapterNav}>
            {chapters.map((c) => {
              const here = c.id === beat.chapter;
              return (
                <button
                  key={c.id}
                  className={c.key ? "key" : undefined}
                  aria-label={c.label}
                  title={c.label}
                  aria-current={here ? "step" : undefined}
                  onClick={() => go(beats.findIndex((b) => b.chapter === c.id))}
                >
                  {here ? (
                    <span>
                      <i
                        key={key}
                        className={done ? undefined : "run"}
                        style={
                          {
                            "--from": from,
                            "--to": to,
                            animationDuration: `${ms}ms`,
                            animationPlayState: playing ? "running" : "paused",
                          } as CSSProperties
                        }
                      />
                    </span>
                  ) : c.key ? (
                    <Star />
                  ) : (
                    <span />
                  )}
                </button>
              );
            })}
          </nav>
          <div className="xPlay">
            <button className="xIcon" aria-label={rr.back} title={rr.back} disabled={at === 0} onClick={() => go(at - 1)}>
              <Icon name="back" />
            </button>
            <button ref={playButton} className="xIcon big" aria-label={playLabel} title={playLabel} onClick={toggle}>
              <Icon name={done && at === last ? "again" : playing ? "pause" : "play"} />
            </button>
            <button className="xIcon" aria-label={rr.next} title={rr.next} disabled={at === last} onClick={() => go(at + 1)}>
              <Icon name="next" />
            </button>
          </div>
        </>
      )}
    </dialog>
  );
}

// ---- Pieces both games' pictures use

// Who has won, across the picture: blue for the good side, red for the bad one.
export function Banner({ good, text, y }: { good: boolean; text: string; y: number }) {
  const w = Math.min(380, Math.max(180, [...text].length * 11 + 44));
  return (
    <g transform={`translate(200 ${y})`}>
      <g key={text} className={"pop banner " + (good ? "good" : "bad")}>
        <rect x={-w / 2} y="-22" width={w} height="44" rx="22" />
        <text y="7">{text}</text>
      </g>
    </g>
  );
}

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
  text: <path d="M5 6h14M5 10h14M5 14h14M5 18h9" />,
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

export function Icon({ name }: { name: keyof typeof ICONS }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      {ICONS[name]}
    </svg>
  );
}
