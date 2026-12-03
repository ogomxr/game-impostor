"use client";

// The game itself: connecting, then the lobby, then the rounds. Rendered only in the browser (Game
// shows nothing until it has restored the saved settings), so window can be read directly.

import { useState, type ReactNode } from "react";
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
  const v = room.view;
  const trouble = room.trouble && { offline: t.noInternet, starting: t.starting, down: t.serverDown }[room.trouble];
  const leave = (
    <button className="link" onClick={onLeave}>
      {t.leave}
    </button>
  );

  if (!v) {
    return (
      <>
        <div className="top">
          <span />
          {leave}
        </div>
        <p className="center mute" role="status">
          {trouble || t.connecting}
        </p>
      </>
    );
  }

  const banner = !room.connected && (
    <p className="banner" role="status">
      {trouble || t.reconnecting}
    </p>
  );
  const part = { t, lang, room, v, banner, leave };
  return v.round === 0 ? <Lobby {...part} /> : <Round {...part} />;
}

// People join by scanning the QR code; the host deals once everyone is in.
function Lobby({ t, lang, room, v, banner, leave }: Part) {
  const offline = v.players - v.online;
  const settings = [t.impostorCount(v.impostors), categoryName(v.settings.category, lang, CATEGORIES), t.modes[v.settings.mode][0]];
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
}

function Round({ t, lang, room, v, banner, leave }: Part) {
  const [showInvite, setShowInvite] = useState(false);
  const offline = v.players - v.online;
  const status =
    v.players < MIN_PLAYERS ? t.needThree : v.youReady ? t.waitingFor(v.players - v.ready) : t.readyCount(v.ready, v.players);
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
      <div className="ready" aria-live="polite">
        <Dots total={v.players} filled={v.ready} />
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
        {leave}
      </div>
      {showInvite && <Invite t={t} code={v.code} />}
    </>
  );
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

// One dot per player; filled ones are online (lobby) or ready (during a round).
function Dots({ total, filled }: { total: number; filled: number }) {
  return (
    <div className="dots" aria-hidden="true">
      {Array.from({ length: total }, (_, i) => (
        <i key={i} className={i < filled ? "on" : ""} />
      ))}
    </div>
  );
}

function CardFront({ t, lang, card, mode }: { t: Strings; lang: Lang; card: Card; mode: Mode }) {
  if (card.impostor) {
    return (
      <>
        <Mask className="mask" />
        <span className="big">{t.impostor}</span>
        <span className={card.hint ? "tip hint" : "tip"}>{card.hint ? `${t.hint}: ${wordText(card.hint, lang)}` : t.impostorTip}</span>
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
