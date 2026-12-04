"use client";

// The game itself: connecting, then the lobby, then the rounds. Rendered only in the browser (Game
// shows nothing until it has restored the saved settings), so window can be read directly.
// The host runs the game: it deals every round, and ending the game sends every phone to the start.

import { useEffect, useRef, useState, type ReactNode } from "react";
import { CATEGORIES } from "@/lib/words";
import { MIN_PLAYERS, type Card, type Mode } from "@/lib/engine";
import type { RoomView } from "@/lib/protocol";
import { categoryName, wordText, type Lang, type Strings } from "@/lib/i18n";
import { QrCode } from "./QrCode";
import { Mask, SecretCard } from "./SecretCard";
import type { useRoom } from "./useRoom";

type Room = ReturnType<typeof useRoom>;
type Props = { t: Strings; lang: Lang; room: Room; onLeave: () => void };
type Part = { t: Strings; lang: Lang; room: Room; v: RoomView; banner: ReactNode; leave: ReactNode };

export function RoomScreen({ t, lang, room, onLeave }: Props) {
  const [ending, setEnding] = useState(false); // the host is being asked whether to end the game
  const v = room.view;
  const trouble = room.trouble && { offline: t.noInternet, starting: t.starting, down: t.serverDown }[room.trouble];

  if (!v) {
    return (
      <>
        <div className="top">
          <span />
          <button className="link" onClick={onLeave}>
            {t.leave}
          </button>
        </div>
        <Loader text={trouble || t.connecting} />
      </>
    );
  }

  // Leaving takes this phone out of the game. The host leaving ends it for everyone, so it asks first.
  const leave = (
    <button className="link" onClick={v.host ? () => setEnding(true) : onLeave}>
      {v.host ? t.endGame : t.leave}
    </button>
  );
  const banner = (
    <>
      {!room.connected && (
        <p className="banner" role="status">
          <Spinner />
          {trouble || t.reconnecting}
        </p>
      )}
      {ending && v.host && <ConfirmEnd t={t} onEnd={onLeave} onCancel={() => setEnding(false)} />}
    </>
  );
  const part = { t, lang, room, v, banner, leave };
  return v.round === 0 ? <Lobby {...part} /> : <Round {...part} />;
}

// People join by scanning the QR code; the host deals once everyone is in.
function Lobby({ t, lang, room, v, banner, leave }: Part) {
  const offline = v.players - v.online;
  const settings = [t.impostorCount(v.impostors), categoryName(v.settings.category, lang, CATEGORIES), modeName(t, v.settings.mode)];
  return (
    <>
      <div className="top">
        <span className="pill">{settings.join(" · ")}</span>
        {leave}
      </div>
      {banner}
      <Invite t={t} code={v.code} />
      <div className="joined" aria-live="polite">
        <p>
          <span className="count">{v.online}</span> {t.joined(v.online)}
        </p>
        <Dots total={v.players} filled={v.online} />
        {offline > 0 && <p className="small mute">{t.offline(offline)}</p>}
      </div>
      <div className="stack">
        {v.host ? (
          <DealButton room={room} v={v} label={t.dealCards} />
        ) : (
          <p className="center mute">{v.hostOnline === false ? t.hostOffline : t.waitHost}</p>
        )}
        {v.online < MIN_PLAYERS && <p className="small mute center">{t.needThree}</p>}
      </div>
    </>
  );
}

function Round({ t, lang, room, v, banner, leave }: Part) {
  const [showInvite, setShowInvite] = useState(false);
  const offline = v.players - v.online;
  const hostNote = v.online < MIN_PLAYERS ? t.needThree : offline > 0 ? t.sitOut(offline) : null;
  return (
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
        // A new key each round, so the new card mounts face down.
        <div className="dealt" key={v.round}>
          <SecretCard backLabel={t.tapToSee} impostor={v.card.impostor}>
            <CardFront t={t} lang={lang} card={v.card} mode={v.settings.mode} />
          </SecretCard>
          {v.card.first && <p className="first">★ {t.youFirst}</p>}
        </div>
      ) : (
        <p className="note">{t.midRound}</p>
      )}
      <div className="next" aria-live="polite">
        {v.host ? (
          <>
            <DealButton room={room} v={v} label={t.nextRound} />
            {hostNote && <p className="small mute">{hostNote}</p>}
          </>
        ) : (
          <p className="mute">{v.hostOnline === false ? t.hostOffline : t.waitNext}</p>
        )}
      </div>
      <div className="links">
        <button className="link" onClick={() => setShowInvite(!showInvite)}>
          {showInvite ? t.hideCode : t.addPlayers}
        </button>
        {leave}
      </div>
      {showInvite && <Invite t={t} code={v.code} />}
    </>
  );
}

