"use client";

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { CATEGORIES } from "@/lib/words";
import { CATEGORY_COUNT, MODES } from "@/lib/engine";
import { CODE_LENGTH, normalizeCode, parseSettings, type GameKind, type RoomError, type RoomSettings } from "@/lib/protocol";
import { DEFAULT_SETTINGS, ROLES, SPECIALS, TALK_SECONDS, parseWolvesSettings, type Mayor, type Role, type WolvesSettings } from "@/lib/wolves";
import { HOME, JOIN, gamePath, isCode, placeAt, setupPath, type Place } from "@/lib/address";
import { LANGS, categoryName, strings, type Lang } from "@/lib/i18n";
import { wolvesStrings } from "@/lib/i18n-wolves";
import { rulesStrings } from "@/lib/i18n-rules";
import { ImpostorShow } from "./ImpostorShow";
import { WolvesShow } from "./WolvesShow";
import { primeSpeech } from "./speech";
import { RoleArt } from "./RoleArt";
import { RoleList } from "./RoleList";
import { RoomScreen } from "./RoomScreen";
import { BackArrow, Field, MayorArt, ModeArt, Option, Tick } from "./Setup";
import { Mask } from "./SecretCard";
import { savedGame, useRoom } from "./useRoom";
import { useWakeLock } from "./useWakeLock";

// Every page of the site: the list of games, each game's own page (its settings), joining with a code,
// and a game being played. The address says which (lib/address.ts).
type Saved = { lang?: string; setup?: Partial<RoomSettings>; wolves?: Partial<WolvesSettings> };
type ErrorKey = "badCode" | "noGame" | "roomFull" | "tryAgain" | "gameEnded" | "hostEnded";

const STORAGE_KEY = "impostor-v3";
const DEFAULT_SETUP: RoomSettings = { impostors: 1, category: 0, mode: 0 };
const MAYORS: readonly Mayor[] = ["app", "host"];
// Werewolf's page has two tabs: the new game's settings, and every role with what it does.
const WOLVES_TABS = ["game", "roles"] as const;
type WolvesTab = (typeof WOLVES_TABS)[number];
const ERROR_KEY: Record<RoomError, ErrorKey> = { not_found: "noGame", full: "roomFull", busy: "tryAgain", bad_request: "tryAgain" };

// The pages go from one address to another with the browser's own history, which Next.js follows
// without loading anything: usePathname changes, and this component stays, with the game's
// connection in useRoom.
function goTo(path: string, how: "push" | "replace") {
  if (window.location.pathname + window.location.search === path) return;
  if (how === "push") window.history.pushState(null, "", path);
  else window.history.replaceState(null, "", path);
}

