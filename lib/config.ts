// Where the game runs in production. The pages are on Vercel. The game server (server.ts with
// SOCKET_ONLY=1) is on Render, made from render.yaml, and its service name gives its address.
// test/config.test.ts checks that this file, render.yaml and package.json agree.
export const SITE_URL = "https://ominigames.vercel.app";
export const GAME_SERVER_URL = "https://ominigames-impostor.onrender.com";

// The game server address that next.config.ts builds into the pages:
//   on Vercel (VERCEL=1): GAME_SERVER_URL, because Vercel can't run the game server
//   elsewhere (npm run dev, npm start): "", the same address as the pages
// NEXT_PUBLIC_GAME_SERVER_URL overrides both, e.g. to try another server.
// A bad address throws, which stops the build: a site that can't reach a game server never goes live.
export function gameServerFor(env: Record<string, string | undefined>): string {
  const given = env.NEXT_PUBLIC_GAME_SERVER_URL?.trim();
  const url = (given || (env.VERCEL ? GAME_SERVER_URL : "")).replace(/\/+$/, "");
  if (url && !/^https?:\/\/[^/\s]+$/.test(url))
    throw new Error(`NEXT_PUBLIC_GAME_SERVER_URL should look like ${GAME_SERVER_URL}, not "${given}"`);
  if (env.VERCEL && !url.startsWith("https://"))
    throw new Error(`The game server must use https on Vercel, or phones can't connect: "${url}"`);
  return url;
}
