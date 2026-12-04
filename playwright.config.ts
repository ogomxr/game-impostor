import { defineConfig, devices } from "@playwright/test";
import { GAME_SERVER_URL, SITE_URL } from "./lib/config";

// Browser tests play real games against a production build.
//   npm run test:e2e         pages and game server on one address (npm start)
//   npm run test:e2e:split   like production: pages served by Next.js alone (as on Vercel) and the
//                            game server on its own address (as on Render), so the server address and
//                            allowed-sites settings are tested too
//   npm run test:live        the live site and game server from lib/config.ts (run after each deploy
//                            by .github/workflows/live.yml)
// Any other deployment: E2E_BASE_URL=https://… E2E_SERVER_URL=https://… npm run test:e2e
const live = process.env.E2E_LIVE === "1";
const external = process.env.E2E_BASE_URL ?? (live ? SITE_URL : undefined);
const split = process.env.E2E_SPLIT === "1";
const PAGES = 3123;
const SERVER = 3124;
const pagesURL = external ?? `http://localhost:${PAGES}`;
const serverURL =
  process.env.E2E_SERVER_URL ?? (live ? GAME_SERVER_URL : external ? external : split ? `http://localhost:${SERVER}` : pagesURL);
const ci = !!process.env.CI;

export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  retries: ci ? 1 : 0,
  workers: 1, // tests share one game server
  reporter: ci ? [["github"], ["html", { open: "never" }]] : "list",
  // deployed: a game server this run didn't start, which may still run an older version than these
  // pages (e2e/game.spec.ts skips what that one can't do yet)
  metadata: { serverURL, deployed: !!(external || process.env.E2E_SERVER_URL) },
  use: {
    ...devices["Pixel 7"],
    baseURL: pagesURL,
    trace: "retain-on-failure",
  },
  webServer: external
    ? undefined
    : split
      ? [
          {
            command: `npm run build && npx next start -p ${PAGES}`,
            url: pagesURL,
            env: { NEXT_PUBLIC_GAME_SERVER_URL: serverURL },
            reuseExistingServer: false,
            timeout: 180_000,
          },
          {
            command: "npm run start:server",
            url: `${serverURL}/healthz`,
            env: { PORT: String(SERVER), ALLOWED_ORIGINS: pagesURL },
            reuseExistingServer: false,
            timeout: 60_000,
          },
        ]
      : {
          command: "npm run build && npm start",
          url: `${pagesURL}/healthz`,
          env: { PORT: String(PAGES), NEXT_PUBLIC_GAME_SERVER_URL: "" },
          reuseExistingServer: !ci,
          timeout: 180_000,
        },
});
