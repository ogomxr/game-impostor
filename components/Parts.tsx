"use client";

// Pieces both games' screens use. Rendered only in the browser, so window can be read directly.

import { useEffect, useId, useRef } from "react";
import type { Strings } from "@/lib/i18n";
import { gamePath } from "@/lib/address";
import type { GameKind } from "@/lib/protocol";
import { QrCode } from "./QrCode";
import { Mask } from "./SecretCard";

// Ending the game sends every phone back to the start, so the host confirms it first.
export function ConfirmEnd({ t, onEnd, onCancel }: { t: Strings; onEnd: () => void; onCancel: () => void }) {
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
// Three cards fan out and gather again.
export function Loader({ text }: { text: string }) {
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

export function Spinner() {
  return <span className="spin" aria-hidden="true" />;
}

export function Invite({ t, code, kind }: { t: Strings; code: string; kind: GameKind }) {
  const { origin, host } = window.location; // the address the site is open on, custom domains included
  return (
    <div className="codebox">
      <p className="small">{t.gameCode}</p>
      <div className="code">{code}</div>
      <QrCode value={origin + gamePath(code, kind)} label={t.scanToJoin} />
      <p className="small">{t.scanOrEnter(host)}</p>
    </div>
  );
}

// The night's mark: a crescent moon.
export function Moon({ className }: { className?: string }) {
  const id = useId();
  return (
    <svg className={className} viewBox="0 0 64 64" aria-hidden="true">
      <mask id={id}>
        <rect width="64" height="64" fill="#fff" />
        <circle cx="42" cy="24" r="19" fill="#000" />
      </mask>
      <circle cx="30" cy="34" r="24" fill="currentColor" mask={`url(#${id})`} />
      <path fill="currentColor" d="M50 6l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" />
    </svg>
  );
}