export default function Game() {
  const room = useRoom();
  const path = usePathname();
  const place: Place = placeAt(path) ?? { page: "home" };
  const at = place.page === "game" ? place.code : null; // the game whose address this is
  const [restored, setRestored] = useState(false);
  const [lang, setLang] = useState<Lang>("en");
  const made = useRef<GameKind>("impostor"); // the game this tab asked to create
  const [setup, setSetup] = useState<RoomSettings>(DEFAULT_SETUP); // Impostor's settings
  const [wolves, setWolves] = useState<WolvesSettings>(DEFAULT_SETTINGS); // Wolves'
  const [joinInput, setJoinInput] = useState("");
  const [error, setError] = useState<ErrorKey | null>(null);
  // The page whose game's How to play is open, and on All roles the role whose scene it plays.
  const [watching, setWatching] = useState<{ path: string; start?: Role } | null>(null);
  const [wolvesTab, setWolvesTab] = useState<WolvesTab>("game"); // on Werewolf's page
  // At a game's address, or in a game on its way to or from one (just created, or just left with Back).
  const inGame = at !== null || room.code !== null || room.creating;

  useWakeLock(inGame);
  // Leaving the page closes its show, and Werewolf's page opens on its settings again.
  useEffect(() => {
    setWatching(null);
    setWolvesTab("game");
  }, [path]);

  // Restore the settings.
  useEffect(() => {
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
    if (!restored || place.page !== "home") return;
    const params = new URLSearchParams(window.location.search);
    const old = params.has("join") ? normalizeCode(params.get("join") ?? "") : savedGame();
    if (old !== null) goTo(isCode(old) ? gamePath(old, null) : HOME, "replace");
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

  // The tab's title names the game, as each page's own title does when it is loaded (lib/meta.ts).
  const named = room.view && room.code === at ? (room.view.game ?? "impostor") : place.page === "setup" || place.page === "game" ? place.kind : null;
  useEffect(() => {
    if (!restored) return;
    const name = named === "wolves" ? wolvesStrings(lang).title : named === "impostor" ? strings(lang).title : null;
    document.title = name ? `${name} — Ominigames` : "Ominigames — party games";
  }, [restored, lang, named]);

  // The address says which game this tab is in: opening it joins the game, or rejoins it after a
  // reload. Going from it to another page with the browser's Back button takes this phone offline in
  // the game, which keeps its place and card for a while, and Forward brings it back.
  useEffect(() => {
    if (!restored) return;
    if (at) room.join(at);
    else if (room.code) room.close();
  }, [restored, at]); // room.code as it is when the address changes

  // A game this tab created gets its address once its code is here.
  useEffect(() => {
    if (room.code && room.code !== at) goTo(gamePath(room.code, made.current), "push");
  }, [room.code]); // the address as it is when the code comes

  // Once the game is here, its address names it: a code alone (/4209), or another game's name, becomes
  // the game's full address (/werewolf/4209).
  const playing = room.view && room.code === at ? (room.view.game ?? "impostor") : null;
  useEffect(() => {
    if (at && playing) goTo(gamePath(at, playing), "replace");
  }, [at, playing]);

  // The server couldn't create or find the game: the start page says why.
  useEffect(() => {
    const f = room.failure;
    if (!f) return;
    if (f.during === "play" || (f.during === "rejoin" && f.error === "not_found")) {
      // The game this phone was in is gone (the host ended it, or the server restarted): back to the start.
      setError(f.during === "play" ? "hostEnded" : "gameEnded");
      goTo(HOME, "replace");
    } else {
      setError(ERROR_KEY[f.error]);
      goTo(f.during === "create" ? setupPath(made.current) : JOIN, "replace");
    }
  }, [room.failure]);

  if (!restored) return null;

  const t = strings(lang);
  const tt = wolvesStrings(lang);
  const catName = (i: number) => categoryName(i, lang, CATEGORIES);

  // To another page of the site, which keeps the browser's Back and Forward.
  const open = (path: string) => {
    setError(null);
    goTo(path, "push");
    window.scrollTo(0, 0);
  };
  // A link to a page: a plain tap opens it here, and it can still open in a new tab.
  const link = (path: string, className: string, children: ReactNode) => (
    <a
      href={path}
      className={className}
      onClick={(e: MouseEvent) => {
        if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        open(path);
      }}
    >
      {children}
    </a>
  );
  const submitJoin = (e: FormEvent) => {
    e.preventDefault();
    const code = normalizeCode(joinInput);
    if (!isCode(code)) return setError("badCode");
    open(gamePath(code, null)); // the game's address joins it
  };
  const leave = () => {
    room.leave();
    goTo(HOME, "replace");
    setError(null);
  };
  const errorLine = error && (
    <p className="err" role="alert">
      {t[error]}
    </p>
  );
  const updateSetup = (patch: Partial<RoomSettings>) => setSetup((s) => ({ ...s, ...patch }));
  const updateWolves = (patch: Partial<WolvesSettings>) => setWolves((s) => ({ ...s, ...patch }));
  const kind: GameKind = place.page === "setup" ? place.kind : "impostor"; // the game being set up
  const create = () => {
    made.current = kind;
    room.create(kind === "wolves" ? { game: "wolves", settings: wolves } : { game: "impostor", settings: setup }); // its address comes with its code
    setError(null);
    window.scrollTo(0, 0);
  };
  const createButton = (
    <div className="stack">
      {errorLine}
      <button onClick={create}>{t.createGame}</button>
    </div>
  );
  // In the tap: phones speak only after one.
  const watch = (start?: Role) => {
    primeSpeech();
    setWatching({ path, start });
  };
  // "How to play": the game's rules as a short animated show, read aloud, with a Read tab that has
  // them as text.
  const watchButton = (
    <div className="stack">
      <button className="ghost watch" onClick={() => watch()}>
        {rulesStrings(lang).watch}
      </button>
    </div>
  );
  const showing = watching?.path === path ? watching : null;
  const closeShow = () => setWatching(null);

  // The (i) beside a setting, and the few choices that come with pictures.
  const field = (label: string, info: ReactNode, children: ReactNode) => (
    <Field label={label} info={info} infoLabel={t.info}>
      {children}
    </Field>
  );
  // A row of numbers or times, one of them chosen.
  const segments = <T extends string | number>(values: readonly T[], chosen: T, name: (v: T) => ReactNode, pick: (v: T) => void, icons?: (v: T) => ReactNode) => (
    <div className="seg">
      {values.map((v) => (
        <button key={v} aria-pressed={chosen === v} onClick={() => pick(v)}>
          {icons && (
            <span className="segIcons" aria-hidden="true">
              {icons(v)}
            </span>
          )}
          {name(v)}
        </button>
      ))}
    </div>
  );
  const range = (n: number) => Array.from({ length: n }, (_, i) => i);

  let body: ReactNode;

  if (inGame) {
    body = <RoomScreen t={t} lang={lang} room={room} onLeave={leave} />;
  } else if (place.page === "setup" && kind === "wolves") {
    // Arrow keys move between the tabs, as in any tab list.
    const tabKey = (e: KeyboardEvent, tab: WolvesTab) => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      const other = WOLVES_TABS[(WOLVES_TABS.indexOf(tab) + 1) % WOLVES_TABS.length];
      setWolvesTab(other);
      document.getElementById(`tab-${other}`)?.focus();
    };
    body = (
      <>
        <div className="tabs" role="tablist" aria-label={tt.title}>
          {WOLVES_TABS.map((tab) => (
            <button
              key={tab}
              id={`tab-${tab}`}
              role="tab"
              aria-selected={wolvesTab === tab}
              aria-controls="wolves-tab"
              tabIndex={wolvesTab === tab ? 0 : -1}
              onClick={() => setWolvesTab(tab)}
              onKeyDown={(e) => tabKey(e, tab)}
            >
              {tab === "game" ? t.newGame : tt.allRoles}
            </button>
          ))}
        </div>
        <div id="wolves-tab" role="tabpanel" aria-labelledby={`tab-${wolvesTab}`}>
          {wolvesTab === "roles" ? (
            <>
              <RoleList lang={lang} roles={ROLES} full onWatch={watch} />
              {showing && <WolvesShow lang={lang} mayor={wolves.mayor} roles={ROLES} start={showing.start} onClose={closeShow} />}
            </>
          ) : (
            <>
              {field(
                tt.mayor,
                MAYORS.map((m) => (
                  <p key={m}>
                    <b>{tt.mayors[m][0]}:</b> {tt.mayors[m][1]}
                  </p>
                )),
                <div className="options">
                  {MAYORS.map((mayor) => (
                    <Option
                      key={mayor}
                      pressed={wolves.mayor === mayor}
                      name={tt.mayors[mayor][0]}
                      line={tt.mayorShort[mayor]}
                      art={<MayorArt mayor={mayor} />}
                      onClick={() => updateWolves({ mayor })}
                    />
                  ))}
                </div>,
              )}
              {field(
                tt.wolves,
                <p>{tt.wolvesCap}</p>,
                segments(
                  [1, 2, 3],
                  wolves.wolves,
                  (n) => n,
                  (n) => updateWolves({ wolves: n }),
                  (n) => range(n).map((i) => <RoleArt key={i} role="wolf" bold />),
                ),
              )}
              {field(
                tt.roles,
                <p>{tt.rolesNote}</p>,
                <div className="roleTiles">
                  {SPECIALS.map((role) => (
                    <button key={role} className="roleTile" aria-pressed={wolves[role]} onClick={() => updateWolves({ [role]: !wolves[role] })}>
                      <span className={"art " + (role === "traitor" ? "bad" : "good")}>
                        <RoleArt role={role} bold />
                      </span>
                      <b>{tt.role[role][0]}</b>
                      <Tick on={wolves[role]} add />
                    </button>
                  ))}
                </div>,
              )}
              {field(
                tt.talk,
                null,
                segments(
                  TALK_SECONDS,
                  wolves.talk,
                  (talk) => tt.minutes(talk / 60),
                  (talk) => updateWolves({ talk }),
                ),
              )}
              {createButton}
              {watchButton}
              {showing && (
                <WolvesShow lang={lang} mayor={wolves.mayor} roles={["wolf", ...SPECIALS.filter((r) => wolves[r]), "villager"]} onClose={closeShow} />
              )}
            </>
          )}
        </div>
      </>
    );
  } else if (place.page === "setup") {
    body = (
      <>
        {field(
          t.impostors,
          <p>{t.impostorsCap}</p>,
          segments(
            [1, 2, 3],
            setup.impostors,
            (n) => n,
            (n) => updateSetup({ impostors: n }),
            (n) => range(n).map((i) => <Mask key={i} className="segMask" />),
          ),
        )}
        {field(
          t.words,
          null,
          <div className="chips">
            {Array.from({ length: CATEGORY_COUNT }, (_, i) => (
              <button key={i} aria-pressed={setup.category === i} onClick={() => updateSetup({ category: i })}>
                {catName(i)}
              </button>
            ))}
          </div>,
        )}
        {field(
          t.mode,
          MODES.map((mode) => (
            <p key={mode}>
              <b>{t.modes[mode][0]}:</b> {t.modes[mode][1]}
            </p>
          )),
          <div className="options">
            {MODES.map((mode) => (
              <Option
                key={mode}
                pressed={setup.mode === mode}
                name={t.modes[mode][0]}
                line={t.modeShort[mode]}
                art={<ModeArt mode={mode} />}
                onClick={() => updateSetup({ mode })}
              />
            ))}
          </div>,
        )}
        {createButton}
        {watchButton}
        {showing && <ImpostorShow lang={lang} onClose={closeShow} />}
      </>
    );
  } else if (place.page === "join") {
    body = (
      <>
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
    // The games: each links to its own page, with its settings, where the game is created.
    body = (
      <>
        <h1>{t.site}</h1>
        <p className="mute">{t.siteTagline}</p>
        {errorLine}
        <div className="games">
          {link(
            setupPath("impostor"),
            "btn game",
            <>
              <span className="art">
                <Mask />
              </span>
              <span>
                <b>{t.title}</b>
                <small>{t.tagline}</small>
              </span>
            </>,
          )}
          {link(
            setupPath("wolves"),
            "btn game",
            <>
              <span className="art">
                <RoleArt role="wolf" bold />
              </span>
              <span>
                <b>{tt.title}</b>
                <small>{tt.tagline}</small>
              </span>
            </>,
          )}
        </div>
        <div className="stack">{link(JOIN, "btn ghost", t.join)}</div>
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
    : place.page === "setup"
      ? kind === "wolves"
        ? tt.title
        : t.title
      : place.page === "join"
        ? t.site
        : "";

  return (
    <>
      <header className="bar">
        <span className="barStart">
          {!inGame &&
            (place.page === "setup" || place.page === "join") &&
            link(
              HOME,
              "btn barBack",
              <>
                <BackArrow />
                <span className="srOnly">{t.back}</span>
              </>,
            )}
          <span className="brand">{brand}</span>
        </span>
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
