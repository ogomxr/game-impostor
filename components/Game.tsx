"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { CATEGORIES } from "@/lib/words";
import { CATEGORY_COUNT, MODES } from "@/lib/engine";
import { CODE_LENGTH, normalizeCode, parseSettings, type GameKind, type RoomError, type RoomSettings } from "@/lib/protocol";
import { DEFAULT_SETTINGS, SPECIALS, TALK_SECONDS, parseWolvesSettings, type Mayor, type WolvesSettings } from "@/lib/wolves";
import { gameAt, gamePath } from "@/lib/address";
import { LANGS, categoryName, strings, type Lang } from "@/lib/i18n";
import { wolvesStrings } from "@/lib/i18n-wolves";
import { rulesStrings } from "@/lib/i18n-rules";
import { Explainer } from "./Explainer";
import { RoleArt } from "./RoleArt";
import { RoomScreen } from "./RoomScreen";
import { Mask } from "./SecretCard";
import { savedGame, useRoom, wakeServer } from "./useRoom";
import { useWakeLock } from "./useWakeLock";

// The start page's screens: the list of games, a game's settings, and joining with a code. A game is
// on its own address, such as /4209 (lib/address.ts).
type Screen = "home" | "setup" | "join";
type Saved = { lang?: string; setup?: Partial<RoomSettings>; wolves?: Partial<WolvesSettings> };
type ErrorKey = "badCode" | "noGame" | "roomFull" | "tryAgain" | "gameEnded" | "hostEnded";

const STORAGE_KEY = "impostor-v3";
const DEFAULT_SETUP: RoomSettings = { impostors: 1, category: 0, mode: 0 };
const MAYORS: readonly Mayor[] = ["app", "host"];
const ERROR_KEY: Record<RoomError, ErrorKey> = { not_found: "noGame", full: "roomFull", busy: "tryAgain", bad_request: "tryAgain" };

// The pages go between the start page and a game's address with the browser's own history, which
// Next.js follows without loading anything: usePathname changes, and this component stays, with the
// game's connection in useRoom.
function goTo(path: string, how: "push" | "replace") {
  if (window.location.pathname + window.location.search === path) return;
  if (how === "push") window.history.pushState(null, "", path);
  else window.history.replaceState(null, "", path);
}

