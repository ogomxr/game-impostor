"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { CATEGORIES, type Word } from "@/lib/words";
import { CATEGORY_COUNT, MIN_PLAYERS, type Card, type Mode } from "@/lib/engine";
import { CODE_LENGTH, normalizeCode, type RoomError, type RoomSettings } from "@/lib/protocol";
import { LANGS, categoryName, strings, wordText, type Lang } from "@/lib/i18n";
import { Mask, SecretCard } from "./SecretCard";
import { QrCode } from "./QrCode";
import { useRoom, wakeServer } from "./useRoom";
import { useWakeLock } from "./useWakeLock";

type Screen = "home" | "setup" | "join" | "room";
type Saved = { lang?: string; setup?: Partial<RoomSettings> };
type ErrorKey = "badCode" | "noGame" | "roomFull" | "tryAgain";

const STORAGE_KEY = "impostor-v3";
const DEFAULT_SETUP: RoomSettings = { impostors: 1, category: 0, mode: 0 };
const SAMPLE: Word = ["Pizza", "Пицца"];

const errorKey = (e: RoomError): ErrorKey => (e === "not_found" ? "noGame" : e === "full" ? "roomFull" : "tryAgain");

export default function Game() {
  const room = useRoom();
  const [ready, setReady] = useState(false);
  const [lang, setLang] = useState<Lang>("en");
  const [screen, setScreen] = useState<Screen>("home");
  const [setup, setSetup] = useState<RoomSettings>(DEFAULT_SETUP);
  const [flipped, setFlipped] = useState(false);
  const [showInvite, setShowInvite] = useState(false);
  const [joinInput, setJoinInput] = useState("");
  const [error, setError] = useState<ErrorKey | null>(null);
  const [origin, setOrigin] = useState("");

  useWakeLock(screen === "room");

  // Restore settings and the current game, and pick up a ?join=CODE link from a QR scan.
  useEffect(() => {
    wakeServer();
    let saved: Saved = {};
    try {
      saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    } catch {}
    const l = saved.lang;
    setLang(l === "en" || l === "mn" ? l : navigator.language?.toLowerCase().startsWith("mn") ? "mn" : "en");
    if (saved.setup) {
      const { impostors, category, mode } = { ...DEFAULT_SETUP, ...saved.setup };
      setSetup({ impostors, category, mode });
    }
    const params = new URLSearchParams(window.location.search);
    const joinCode = normalizeCode(params.get("join") ?? "");
    if (params.has("join")) window.history.replaceState(null, "", window.location.pathname);
    if (joinCode.length === CODE_LENGTH) {
      room.join(joinCode);
      setScreen("room");
    } else if (room.resume()) setScreen("room");
    setOrigin(window.location.origin);
    setReady(true);
  }, []); // runs once; room's actions never change

  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ lang, setup }));
    } catch {}
  }, [ready, lang, setup]);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  // The server couldn't create or find the game.
  useEffect(() => {
    if (!room.failure) return;
    setError(errorKey(room.failure.error));
    setScreen(room.failure.during === "create" ? "setup" : "join");
  }, [room.failure]);

  // A new round was dealt: start with the card face down.
  const round = room.view?.round;
  useEffect(() => setFlipped(false), [round]);

  if (!ready) return null;

  const t = strings(lang);
  const catName = (i: number) => categoryName(i, lang, CATEGORIES);

  const go = (s: Screen) => {
    setScreen(s);
    setShowInvite(false);
    setError(null);
    window.scrollTo(0, 0);
  };
  const leaveRoom = () => {
    room.leave();
    go("home");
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

  const cardFront = (card: Card, mode: Mode) =>
    card.impostor ? (
      <>
        <Mask className="mask" />
        <span className="big">{t.impostor}</span>
        <span className={card.hint ? "tip hint" : "tip"}>
          {card.hint ? `${t.hint}: ${wordText(card.hint, lang)}` : t.impostorTip}
        </span>
      </>
    ) : (
      <>
        <small>{t.yourWord}</small>
        <span className="big">{wordText(card.word, lang)}</span>
        <span className="tip">{mode === 2 ? t.undercoverTip : t.describeTip}</span>
      </>
    );

  const invite = (code: string) => (
    <div className="codebox">
      <p className="small">{t.gameCode}</p>
      <div className="code">{code}</div>
      {origin && <QrCode value={`${origin}/?join=${code}`} label={t.scanToJoin} />}
      <p className="small">{t.scanOrEnter(origin.replace(/^https?:\/\//, ""))}</p>
    </div>
  );

  // One dot per player; filled ones are online (lobby) or ready (during a round).
  const dots = (total: number, filled: number) => (
    <div className="dots" aria-hidden="true">
      {Array.from({ length: total }, (_, i) => (
        <i key={i} className={i < filled ? "on" : ""} />
      ))}
    </div>
  );

  let body: ReactNode;

  if (screen === "setup") {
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
          {t.modes.map(([name], i) => (
            <button key={name} aria-pressed={setup.mode === i} onClick={() => updateSetup({ mode: i as Mode })}>
              {name}
            </button>
          ))}
        </div>
        <p className="small mute">{t.modes[setup.mode][1]}</p>
        <div className="stack">
          {error && (
            <p className="err" role="alert">
              {t[error]}
            </p>
          )}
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
  } else if (screen === "room") {
    const v = room.view;
    const offline = v ? v.players - v.online : 0;
    const banner = v && !room.connected && (
      <p className="banner" role="status">
        {room.unreachable ? t.serverDown : t.reconnecting}
      </p>
    );

    if (!v) {
      body = (
        <>
          <div className="top">
            <span />
            <button className="link" onClick={leaveRoom}>
              {t.leave}
            </button>
          </div>
          <p className="center mute" role="status">
            {room.unreachable ? t.serverDown : t.connecting}
          </p>
        </>
      );
    } else if (v.round === 0) {
      // Lobby: people join by scanning the QR code; the host deals once everyone is in.
      body = (
        <>
          <div className="top">
            <span className="pill">
              {t.settingsLine(v.impostors, catName(v.settings.category), t.modes[v.settings.mode][0])}
            </span>
            <button className="link" onClick={leaveRoom}>
              {t.leave}
            </button>
          </div>
          {banner}
          {invite(v.code)}
          <div className="joined" aria-live="polite">
            <p>
              <span className="count">{v.online}</span> {t.joined(v.online)}
            </p>
            {dots(v.players, v.online)}
            {offline > 0 && <p className="small mute">{t.offline(offline)}</p>}
          </div>
          <div className="stack">
            {v.host ? (
              <button disabled={!room.connected || v.online < MIN_PLAYERS} onClick={room.deal}>
                {t.dealCards}
              </button>
            ) : (
              <p className="center mute">{t.waitHost}</p>
            )}
            {v.online < MIN_PLAYERS && <p className="small mute center">{t.needThree}</p>}
          </div>
        </>
      );
    } else {
      const status =
        v.players < MIN_PLAYERS
          ? t.needThree
          : v.youReady
            ? t.waitingFor(v.players - v.ready)
            : t.readyCount(v.ready, v.players);
      body = (
        <>
          <div className="top">
            <span>
              <b>{t.round(v.round)}</b> <span className="mute">· {t.impostorCount(v.impostors)}</span>
            </span>
            <span className="pill live">
              {t.online(v.online)}
              {offline > 0 && ` · ${t.offline(offline)}`}
            </span>
          </div>
          {banner}
          {v.card ? (
            <div className="dealt" key={v.round}>
              <SecretCard
                flipped={flipped}
                onToggle={() => setFlipped(!flipped)}
                backLabel={t.tapToSee}
                impostor={v.card.impostor}
              >
                {cardFront(v.card, v.settings.mode)}
              </SecretCard>
              {v.card.first && <p className="first">★ {t.youFirst}</p>}
            </div>
          ) : (
            <p className="note">{t.midRound}</p>
          )}
          <div className="ready" aria-live="polite">
            {dots(v.players, v.ready)}
            <p className="small">{status}</p>
          </div>
          {v.youReady ? (
            <button className="ghost" disabled={!room.connected} onClick={() => room.setReady(false)}>
              {t.cancel}
            </button>
          ) : (
            <button disabled={!room.connected} onClick={() => room.setReady(true)}>
              {t.nextRound}
            </button>
          )}
          {v.youReady && v.skippable > 0 && (
            <button className="link wide" disabled={!room.connected} onClick={room.skip}>
              {t.skipOffline(v.skippable)}
            </button>
          )}
          <div className="links">
            <button className="link" onClick={() => setShowInvite(!showInvite)}>
              {showInvite ? t.hideCode : t.addPlayers}
            </button>
            <button className="link" onClick={leaveRoom}>
              {t.leave}
            </button>
          </div>
          {showInvite && invite(v.code)}
        </>
      );
    }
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
