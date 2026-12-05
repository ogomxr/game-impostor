"use client";

// The pieces of a game's settings page (Game.tsx): each setting under its name, with an (i) that
// opens what it means; choices shown as pictures, with a tick on the one chosen; and the back arrow
// in the top bar. Short words on screen; the explanations wait behind the (i).

import { useId, useState, type ReactNode } from "react";

// A setting: its name, an (i) that shows or hides what it means, and its choices.
export function Field({ label, info, infoLabel, children }: { label: string; info?: ReactNode; infoLabel: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className="field" role="group" aria-labelledby={`${id}-name`}>
      <div className="fieldHead">
        <h3 id={`${id}-name`}>{label}</h3>
        {info && (
          <button className="info" aria-label={`${label}: ${infoLabel}`} aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="12" cy="12" r="9.5" />
              <path d="M12 11v6M12 7.6v.01" />
            </svg>
          </button>
        )}
      </div>
      {info && (
        <div className="infoBox" id={id} hidden={!open}>
          {info}
        </div>
      )}
      {children}
    </div>
  );
}

// The round mark in a choice's corner: a tick when it's chosen. `add`: a plus when it isn't, for
// choices that are switched on and off, such as a game's roles.
export function Tick({ on, add = false }: { on: boolean; add?: boolean }) {
  return (
    <span className={"tick" + (on ? " on" : "")} aria-hidden="true">
      <svg viewBox="0 0 24 24">{on ? <path d="M6.5 12.5l3.5 3.5 7.5-8" /> : add && <path d="M12 7v10M7 12h10" />}</svg>
    </span>
  );
}

// One of a few choices, as a card with a picture: its name, and a few words on what it means.
export function Option({ pressed, name, line, art, onClick }: { pressed: boolean; name: string; line: string; art: ReactNode; onClick: () => void }) {
  const id = useId();
  return (
    <button className="option" aria-pressed={pressed} aria-label={name} aria-describedby={id} onClick={onClick}>
      <span className="optArt">{art}</span>
      <b>{name}</b>
      <small id={id}>{line}</small>
      <Tick on={pressed} />
    </button>
  );
}

// ---- Pictures for the choices, drawn like the roles (RoleArt.tsx): lines, in the text's colour.

function Drawing({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 100 100" fill="none" stroke="currentColor" strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}

// Werewolf's mayor. The app: a phone that runs the night and calls the roles aloud. Me: the host,
// crowned, reading the calls out.
export function MayorArt({ mayor }: { mayor: "app" | "host" }) {
  return mayor === "app" ? (
    <Drawing>
      <rect x="24" y="12" width="36" height="70" rx="8" />
      <path d="M37 72h10" />
      <path d="M46 30a10 10 0 1 0 6 17a8 8 0 0 1 -6 -17z" />
      <path d="M69 37q7 9 0 18M77 29q14 17 0 34" />
    </Drawing>
  ) : (
    <Drawing>
      <path d="M30 26V14l7 6 8-10 8 10 7-6v12z" />
      <circle cx="45" cy="40" r="12" />
      <path d="M20 88c0-18 10-28 25-28s25 10 25 28" />
      <path d="M66 36q5 5 0 10M74 30q11 11 0 22" />
    </Drawing>
  );
}

// Impostor's modes. Classic: the impostor's card has no word. Undercover: two cards with words
// that are almost the same.
export function ModeArt({ mode }: { mode: 0 | 2 }) {
  return mode === 0 ? (
    <Drawing>
      <rect x="27" y="12" width="46" height="72" rx="9" />
      <path d="M41 39q0-10 9-10t9 9q0 6-9 9v6" />
      <path d="M50 66v.01" />
    </Drawing>
  ) : (
    <Drawing>
      <g transform="rotate(-9 34 50)">
        <rect x="14" y="18" width="38" height="62" rx="8" />
        <path d="M24 44h18M24 54h12" />
      </g>
      <g transform="rotate(9 66 50)">
        <rect x="48" y="18" width="38" height="62" rx="8" />
        <path d="M58 44h18M58 54h14" />
      </g>
    </Drawing>
  );
}

// The back arrow, in the top bar.
export function BackArrow() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M15 5l-7 7 7 7" />
    </svg>
  );
}