// The host's Deal the cards / Next round. From the tap until the new round arrives it shows that it is
// working, and can't be tapped again (the server would ignore a second tap anyway).
function DealButton({ room, v, label }: { room: Room; v: RoomView; label: string }) {
  const [tapped, setTapped] = useState<number | null>(null); // the round on screen when tapped
  const busy = tapped === v.round;
  useEffect(() => {
    if (!busy) return;
    const timer = setTimeout(() => setTapped(null), 5000); // no new round came: let the host try again
    return () => clearTimeout(timer);
  }, [busy]);
  return (
    <button
      disabled={!room.connected || v.online < MIN_PLAYERS || busy}
      aria-busy={busy}
      onClick={() => {
        setTapped(v.round);
        room.deal();
      }}
    >
      {busy && <Spinner />}
      {label}
    </button>
  );
}

// Ending the game sends every phone back to the start, so the host confirms it first.
function ConfirmEnd({ t, onEnd, onCancel }: { t: Strings; onEnd: () => void; onCancel: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (ref.current && !ref.current.open) ref.current.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      className="confirm"
      aria-labelledby="end-title"
      onCancel={(e) => {
        e.preventDefault(); // Escape: closed by unmounting, so React and the dialog agree
        onCancel();
      }}
      onClick={(e) => e.target === e.currentTarget && onCancel()} // a tap outside the box
    >
      <div>
        <h2 id="end-title">{t.endTitle}</h2>
        <p>{t.endText}</p>
        <div className="stack">
          <button onClick={onEnd}>{t.endGame}</button>
          <button className="ghost" onClick={onCancel}>
            {t.keepPlaying}
          </button>
        </div>
      </div>
    </dialog>
  );
}

// Until the game is on screen: connecting, creating or joining it, or a free game server waking up.
// Three cards fan out and gather again, like the deck on the start screen.
function Loader({ text }: { text: string }) {
  return (
    <div className="loader" role="status">
      <div className="shuffle" aria-hidden="true">
        <i />
        <i>
          <Mask />
        </i>
        <i />
      </div>
      <p>{text}</p>
    </div>
  );
}

function Spinner() {
  return <span className="spin" aria-hidden="true" />;
}

function Invite({ t, code }: { t: Strings; code: string }) {
  const { origin, host } = window.location; // the address the site is open on, custom domains included
  return (
    <div className="codebox">
      <p className="small">{t.gameCode}</p>
      <div className="code">{code}</div>
      <QrCode value={`${origin}/?join=${code}`} label={t.scanToJoin} />
      <p className="small">{t.scanOrEnter(host)}</p>
    </div>
  );
}

// One dot per player in the room; the filled ones are online.
function Dots({ total, filled }: { total: number; filled: number }) {
  return (
    <div className="dots" aria-hidden="true">
      {Array.from({ length: total }, (_, i) => (
        <i key={i} className={i < filled ? "on" : ""} />
      ))}
    </div>
  );
}

// A game server from before With hint was removed may still report mode 1: show it as Classic.
const modeName = (t: Strings, mode: number) => (t.modes[mode as Mode] ?? t.modes[0])[0];

function CardFront({ t, lang, card, mode }: { t: Strings; lang: Lang; card: Card; mode: Mode }) {
  if (card.impostor) {
    return (
      <>
        <Mask className="mask" />
        <span className="big">{t.impostor}</span>
        <span className="tip">{t.impostorTip}</span>
      </>
    );
  }
  return (
    <>
      <small>{t.yourWord}</small>
      <span className="big">{wordText(card.word, lang)}</span>
      <span className="tip">{mode === 2 ? t.undercoverTip : t.describeTip}</span>
    </>
  );
}
