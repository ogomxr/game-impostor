"use client";

// "What does my role do?": a player's role, its team, what it does at night and by day, and when it
// wins, with the animated rules (WolvesShow.tsx) of the role, or of who wins, a tap away. The role's
// name is hidden among other letters, as on the card.

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Lang } from "@/lib/i18n";
import { rulesStrings } from "@/lib/i18n-rules";
import { wolvesStrings } from "@/lib/i18n-wolves";
import type { Mayor, Role } from "@/lib/wolves";
import { WolvesShow } from "./WolvesShow";
import { RoleArt } from "./RoleArt";

type Props = {
  lang: Lang;
  role: Role;
  name: ReactNode; // the role's name, disguised
  mayor: Mayor;
  roles?: readonly Role[]; // the game's roles
  onClose: () => void;
};

export function RoleRules({ lang, role, name, mayor, roles, onClose }: Props) {
  const rr = rulesStrings(lang);
  const tt = wolvesStrings(lang);
  const ref = useRef<HTMLDialogElement>(null);
  const [watch, setWatch] = useState<Role | "win" | null>(null);
  useEffect(() => {
    if (ref.current && !ref.current.open) ref.current.showModal();
  }, []);
  const rules = rr.rules[role];
  const wolfSide = role === "wolf" || role === "traitor";
  return (
    <>
      <dialog
        ref={ref}
        className="confirm rules"
        aria-label={rr.myRole}
        onCancel={(e) => {
          e.preventDefault(); // Escape: closed by unmounting, so React and the dialog agree
          onClose();
        }}
        onClick={(e) => e.target === e.currentTarget && onClose()} // a tap outside the box
      >
        <div>
          <RoleArt role={role} className="roleArt" />
          <small>{tt.youAre}</small>
          {name}
          <p className="team">{role === "traitor" ? rr.team.traitor : wolfSide ? rr.team.wolves : rr.team.village}</p>
          <h4>{rr.heads.night}</h4>
          <ul>
            {rules.night.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
          <h4>{rr.heads.day}</h4>
          <ul>
            {rules.day.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
          <p className="winLine">
            <b>{rr.heads.win}</b> {wolfSide ? rr.winWolves : rr.winVillage}
          </p>
          <div className="stack">
            <button onClick={() => setWatch(role)}>{rr.watchRole}</button>
            <button className="ghost" onClick={() => setWatch("win")}>
              {rr.chapters.win}
            </button>
            <button className="link" onClick={onClose}>
              {rr.close}
            </button>
          </div>
        </div>
      </dialog>
      {/* quiet: the room would hear this player's role */}
      {watch && <WolvesShow lang={lang} mayor={mayor} roles={roles} start={watch} quiet onClose={() => setWatch(null)} />}
    </>
  );
}