export default function Game() {
  const room = useRoom();
  const at = gameAt(usePathname()); // the game whose address this is
  const [restored, setRestored] = useState(false);
  const [lang, setLang] = useState<Lang>("en");
  const [screen, setScreen] = useState<Screen>("home");
  const [kind, setKind] = useState<GameKind>("impostor"); // the game being set up
  const [setup, setSetup] = useState<RoomSettings>(DEFAULT_SETUP); // Impostor's settings
  const [wolves, setWolves] = useState<WolvesSettings>(DEFAULT_SETTINGS); // Wolves'
  const [joinInput, setJoinInput] = useState("");
  const [error, setError] = useState<ErrorKey | null>(null);
  const [watching, setWatching] = useState(false); // Werewolf's animated rules are open
  // At a game's address, or in a game on its way to or from one (just created, or just left with Back).
  const inGame = at !== null || room.code !== null || room.creating;

  useWakeLock(inGame);

  // Restore the settings.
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
    setWolves(parseWolvesSettings({ ...DEFAULT_SETTINGS, ...saved.wolves }) ?? DEFAULT_SETTINGS);
    setRestored(true);
  }, []); // runs once

  // QR codes from before games had their own address link to /?join=CODE, and a tab that was in a game
  // then is still at /: both go to that game's address. Not on the first render: Next.js follows
  // history changes only from its own first effects on, which run after this component's.
  useEffect(() => {
    if (!restored || at) return;
    const params = new URLSearchParams(window.location.search);
    const old = params.has("join") ? normalizeCode(params.get("join") ?? "") : savedGame();
    if (old !== null) goTo(gameAt(gamePath(old)) ? gamePath(old) : "/", "replace");
  }, [restored]); // once, on opening the page

  useEffect(() => {
    if (!restored) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ lang, setup, wolves }));
    } catch {}
  }, [restored, lang, setup, wolves]);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  // The address says which game this tab is in: opening it joins the game, or rejoins it after a
  // reload. Going from it to the start page with the browser's Back button takes this phone offline in
  // the game, which keeps its place and card for a while, and Forward brings it back.
  useEffect(() => {
    if (!restored) return;
    if (at) room.join(at);
    else if (room.code) {
      room.close();
      setScreen("home");
    }
  }, [restored, at]); // room.code as it is when the address changes

  // A game this tab created gets its address once its code is here.
  useEffect(() => {
    if (room.code && room.code !== at) goTo(gamePath(room.code), "push");
  }, [room.code]); // the address as it is when the code comes

  // The server couldn't create or find the game: the start page says why.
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
    goTo("/", "replace");
  }, [room.failure]);

  if (!restored) return null;

  const t = strings(lang);
  const tt = wolvesStrings(lang);
  const catName = (i: number) => categoryName(i, lang, CATEGORIES);

  const go = (s: Screen) => {
    setScreen(s);
    setError(null);
    window.scrollTo(0, 0);
  };
  const submitJoin = (e: FormEvent) => {
    e.preventDefault();
    const code = normalizeCode(joinInput);
    if (!gameAt(gamePath(code))) return setError("badCode");
    setError(null);
    goTo(gamePath(code), "push"); // the game's address joins it
  };
  const leave = () => {
    room.leave();
    goTo("/", "replace");
    go("home");
  };
  const errorLine = error && (
    <p className="err" role="alert">
      {t[error]}
    </p>
  );
  const updateSetup = (patch: Partial<RoomSettings>) => setSetup((s) => ({ ...s, ...patch }));
  const updateWolves = (patch: Partial<WolvesSettings>) => setWolves((s) => ({ ...s, ...patch }));
  const setUp = (game: GameKind) => {
    setKind(game);
    go("setup");
  };
  const create = () => {
    room.create(kind === "wolves" ? { game: "wolves", settings: wolves } : { game: "impostor", settings: setup }); // its address comes with its code
    setError(null);
    window.scrollTo(0, 0);
  };
  const howTo = (steps: string[]) => (
    <details>
      <summary>{t.howTitle}</summary>
      <ol>
        {steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
    </details>
  );
  const createButton = (
    <div className="stack">
      {errorLine}
      <button onClick={create}>{t.createGame}</button>
    </div>
  );

  const back = (
    <div className="top">
      <button className="link back" onClick={() => go("home")}>
        ← {t.back}
      </button>
    </div>
  );

  let body: ReactNode;

  if (inGame) {
    body = <RoomScreen t={t} lang={lang} room={room} onLeave={leave} />;
  } else if (screen === "setup" && kind === "wolves") {
    body = (
      <>
        {back}
        <h2>{t.newGame}</h2>
        <span className="h">{tt.mayor}</span>
        <div className="chips">
          {MAYORS.map((mayor) => (
            <button key={mayor} aria-pressed={wolves.mayor === mayor} onClick={() => updateWolves({ mayor })}>
              {tt.mayors[mayor][0]}
            </button>
          ))}
        </div>
        <p className="small mute">{tt.mayors[wolves.mayor][1]}</p>
        <span className="h">{tt.wolves}</span>
        <div className="chips">
          {[1, 2, 3].map((n) => (
            <button key={n} aria-pressed={wolves.wolves === n} onClick={() => updateWolves({ wolves: n })}>
              {n}
            </button>
          ))}
        </div>
        {wolves.wolves > 1 && <p className="small mute">{tt.wolvesCap}</p>}
        <span className="h">{tt.roles}</span>
        <div className="chips">
          {SPECIALS.map((role) => (
            <button key={role} aria-pressed={wolves[role]} onClick={() => updateWolves({ [role]: !wolves[role] })}>
              {tt.role[role][0]}
            </button>
          ))}
        </div>
        <p className="small mute">{tt.rolesNote}</p>
        <span className="h">{tt.talk}</span>
        <div className="chips">
          {TALK_SECONDS.map((talk) => (
            <button key={talk} aria-pressed={wolves.talk === talk} onClick={() => updateWolves({ talk })}>
              {tt.minutes(talk / 60)}
            </button>
          ))}
        </div>
        {createButton}
        <div className="stack">
          <button className="ghost watch" onClick={() => setWatching(true)}>
            {rulesStrings(lang).watch}
          </button>
        </div>
        {watching && (
          <Explainer
            lang={lang}
            mayor={wolves.mayor}
            roles={["wolf", ...SPECIALS.filter((r) => wolves[r]), "villager"]}
            onClose={() => setWatching(false)}
          />
        )}
        {howTo(tt.how)}
      </>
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
        {createButton}
        {howTo(t.how)}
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
            inputMode="numeric"
            maxLength={CODE_LENGTH + 2}
            autoComplete="off"
            spellCheck={false}
            placeholder="4827"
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
    // The games: each opens its settings, where the game is created.
    body = (
      <>
        <h1>{t.site}</h1>
        <p className="mute">{t.siteTagline}</p>
        {errorLine}
        <div className="games">
          <button className="game" onClick={() => setUp("impostor")}>
            <span className="art">
              <Mask />
            </span>
            <span>
              <b>{t.title}</b>
              <small>{t.tagline}</small>
            </span>
          </button>
          <button className="game" onClick={() => setUp("wolves")}>
            <span className="art">
              <RoleArt role="wolf" bold />
            </span>
            <span>
              <b>{tt.title}</b>
              <small>{tt.tagline}</small>
            </span>
          </button>
        </div>
        <div className="stack">
          <button className="ghost" onClick={() => go("join")}>
            {t.join}
          </button>
        </div>
      </>
    );
  }

  // The header names the game on screen, or the site.
  const view = room.view;
  const brand = inGame
    ? view?.game === "wolves"
      ? tt.title
      : view
        ? t.title
        : t.site
    : screen === "setup"
      ? kind === "wolves"
        ? tt.title
        : t.title
      : screen === "join"
        ? t.site
        : "";

  return (
    <>
      <header className="bar">
        <span className="brand">{brand}</span>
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
