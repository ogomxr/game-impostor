"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { CATEGORIES, type Word } from "@/lib/words";
import {
  CATEGORY_COUNT,
  MAX_PLAYERS,
  MIN_PLAYERS,
  createGame,
  deal,
  decodeGame,
  maxImpostors,
  passCard,
  type Card,
  type Mode,
  type Settings,
} from "@/lib/engine";
import { CODE_LENGTH, normalizeCode, type RoomError, type RoomView } from "@/lib/protocol";
import { LANGS, categoryName, strings, wordText, type Lang } from "@/lib/i18n";
import { Mask, SecretCard } from "./SecretCard";
import { QrCode } from "./QrCode";
import { useRoom } from "./useRoom";

type Screen = "home" | "setup" | "join" | "room" | "pass";
type How = "own" | "pass";
type Setup = Settings & { how: How };
type PassSession = { code: string; round: number; index: number };
type Saved = { lang?: Lang; setup?: Setup; pass?: PassSession | null };
type ErrorKey = "badCode" | "noGame" | "roomFull" | "tryAgain";

const STORAGE_KEY = "impostor-v3";
const DEFAULT_SETUP: Setup = { how: "own", players: 6, impostors: 1, category: 0, mode: 0 };
const SAMPLE: Word = ["Pizza", "Пицца"];

const errorKey = (e: RoomError): ErrorKey => (e === "not_found" ? "noGame" : e === "full" ? "roomFull" : "tryAgain");
// Online, the impostor count is capped later by how many people join.
const impostorCap = (s: Setup) => (s.how === "pass" ? maxImpostors(s.players) : 3);

