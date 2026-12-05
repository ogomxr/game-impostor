"use client";

// Werewolf's roles, each with its drawing, its team and what it does. Two uses:
//   full   Werewolf's page, "All roles" tab: every role, what it does at night and by day, its
//          animated rules a tap away (`onWatch`), and when each side wins.
//   short  by day in a game (WolvesScreen.tsx), and in How to play's Read tab (WolvesShow.tsx): the
//          roles that game has, how many of each, and one line on what each does. Nothing in it is
//          secret: the game's roles are on everyone's screen already.

import type { Lang } from "@/lib/i18n";
import { rulesStrings } from "@/lib/i18n-rules";
import { wolvesStrings } from "@/lib/i18n-wolves";
import type { Cast, Role } from "@/lib/wolves";
import { RoleArt } from "./RoleArt";

type Props = {
  lang: Lang;
  roles: readonly Role[];
  counts?: Cast; // how many of each role the game has
  full?: boolean;
  onWatch?: (role: Role) => void; // full: opens the role's animated rules
};

const side = (role: Role) => (role === "wolf" || role === "traitor" ? "wolves" : "village");

export function RoleList({ lang, roles, counts, full = false, onWatch }: Props) {
  const tt = wolvesStrings(lang);
  const rr = rulesStrings(lang);
  return (
    <>
      <ul className={"roleList" + (full ? "" : " short")}>
        {roles.map((role) => (
          <li key={role} className="roleItem">
            <div className="roleHead">
              <span className="art">
                <RoleArt role={role} bold />
              </span>
              <span>
                <b>
                  {tt.role[role][0]}
                  {counts && counts[role] > 1 && <span className="count"> ×{counts[role]}</span>}
                </b>
                <small className={"team " + side(role)}>{rr.team[role === "traitor" ? "traitor" : side(role)]}</small>
              </span>
            </div>
            <p>{tt.role[role][1]}</p>
            {full && (
              <>
                <h4>{rr.heads.night}</h4>
                <ul>
                  {rr.rules[role].night.map((x) => (
                    <li key={x}>{x}</li>
                  ))}
                </ul>
                <h4>{rr.heads.day}</h4>
                <ul>
                  {rr.rules[role].day.map((x) => (
                    <li key={x}>{x}</li>
                  ))}
                </ul>
                {onWatch && (
                  <button className="link watchRole" onClick={() => onWatch(role)}>
                    {rr.watchRole}
                  </button>
                )}
              </>
            )}
          </li>
        ))}
      </ul>
      {full && <WinLines lang={lang} />}
    </>
  );
}

// When each side wins.
export function WinLines({ lang }: { lang: Lang }) {
  const tt = wolvesStrings(lang);
  const rr = rulesStrings(lang);
  return (
    <div className="winLines">
      <p>
        <b>{tt.winsWhen.village}</b> {rr.winVillage}
      </p>
      <p>
        <b>{tt.winsWhen.wolves}</b> {rr.winWolves}
      </p>
    </div>
  );
}
