import { defineConfig, devices } from "@playwright/test";

// Browser tests play real games against a production build (npm run build && npm start).
// To check a live deploy instead: E2E_BASE_URL=https://your-game.onrender.com npm run test:e2e
const external = process.env.E2E_BASE_URL;
const PORT = 3123;

export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  retries: process.env.CI ? 1 : 0,
  workers: 1, // tests share one game server
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    ...devices["Pixel 7"],
    baseURL: external ?? `http://localhost:${PORT}`,
    trace: "retain-on-failure",
  },
  webServer: external
    ? undefined
    : {
        command: "npm run build && npm start",
        url: `http://localhost:${PORT}/healthz`,
        env: { PORT: String(PORT) },
        reuseExistingServer: !process.env.CI,
        timeout: 180_000,
      },
});
