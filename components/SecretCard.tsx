"use client";

import { useState, type ReactNode } from "react";

export function Mask({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 100 60" aria-hidden="true">
      <path
        fill="currentColor"
        fillRule="evenodd"
        d="M6 22C6 10 26 6 50 15C74 6 94 10 94 22C94 42 76 52 62 43C56 39 44 39 38 43C24 52 6 42 6 22ZM22 26C22 33 34 35 40 28C38 22 26 19 22 26ZM78 26C78 33 66 35 60 28C62 22 74 19 78 26Z"
      />
    </svg>
  );
}

type Props = {
  backLabel: string;
  impostor: boolean;
  children: ReactNode;
};

// Face down until tapped. Give each new card a new key, so it mounts face down rather than showing
// the new word for a moment before turning over.
export function SecretCard({ backLabel, impostor, children }: Props) {
  const [flipped, setFlipped] = useState(false);
  return (
    <div className="scene">
      <button type="button" className={"card" + (flipped ? " on" : "")} onClick={() => setFlipped((f) => !f)} aria-pressed={flipped}>
        <span className="face back">
          <svg aria-hidden="true">
            <defs>
              <pattern id="qmarks" width="34" height="34" patternUnits="userSpaceOnUse">
                <text x="7" y="26" fontSize="24" fontWeight="800" fill="#cf3a2b" opacity=".55">
                  ?
                </text>
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill="url(#qmarks)" />
          </svg>
          <span className="backLabel">{backLabel}</span>
        </span>
        <span className={"face front" + (impostor ? " imp" : "")} aria-hidden={!flipped}>
          {children}
        </span>
      </button>
    </div>
  );
}