export default function Game() {
  const room = useRoom();
  const [ready, setReady] = useState(false);
  const [lang, setLang] = useState<Lang>("en");
  const [screen, setScreen] = useState<Screen>("home");
  const [setup, setSetup] = useState<Setup>(DEFAULT_SETUP);
  const [pass, setPass] = useState<PassSession | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [showInvite, setShowInvite] = useState(false);
  const [joinInput, setJoinInput] = useState("");
  const [error, setError] = useState<ErrorKey | null>(null);
  const [origin, setOrigin] = useState("");

  // Restore settings and the current game, and pick up a ?join=CODE link from a QR scan.
  useEffect(() => {
    let saved: Saved = {};
    try {
      saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    } catch {}
    setLang(saved.lang ?? (navigator.language?.toLowerCase().startsWith("mn") ? "mn" : "en"));
    if (saved.setup) setSetup({ ...DEFAULT_SETUP, ...saved.setup });
    const savedPass = saved.pass && decodeGame(saved.pass.code) ? saved.pass : null;
    setPass(savedPass);
    const params = new URLSearchParams(window.location.search);
    const joinCode = normalizeCode(params.get("join") ?? "");
    if (params.has("join")) window.history.replaceState(null, "", window.location.pathname);
    if (joinCode.length === CODE_LENGTH) {
      room.join(joinCode);
      setScreen("room");
    } else if (room.resume()) setScreen("room");
    else if (savedPass) setScreen("pass");
    setOrigin(window.location.origin);
    setReady(true);
  }, []); // runs once; room's actions never change

  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ lang, setup, pass }));
    } catch {}
  }, [ready, lang, setup, pass]);

  useEffect(() => {
    document.documentElement.lang = lang === "mn" ? "mn" : "en";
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
  const modeName = (m: Mode) => t.modes[m][0];

  const go = (s: Screen) => {
    setScreen(s);
    setFlipped(false);
    setShowInvite(false);
    setError(null);
    window.scrollTo(0, 0);
  };
  const leaveRoom = () => {
    room.leave();
    go("home");
  };
  const start = () => {
    if (setup.how === "own") {
      room.create({ impostors: setup.impostors, category: setup.category, mode: setup.mode });
      go("room");
      return;
    }
    const { players, impostors, category, mode } = setup;
    setPass({ code: createGame({ players, impostors, category, mode }).code, round: 1, index: 1 });
    go("pass");
  };
  const submitJoin = (e: FormEvent) => {
    e.preventDefault();
    const code = normalizeCode(joinInput);
    if (code.length !== CODE_LENGTH) return setError("badCode");
    room.join(code);
    go("room");
  };
  const updateSetup = (patch: Partial<Setup>) =>
    setSetup((s) => {
      const n = { ...s, ...patch };
      n.impostors = Math.min(n.impostors, impostorCap(n));
      return n;
    });

  const cardFront = (card: Card, mode: Mode, label?: string) => {
    if (card.impostor) {
      const hint = card.hint && wordText(card.hint, lang);
      return (
        <>
          <Mask className="mask" />
          {label && <small>{label}</small>}
          <span className="big">{t.impostor}</span>
          {hint ? (
            <span className="tip hint">
              {t.hint}: {hint.main}
              {hint.sub && <span className="sub small">{hint.sub}</span>}
            </span>
          ) : (
            <span className="tip">{t.impostorTip}</span>
          )}
        </>
      );
    }
    const w = wordText(card.word, lang);
    return (
      <>
        <small>{label ? `${label} · ${t.yourWord}` : t.yourWord}</small>
        <span className="big">{w.main}</span>
        {w.sub && <span className="sub">{w.sub}</span>}
        <span className="tip">{mode === 2 ? t.undercoverTip : t.describeTip}</span>
      </>
    );
  };

  const invite = (code: string) => (
    <div className="codebox">
      <p className="small">{t.gameCode}</p>
      <div className="big code">{code}</div>
      {origin && <QrCode value={`${origin}/?join=${code}`} label={t.scanToJoin} />}
      <p className="small">{t.scanToJoin}</p>
    </div>
  );

  // One dot per player in the room; filled ones are online (lobby) or ready (between rounds).
  const dots = (total: number, filled: number) => (
    <div className="dots" aria-hidden="true">
      {Array.from({ length: total }, (_, i) => (
        <i key={i} className={i < filled ? "on" : ""} />
      ))}
    </div>
  );

  let body: ReactNode = null;

  if (screen === "home") {
    const sample = wordText(SAMPLE, lang).main;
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

  if (screen === "setup") {
    body = (
      <>
        <div className="top">
          <span>{t.newGame}</span>
          <button className="link" onClick={() => go("home")}>
            {t.back}
          </button>
        </div>
        <h2>{t.setup}</h2>
        <span className="h">{t.phones}</span>
        <div className="chips">
          {(["own", "pass"] as const).map((h) => (
            <button key={h} aria-pressed={setup.how === h} onClick={() => updateSetup({ how: h })}>
              {h === "own" ? t.ownPhones : t.passPhone}
            </button>
          ))}
        </div>
        {setup.how === "pass" && (
          <>
            <span className="h">{t.players}</span>
            <div className="step">
              <button aria-label="−" onClick={() => updateSetup({ players: Math.max(MIN_PLAYERS, setup.players - 1) })}>
                −
              </button>
              <span className="big">{setup.players}</span>
              <button aria-label="+" onClick={() => updateSetup({ players: Math.min(MAX_PLAYERS, setup.players + 1) })}>
                +
              </button>
            </div>
          </>
        )}
        <span className="h">{t.impostors}</span>
        <div className="chips">
          {[1, 2, 3]
            .filter((n) => n <= impostorCap(setup))
            .map((n) => (
              <button key={n} aria-pressed={setup.impostors === n} onClick={() => updateSetup({ impostors: n })}>
                {n}
              </button>
            ))}
        </div>
        {setup.how === "own" && setup.impostors > 1 && <p className="small mute">{t.impostorsCap}</p>}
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
          {t.modes.map((m, i) => (
            <button key={m[0]} aria-pressed={setup.mode === i} onClick={() => updateSetup({ mode: i as Mode })}>
              {m[0]}
            </button>
          ))}
        </div>
        <p className="small mute">{t.modes[setup.mode][1]}</p>
        {error && (
          <div className="err" role="alert">
            {t[error]}
          </div>
        )}
        <div className="stack">
          <button onClick={start}>{setup.how === "own" ? t.createGame : t.startPass}</button>
        </div>
      </>
    );
  }

  if (screen === "join") {
    body = (
      <>
        <div className="top">
          <span>{t.join}</span>
          <button className="link" onClick={() => go("home")}>
            {t.back}
          </button>
        </div>
        <h2>{t.enterCode}</h2>
        <p className="mute">{t.askHost}</p>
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
          <div className="err" role="alert">
            {error ? t[error] : ""}
          </div>
          <button type="submit">{t.joinBtn}</button>
        </form>
      </>
    );
  }

  if (screen === "room") {
    const v: RoomView | null = room.view;
    const offline = v ? v.players - v.online : 0;
    const banner = v && !room.connected && (
      <div className="banner" role="status">
        {t.reconnecting}
      </div>
    );
    const settingsLine = v && t.settingsLine(v.impostors, catName(v.settings.category), modeName(v.settings.mode));

    if (!v) {
      body = (
        <>
          <div className="top">
            <span />
            <button className="link" onClick={leaveRoom}>
              {t.leave}
            </button>
          </div>
          <p className="center mute">{t.connecting}</p>
        </>
      );
    } else if (v.round === 0) {
      // Lobby: people join by scanning the QR code; the host deals once everyone is in.
      body = (
        <>
          <div className="top">
            <span className="pill">{settingsLine}</span>
            <button className="link" onClick={leaveRoom}>
              {t.leave}
            </button>
          </div>
          {banner}
          {invite(v.code)}
          <div className="joined" aria-live="polite">
            <p>
              <span className="big">{v.online}</span> {t.joined(v.online)}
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
              <p className="center">
                <b>{t.waitHost}</b>
              </p>
            )}
            {v.online < MIN_PLAYERS && <p className="small mute center">{t.needMore(MIN_PLAYERS - v.online)}</p>}
          </div>
          <div className="note">
            <p>{t.friendsHow(v.code)}</p>
          </div>
        </>
      );
    } else {
      body = (
        <>
          <div className="top">
            <span className="pill">{t.round(v.round)}</span>
            <span className="pill live">
              {t.online(v.online)}
              {offline > 0 && ` · ${t.offline(offline)}`}
            </span>
          </div>
          {banner}
          <p className="small mute center">{settingsLine}</p>
          {v.card ? (
            <>
              <SecretCard
                flipped={flipped}
                onToggle={() => setFlipped(!flipped)}
                backLabel={t.tapToSee}
                impostor={v.card.impostor}
              >
                {cardFront(v.card, v.settings.mode)}
              </SecretCard>
              <p className="mute small center">{flipped ? t.tapToHide : t.noPeeking}</p>
              <div className={"note" + (v.card.first ? " first" : "")}>
                <b>{v.card.first ? t.youFirst : t.someoneFirst}</b>
              </div>
            </>
          ) : (
            <div className="note">
              <b>{t.midRound}</b>
            </div>
          )}
          {v.youReady ? (
            <div className="note" aria-live="polite">
              <p>
                <b>{t.youReady}</b>
              </p>
              {dots(v.players, v.ready)}
              <p className="small center">{t.readyCount(v.ready, v.players)}</p>
              {v.players < MIN_PLAYERS && <p className="small">{t.needMore(MIN_PLAYERS - v.players)}</p>}
              <div className="stack tight">
                {v.skippable > 0 && (
                  <button disabled={!room.connected} onClick={room.skip}>
                    {t.skipOffline(v.skippable)}
                  </button>
                )}
                <button className="ghost" disabled={!room.connected} onClick={() => room.setReady(false)}>
                  {t.notReady}
                </button>
              </div>
            </div>
          ) : (
            <div className="stack">
              <button disabled={!room.connected} onClick={() => room.setReady(true)}>
                {t.nextRound}
              </button>
              <p className="small mute center" aria-live="polite">
                {t.nextRoundHelp}
                {v.ready > 0 && <> {t.readyCount(v.ready, v.players)}.</>}
              </p>
            </div>
          )}
          <div className="stack">
            <div className="row">
              <button className="ghost" onClick={() => setShowInvite(!showInvite)}>
                {showInvite ? t.hideCode : t.addPlayers}
              </button>
              <button className="ghost" onClick={leaveRoom}>
                {t.leave}
              </button>
            </div>
            {showInvite && invite(v.code)}
          </div>
        </>
      );
    }
  }

  const passGame = pass ? decodeGame(pass.code) : null;
  if (screen === "pass" && pass && passGame) {
    const d = deal(passGame, pass.round);
    const i = pass.index;
    const card = i <= passGame.players ? passCard(passGame, d, i) : null;
    const top = (
      <div className="top">
        <span className="pill">{t.round(pass.round)}</span>
        <button
          className="link"
          onClick={() => {
            setPass(null);
            go("home");
          }}
        >
          {t.endGame}
        </button>
      </div>
    );
    body = card ? (
      <>
        {top}
        <h2 className="center">{flipped ? t.player(i) : t.passTo(i)}</h2>
        <SecretCard flipped={flipped} onToggle={() => setFlipped(!flipped)} backLabel={t.tapToLook(i)} impostor={card.impostor}>
          {cardFront(card, passGame.mode, t.player(i))}
        </SecretCard>
        <div className="stack">
          {flipped ? (
            <button
              onClick={() => {
                setPass({ ...pass, index: i + 1 });
                setFlipped(false);
              }}
            >
              {i < passGame.players ? t.hidePass(i + 1) : t.hideFinish}
            </button>
          ) : (
            <p className="mute small center">
              {i} / {passGame.players}
            </p>
          )}
        </div>
      </>
    ) : (
      <>
        {top}
        <h2>{t.allSeen}</h2>
        <div className="note">
          <b>{t.goesFirst(t.player(d.starter))}</b> {t.oneWordEach}
        </div>
        <div className="stack">
          <button
            onClick={() => {
              setPass({ ...pass, round: pass.round + 1, index: 1 });
              go("pass");
            }}
          >
            {t.nextRound}
          </button>
        </div>
      </>
    );
  }

  // Fallback, e.g. a saved pass-the-phone game that no longer decodes.
  if (!body) {
    body = (
      <div className="stack">
        <button onClick={() => go("home")}>{t.back}</button>
      </div>
    );
  }

  return (
    <>
      <header className="bar">
        <span className="brand">{screen !== "home" && t.title}</span>
        <div className="langs" role="group" aria-label={t.language}>
          {LANGS.map((l) => (
            <button key={l.id} aria-pressed={lang === l.id} onClick={() => setLang(l.id)}>
              {l.label}
            </button>
          ))}
        </div>
      </header>
      <main>{body}</main>
    </>
  );
}
