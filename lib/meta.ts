// What each page tells browsers, search engines and link previews (app/*/page.tsx). In English: the
// language is chosen on the page itself.

import type { Metadata } from "next";
import { setupPath } from "./address";
import { strings } from "./i18n";
import { wolvesStrings } from "./i18n-wolves";
import type { GameKind } from "./protocol";

const GAMES: Record<GameKind, { title: string; tagline: string }> = {
  impostor: strings("en"),
  wolves: wolvesStrings("en"),
};
const PLAY = "A party game for friends in one room, each on their own phone. Free, no ads. English and Mongolian.";

// A game's own page.
export const setupMeta = (kind: GameKind): Metadata => ({
  title: GAMES[kind].title,
  description: `${GAMES[kind].tagline} ${PLAY}`,
  alternates: { canonical: setupPath(kind) },
});

// A game being played: shared as a link to join it, and gone when the game ends, so not for search.
export const gameMeta = (kind: GameKind | null): Metadata => ({
  title: kind ? `Join the ${GAMES[kind].title} game` : "Join the game",
  description: kind ? GAMES[kind].tagline : PLAY,
  robots: { index: false },
});
