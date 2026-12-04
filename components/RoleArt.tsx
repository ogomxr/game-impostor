// Wolves' cards. Every card looks the same from a step away, whatever the role: the same colours, the
// same layout, and a role name as long as any other. Up close, its owner sees the role easily:
//   RoleArt   a line drawing of the role, drawn faintly behind the card's text
//   Disguise  the role's name among faint letters of no meaning, always the same number of letters

import type { CSSProperties, ReactNode } from "react";
import type { Role } from "@/lib/wolves";

// Drawn on a 100×100 grid with lines only, about equally heavy, so none stands out from afar.
const DRAWINGS: Record<Role, ReactNode> = {
  // a wolf's head, from the front
  wolf: (
    <>
      <path d="M22 14 L38 34 L50 31 L62 34 L78 14 L77 44 L88 56 L68 70 L58 88 L50 90 L42 88 L32 70 L12 56 L23 44 Z" />
      <path d="M35 50 L44 54 M65 50 L56 54 M40 68 L50 74 L60 68" />
      <path d="M45 81 L55 81 L50 86 Z" />
    </>
  ),
  // an eye that sees
  seer: (
    <>
      <path d="M8 52 C24 28 76 28 92 52 C76 76 24 76 8 52 Z" />
      <circle cx="50" cy="52" r="13" />
      <circle cx="50" cy="52" r="4" fill="currentColor" />
      <path d="M50 12 V22 M24 18 L30 27 M76 18 L70 27" />
    </>
  ),
  // a cross in a circle
  doctor: (
    <>
      <circle cx="50" cy="50" r="38" />
      <path d="M42 26 H58 V42 H74 V58 H58 V74 H42 V58 H26 V42 H42 Z" />
    </>
  ),
  // a potion
  witch: (
    <>
      <path d="M40 12 H60" />
      <path d="M44 12 V34 C28 39 20 52 22 66 C24 82 37 90 50 90 C63 90 76 82 78 66 C80 52 72 39 56 34 V12" />
      <path d="M25 60 C38 54 62 66 75 60" />
      <circle cx="43" cy="73" r="3" />
      <circle cx="57" cy="78" r="2" />
      <circle cx="59" cy="67" r="2.5" />
    </>
  ),
  // a hunting rifle
  hunter: (
    <g transform="rotate(-32 50 50)">
      <path d="M96 45 H40 L12 51 L8 63 L18 65 L42 55 H62 V49 H96 Z" />
      <path d="M48 55 C48 62 55 62 56 55" />
      <path d="M90 45 V41" />
    </g>
  ),
  // a paw print
  traitor: (
    <>
      <path d="M50 52 C36 52 26 66 28 76 C30 86 42 84 50 82 C58 84 70 86 72 76 C74 66 64 52 50 52 Z" />
      <ellipse cx="26" cy="44" rx="7" ry="10" transform="rotate(-20 26 44)" />
      <ellipse cx="42" cy="29" rx="7" ry="10" transform="rotate(-8 42 29)" />
      <ellipse cx="58" cy="29" rx="7" ry="10" transform="rotate(8 58 29)" />
      <ellipse cx="74" cy="44" rx="7" ry="10" transform="rotate(20 74 44)" />
    </>
  ),
  // a ger
  villager: (
    <>
      <path d="M10 58 C24 40 38 34 50 32 C62 34 76 40 90 58" />
      <path d="M10 58 V86 H90 V58" />
      <path d="M42 33 L44 25 H56 L58 33" />
      <path d="M42 86 V66 H58 V86" />
      <path d="M10 70 H42 M58 70 H90" />
    </>
  ),
};

export function RoleArt({ role, className, bold = false }: { role: Role; className?: string; bold?: boolean }) {
  return (
    <svg
      className={className}
      viewBox="0 0 100 100"
      fill="none"
      stroke="currentColor"
      strokeWidth={bold ? 7 : 3.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {DRAWINGS[role]}
    </svg>
  );
}

// The same drawing inside another picture (the animated rules, WolvesShow.tsx): `size` units wide,
// centred on (x, y).
export function RoleGlyph({ role, x = 0, y = 0, size }: { role: Role; x?: number; y?: number; size: number }) {
  return (
    <g
      transform={`translate(${x - size / 2} ${y - size / 2}) scale(${size / 100})`}
      fill="none"
      stroke="currentColor"
      strokeWidth={9}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {DRAWINGS[role]}
    </g>
  );
}

const ALPHABETS = { en: "ABCDEFGHIJKLMNOPQRSTUVWXYZ", mn: "АБВГДЕЁЖЗИЙКЛМНОӨПРСТУҮФХЦЧШЫЭЮЯ" };

// `word` written in capitals somewhere among `length` letters: the others are random letters, drawn
// faintly. `seed` keeps the same letters for the same card.
export function Disguise({ word, length, seed, lang }: { word: string; length: number; seed: string; lang: keyof typeof ALPHABETS }) {
  const letters = [...word.toUpperCase()];
  const alphabet = [...ALPHABETS[lang]];
  const random = seeded(seed);
  const start = Math.floor(random() * (Math.max(length, letters.length) - letters.length + 1));
  const cells = Array.from({ length: Math.max(length, letters.length) }, (_, i) => {
    const c = letters[i - start];
    return c && c !== " " ? { c, word: true } : { c: alphabet[Math.floor(random() * alphabet.length)], word: false };
  });
  return (
    <span className="disguise" role="img" aria-label={word} style={{ "--n": cells.length } as CSSProperties}>
      {cells.map((x, i) => (
        <span key={i} className={x.word ? "w" : undefined} aria-hidden="true">
          {x.c}
        </span>
      ))}
    </span>
  );
}

// Random numbers from 0 to 1 that are always the same for the same seed.
function seeded(seed: string) {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.codePointAt(0)!, 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
