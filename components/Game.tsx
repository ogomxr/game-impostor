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
  formatCode,
  maxImpostors,
  type Deal,
  type Game as GameData,
  type Mode,
  type Settings,
} from "@/lib/engine";
import { LANGS, categoryName, strings, wordText, type Lang } from "@/lib/i18n";
import { Mask, SecretCard } from "./SecretCard";
import { QrCode } from "./QrCode";

type Screen = "home" | "setup" | "share" | "join" | "seat" | "card" | "pass";
type Session = { code: string; how: "own" | "pass"; round: number; seat: number; passIndex: number };
type Saved = { lang?: Lang; setup?: Settings; session?: Session | null };

const STORAGE_KEY = "impostor-v2";
const DEFAULT_SETUP: Settings = { players: 6, impostors: 1, category: 0, mode: 0 };
const SAMPLE: Word = ["Pizza", "Пицца"];

export default function Game() {
  const [ready, setReady] = useState(false);
  const [lang, setLang] = useState<Lang>("en");
  const [screen, setScreen] = useState<Screen>("home");
  const [setup, setSetup] = useState<Settings>(DEFAULT_SETUP);
  const [session, setSession] = useState<Session | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [confirm, setConfirm] = useState<null | "ask" | "shown">(null);
  const [joinInput, setJoinInput] = useState("");
  const [joinError, setJoinError] = useState(false);
  const [origin, setOrigin] = useState("");

  // Restore the last game and settings, and pick up a ?join=CODE link from a QR scan.
  useEffect(() => {
    let saved: Saved = {};
    try {
      saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    } catch {}
    setLang(saved.lang ?? (navigator.language?.toLowerCase().startsWith("mn") ? "mn" : "en"));
    if (saved.setup) setSetup(saved.setup);
    let s: Session | null = saved.session && decodeGame(saved.session.code) ? saved.session : null;
    let next: Screen = s ? (s.how === "pass" ? "pass" : s.seat ? "card" : "share") : "home";
    const params = new URLSearchParams(window.location.search);
    const joined = decodeGame(params.get("join"));
    if (joined && (!s || s.code !== joined.code)) {
      s = { code: joined.code, how: "own", round: 1, seat: 0, passIndex: 1 };
      next = "seat";
    }
    if (params.has("join")) window.history.replaceState(null, "", window.location.pathname);
    setSession(s);
    setScreen(next);
    setOrigin(window.location.origin);
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ lang, setup, session }));
    } catch {}
  }, [ready, lang, setup, session]);

  useEffect(() => {
    document.documentElement.lang = lang === "mn" ? "mn" : "en";
  }, [lang]);

  if (!ready) return null;

  const t = strings(lang);
  const game: GameData | null = session ? decodeGame(session.code) : null;
  const catName = (i: number) => categoryName(i, lang, CATEGORIES);
  const summary = (g: Settings) => t.summary(g.players, g.impostors, catName(g.category), t.modes[g.mode][0]);
  const label = (n: number) => (session?.how === "pass" ? t.player(n) : t.seat(n));
  const joinNames = (a: string[]) => (a.length === 1 ? a[0] : `${a.slice(0, -1).join(", ")} ${t.and} ${a[a.length - 1]}`);

  const go = (s: Screen) => {
    setScreen(s);
    setFlipped(false);
    setConfirm(null);
    window.scrollTo(0, 0);
  };
  const leave = () => {
    setSession(null);
    go("home");
  };
  const start = (how: "own" | "pass") => {
    const g = createGame(setup);
    setSession({ code: g.code, how, round: 1, seat: 0, passIndex: 1 });
    go(how === "pass" ? "pass" : "share");
  };
  const nextRound = () => {
    if (!session) return;
    setSession({ ...session, round: session.round + 1, passIndex: 1 });
    go(session.how === "pass" ? "pass" : "card");
  };
  const submitJoin = (e: FormEvent) => {
    e.preventDefault();
    const g = decodeGame(joinInput);
    if (!g) return setJoinError(true);
    setJoinError(false);
    setSession({ code: g.code, how: "own", round: 1, seat: 0, passIndex: 1 });
    go("seat");
  };
  const updateSetup = (patch: Partial<Settings>) =>
    setSetup((s) => {
      const n = { ...s, ...patch };
      n.impostors = Math.min(n.impostors, maxImpostors(n.players));
      return n;
    });

  const wordBlock = (w: Word, prefix?: string) => {
    const x = wordText(w, lang);
    return (
      <>
        <span className="big">{prefix ? `${prefix}: ${x.main}` : x.main}</span>
        {x.sub && <span className="sub">{x.sub}</span>}
      </>
    );
  };

  const cardFront = (g: GameData, d: Deal, seat: number) => {
    const isImp = d.impostors.includes(seat);
    if (isImp && g.mode !== 2) {
      const hint = wordText(d.alt, lang);
      return (
        <>
          <Mask className="mask" />
          <small>{label(seat)}</small>
          <span className="big">{t.impostor}</span>
          {g.mode === 1 ? (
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
    return (
      <>
        <small>
          {label(seat)} · {t.yourWord}
        </small>
        {wordBlock(isImp ? d.alt : d.word)}
        <span className="tip">{g.mode === 2 ? t.undercoverTip : t.describeTip}</span>
      </>
    );
  };

  const answer = (g: GameData, d: Deal) => {
    if (!confirm)
      return (
        <div className="stack">
          <button className="ghost" onClick={() => setConfirm("ask")}>
            {t.revealAnswer}
          </button>
        </div>
      );
    if (confirm === "ask")
      return (
        <div className="note">
          <p>
            <b>{t.doneVoting}</b> {t.revealWarn}
          </p>
          <div className="row">
            <button onClick={() => setConfirm("shown")}>{t.yesReveal}</button>
            <button className="ghost" onClick={() => setConfirm(null)}>
              {t.notYet}
            </button>
          </div>
        </div>
      );
    const w = wordText(d.word, lang);
    const a = wordText(d.alt, lang);
    return (
      <div className="answer">
        <p className="small">{d.impostors.length > 1 ? t.impostorsWere : t.impostorWas}</p>
        <div className="big">{joinNames(d.impostors.map(label))}</div>
        <p>
          {t.wordWas}: <b>{w.main}</b>
          {w.sub && ` (${w.sub})`}
          {g.mode !== 0 && (
            <>
              <br />
              {t.impostorHad}: <b>{a.main}</b>
              {a.sub && ` (${a.sub})`}
            </>
          )}
        </p>
      </div>
    );
  };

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
          <button
            className="ghost"
            onClick={() => {
              setJoinError(false);
              go("join");
            }}
          >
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
        <span className="h">{t.impostors}</span>
        <div className="chips">
          {[1, 2, 3]
            .filter((n) => n <= maxImpostors(setup.players))
            .map((n) => (
              <button key={n} aria-pressed={setup.impostors === n} onClick={() => updateSetup({ impostors: n })}>
                {n}
              </button>
            ))}
        </div>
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
        <div className="stack">
          <button onClick={() => start("own")}>{t.ownPhones}</button>
          <button className="ghost" onClick={() => start("pass")}>
            {t.passPhone}
          </button>
        </div>
      </>
    );
  }

  if (screen === "share" && game) {
    const code = formatCode(game.code);
    body = (
      <>
        <div className="top">
          <span className="pill">{summary(game)}</span>
        </div>
        <div className="codebox">
          <p className="small">{t.gameCode}</p>
          <div className="big code">{code}</div>
          {origin && <QrCode value={`${origin}/?join=${game.code}`} label={t.scanToJoin} />}
          <p className="small">{t.scanToJoin}</p>
        </div>
        <div className="note">
          <p>{t.friendsHow(code)}</p>
        </div>
        <div className="stack">
          <button onClick={() => go("seat")}>{t.pickMySeat}</button>
          <button className="link" onClick={leave}>
            {t.cancelGame}
          </button>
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
            maxLength={7}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            placeholder="ABC-234"
            aria-label={t.gameCode}
          />
          <div className="err" role="alert">
            {joinError ? t.badCode : ""}
          </div>
          <button type="submit">{t.joinBtn}</button>
        </form>
      </>
    );
  }

  if (screen === "seat" && game) {
    body = (
      <>
        <div className="top">
          <span className="pill">{formatCode(game.code)}</span>
          <button className="link" onClick={leave}>
            {t.leave}
          </button>
        </div>
        <h2>{t.pickSeat}</h2>
        <p className="mute">
          {summary(game)}. {t.seatHelp}
        </p>
        <div className="seats">
          {Array.from({ length: game.players }, (_, i) => (
            <button
              key={i}
              aria-pressed={session?.seat === i + 1}
              onClick={() => {
                setSession({ ...session!, seat: i + 1 });
                go("card");
              }}
            >
              {i + 1}
            </button>
          ))}
        </div>
      </>
    );
  }

  if (screen === "card" && game && session?.seat) {
    const d = deal(game, session.round);
    body = (
      <>
        <div className="top">
          <span className="pill">{t.round(session.round)}</span>
          <span className="pill">
            {t.seat(session.seat)} · {formatCode(game.code)}
          </span>
        </div>
        <SecretCard
          flipped={flipped}
          onToggle={() => setFlipped(!flipped)}
          backLabel={t.tapToSee}
          impostor={d.impostors.includes(session.seat) && game.mode !== 2}
        >
          {cardFront(game, d, session.seat)}
        </SecretCard>
        <p className="mute small center">{flipped ? t.tapToHide : t.noPeeking}</p>
        <div className="note">
          <b>{t.goesFirst(label(d.starter))}</b> {t.sameRound(session.round)}
        </div>
        {answer(game, d)}
        <div className="stack">
          <button onClick={nextRound}>{t.nextRound}</button>
          <div className="row">
            <button className="ghost" onClick={() => go("seat")}>
              {t.changeSeat}
            </button>
            <button className="ghost" onClick={leave}>
              {t.leaveGame}
            </button>
          </div>
        </div>
      </>
    );
  }

  if (screen === "pass" && game && session) {
    const d = deal(game, session.round);
    const i = session.passIndex;
    const top = (
      <div className="top">
        <span className="pill">{t.round(session.round)}</span>
        <button className="link" onClick={leave}>
          {t.endGame}
        </button>
      </div>
    );
    body =
      i <= game.players ? (
        <>
          {top}
          <h2 className="center">{flipped ? t.player(i) : t.passTo(i)}</h2>
          <SecretCard
            flipped={flipped}
            onToggle={() => setFlipped(!flipped)}
            backLabel={t.tapToLook(i)}
            impostor={d.impostors.includes(i) && game.mode !== 2}
          >
            {cardFront(game, d, i)}
          </SecretCard>
          <div className="stack">
            {flipped ? (
              <button
                onClick={() => {
                  setSession({ ...session, passIndex: i + 1 });
                  setFlipped(false);
                }}
              >
                {i < game.players ? t.hidePass(i + 1) : t.hideFinish}
              </button>
            ) : (
              <p className="mute small center">
                {i} / {game.players}
              </p>
            )}
          </div>
        </>
      ) : (
        <>
          {top}
          <h2>{t.allSeen}</h2>
          <div className="note">
            <b>{t.goesFirst(label(d.starter))}</b> {t.oneWordEach}
          </div>
          {answer(game, d)}
          <div className="stack">
            <button onClick={nextRound}>{t.nextRound}</button>
          </div>
        </>
      );
  }

  // Fallback if a saved game no longer decodes.
  if (!body) {
    body = (
      <div className="stack">
        <button onClick={leave}>{t.back}</button>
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
