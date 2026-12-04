// Where the game runs in production. The pages are on Vercel. The game server (backend/) is its own
// Vercel project, "ominigames-server", whose name gives its address. test/config.test.ts checks that
// this file and backend/ agree.
import { GAME_VERSION } from "./protocol";

export const SITE_URL = "https://ominigames.vercel.app";
export const GAME_SERVER_URL = "https://ominigames-server.vercel.app";
// During development the game server (npm run dev starts it) is on this port of the same computer.
export const DEV_SERVER_PORT = 8787;

// The game server address that next.config.ts builds into the pages:
//   on Vercel (VERCEL=1): GAME_SERVER_URL
//   elsewhere (npm run dev, npm start): ":8787", that port on whatever address the pages came from,
//   so phones on the same Wi-Fi reach it too
// NEXT_PUBLIC_GAME_SERVER_URL overrides both, e.g. to try another server.
// A bad address throws, which stops the build: a site that can't reach a game server never goes live.
export function gameServerFor(env: Record<string, string | undefined>): string {
  const given = env.NEXT_PUBLIC_GAME_SERVER_URL?.trim();
  const url = (given || (env.VERCEL ? GAME_SERVER_URL : `:${DEV_SERVER_PORT}`)).replace(/\/+$/, "");
  if (!/^(https?:\/\/[^/\s]+|:\d{1,5})$/.test(url))
    throw new Error(`NEXT_PUBLIC_GAME_SERVER_URL should look like ${GAME_SERVER_URL}, not "${given}"`);
  if (env.VERCEL && !url.startsWith("https://"))
    throw new Error(`The game server must use https on Vercel, or phones can't connect: "${url}"`);
  return url;
}

// Production builds of the pages (Vercel, VERCEL_ENV=production) wait until the game server is
// running and plays this version of the game, for up to `waitMs`, and fail if it doesn't: Vercel then
// keeps the live site as it was, rather than pages no game server can play. The game server is
// deployed by the same push, so it usually is there within a few minutes.
export async function waitForGameServer(env: Record<string, string | undefined>, url: string, waitMs = 10 * 60_000) {
  if (env.VERCEL_ENV !== "production" || env.SKIP_GAME_SERVER_CHECK) return;
  const until = Date.now() + waitMs;
  let why = "";
  for (;;) {
    try {
      const health = await fetch(`${url}/healthz`, { signal: AbortSignal.timeout(15_000) });
      const running = (await (await fetch(`${url}/version`, { signal: AbortSignal.timeout(15_000) })).json()) as { version?: number };
      if (health.ok && Number(running.version) >= GAME_VERSION) return;
      why = health.ok ? `it plays version ${running.version}, and these pages need ${GAME_VERSION}` : `${url}/healthz says ${health.status}: ${await health.text()}`;
    } catch (e) {
      why = `it doesn't answer (${e instanceof Error ? e.message : e})`;
    }
    if (Date.now() > until)
      throw new Error(`The game server at ${url} isn't ready: ${why}. Deploy it first; the live site stays as it is meanwhile.`);
    console.log(`Waiting for the game server at ${url}: ${why}`);
    await new Promise((r) => setTimeout(r, 15_000));
  }
}
