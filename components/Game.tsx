"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { CATEGORIES, type Word } from "@/lib/words";
import { CATEGORY_COUNT, MODES } from "@/lib/engine";
import { CODE_LENGTH, normalizeCode, parseSettings, type RoomError, type RoomSettings } from "@/lib/protocol";
import { LANGS, categoryName, strings, wordText, type Lang } from "@/lib/i18n";
import { RoomScreen } from "./RoomScreen";
import { Mask } from "./SecretCard";
import { useRoom, wakeServer } from "./useRoom";
import { useWakeLock } from "./useWakeLock";

type Screen = "home" | "setup" | "join" | "room";
type Saved = { lang?: string; setup?: Partial<RoomSettings> };
type ErrorKey = "badCode" | "noGame" | "roomFull" | "tryAgain" | "gameEnded" | "hostEnded";

const STORAGE_KEY = "impostor-v3";
const DEFAULT_SETUP: RoomSettings = { impostors: 1, category: 0, mode: 0 };
const SAMPLE: Word = ["Pizza", "Пицца"];
const ERROR_KEY: Record<RoomError, ErrorKey> = { not_found: "noGame", full: "roomFull", busy: "tryAgain", bad_request: "tryAgain" };

export default function Game() {
  const room = useRoom();
  const [restored, setRestored] = useState(false);
  const [lang, setLang] = useState<Lang>("en");
  const [screen, setScreen] = useState<Screen>("home");
  const [setup, setSetup] = useState<RoomSettings>(DEFAULT_SETUP);
  const [joinInput, setJoinInput] = useState("");
  const [error, setError] = useState<ErrorKey | null>(null);

  useWakeLock(screen === "room");

  // Restore settings and the current game, and pick up a ?join=CODE link from a QR scan.
  useEffect(() => {
    wakeServer();
    let saved: Saved = {};
    try {
      const raw: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
      if (raw && typeof raw === "object") saved = raw;
    } catch {}
    const l = saved.lang;
    setLang(l === "en" || l === "mn" ? l : navigator.language?.toLowerCase().startsWith("mn") ? "mn" : "en");
    // Saved by an older version, or edited: anything that isn't valid falls back to the defaults.
    setSetup(parseSettings({ ...DEFAULT_SETUP, ...saved.setup }) ?? DEFAULT_SETUP);
    const params = new URLSearchParams(window.location.search);
    const joinCode = normalizeCode(params.get("join") ?? "");
    if (params.has("join")) window.history.replaceState(null, "", window.location.pathname);
    if (joinCode.length === CODE_LENGTH) {
      room.join(joinCode);
      setScreen("room");
    } else if (room.resume()) setScreen("room");
    setRestored(true);
  }, []); // runs once; room's actions never change

  useEffect(() => {
    if (!restored) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ lang, setup }));
    } catch {}
  }, [restored, lang, setup]);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  // The server couldn't create or find the game.
  useEffect(() => {
    const f = room.failure;
    if (!f) return;
    if (f.during === "play" || (f.during === "rejoin" && f.error === "not_found")) {
      // The game this phone was in is gone (the host ended it, or the server restarted): back to the start.
      setError(f.during === "play" ? "hostEnded" : "gameEnded");
      setScreen("home");
    } else {
      setError(ERROR_KEY[f.error]);
      setScreen(f.during === "create" ? "setup" : "join");
    }
  }, [room.failure]);

  if (!restored) return null;

  const t = strings(lang);
  const catName = (i: number) => categoryName(i, lang, CATEGORIES);

  const go = (s: Screen) => {
    setScreen(s);
    setError(null);
    window.scrollTo(0, 0);
  };
  const submitJoin = (e: FormEvent) => {
    e.preventDefault();
    const code = normalizeCode(joinInput);
    if (code.length !== CODE_LENGTH) return setError("badCode");
    room.join(code);
    go("room");
  };
  const updateSetup = (patch: Partial<RoomSettings>) => setSetup((s) => ({ ...s, ...patch }));

  const back = (
    <div className="top">
      <button className="link back" onClick={() => go("home")}>
        ← {t.back}
      </button>
    </div>
  );
  const errorLine = error && (
    <p className="err" role="alert">
      {t[error]}
    </p>
  );

  let body: ReactNode;

  if (screen === "room") {
    body = (
      <RoomScreen
        t={t}
        lang={lang}
        room={room}
        onLeave={() => {
          room.leave();
          go("home");
        }}
      />
    );
  } else if (screen === "setup") {
    body = (
      <>
        {back}
        <h2>{t.newGame}</h2>
        <span className="h">{t.impostors}</span>
        <div className="chips">
          {[1, 2, 3].map((n) => (
            <button key={n} aria-pressed={setup.impostors === n} onClick={() => updateSetup({ impostors: n })}>
              {n}
            </button>
          ))}
        </div>
        {setup.impostors > 1 && <p className="small mute">{t.impostorsCap}</p>}
        <span className="h">{t.words}</span>
        <div className="chips">
          {Array.from({ length: CATEGORY_COUNT }, (_, i) => (
            <button key={i} aria-pressed={setup.category === i} onClick={() => updateSetup({ category: i })}>
              {catName(i)}
            </button>
          ))}
        </div>
        <span className="h">{t.mode}</span>
        <div className="chips">
          {MODES.map((mode) => (
            <button key={mode} aria-pressed={setup.mode === mode} onClick={() => updateSetup({ mode })}>
              {t.modes[mode][0]}
            </button>
          ))}
        </div>
        <p className="small mute">{t.modes[setup.mode][1]}</p>
        <div className="stack">
          {errorLine}
          <button
            onClick={() => {
              room.create(setup);
              go("room");
            }}
          >
            {t.createGame}
          </button>
        </div>
      </>
    );
  } else if (screen === "join") {
    body = (
      <>
        {back}
        <h2>{t.enterCode}</h2>
        <form className="stack" onSubmit={submitJoin}>
          <input
            className="codeInput"
            value={joinInput}
            onChange={(e) => setJoinInput(e.target.value)}
            maxLength={CODE_LENGTH + 2}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            placeholder="K7QM"
            aria-label={t.gameCode}
          />
          <p className="err" role="alert">
            {error ? t[error] : ""}
          </p>
          <button type="submit">{t.joinBtn}</button>
        </form>
      </>
    );
  } else {
    const sample = wordText(SAMPLE, lang);
    body = (
      <>
        <h1>{t.title}</h1>
        <p className="mute">{t.tagline}</p>
        <div className="deck" aria-hidden="true">
          <span className="a">{sample}</span>
          <span className="b">
            <Mask />
          </span>
          <span className="c">{sample}</span>
        </div>
        <div className="stack">
          {errorLine}
          <button onClick={() => go("setup")}>{t.start}</button>
          <button className="ghost" onClick={() => go("join")}>
            {t.join}
          </button>
        </div>
        <details>
          <summary>{t.howTitle}</summary>
          <ol>
            {t.how.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </details>
      </>
    );
  }

  return (
    <>
      <header className="bar">
        <span className="brand">{screen !== "home" && t.title}</span>
        <div className="langs" role="group" aria-label={t.language}>
          {LANGS.map((l) => (
            <button key={l.id} lang={l.id} title={l.name} aria-pressed={lang === l.id} onClick={() => setLang(l.id)}>
              {l.label}
            </button>
          ))}
        </div>
      </header>
      <main>{body}</main>
    </>
  );
}
