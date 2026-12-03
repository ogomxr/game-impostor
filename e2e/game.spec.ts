// Real browsers playing real games. Each "phone" is its own browser context (own storage, own socket).

import { devices, expect, test as base, type BrowserContext, type Page } from "@playwright/test";

type Phones = { open(path?: string, size?: { width: number; height: number }): Promise<Page>; errors: string[] };

// `phones` opens phones that record page errors (tests check there were none) and closes them after
// the test, so their connections don't linger into the next one.
const test = base.extend<{ phones: Phones }>({
  phones: async ({ browser, baseURL }, use) => {
    const errors: string[] = [];
    const contexts: BrowserContext[] = [];
    await use({
      errors,
      async open(path = "/", size) {
        const name = `phone ${contexts.length + 1}`;
        const context = await browser.newContext({ ...devices["Pixel 7"], ...(size && { viewport: size }), baseURL });
        contexts.push(context);
        const page = await context.newPage();
        page.on("pageerror", (e) => errors.push(`${name}: ${e.message}`));
        page.on("console", (m) => m.type() === "error" && errors.push(`${name} console: ${m.text()}`));
        await page.goto(path);
        return page;
      },
    });
    for (const context of contexts) await context.close();
  },
});

async function createGame(host: Page) {
  await host.getByRole("button", { name: "Start a game" }).click();
  await host.getByRole("button", { name: "Create game" }).click();
  const code = host.locator(".codebox .code");
  await expect(code).toHaveText(/^[2-9A-HJ-NP-Z]{4}$/);
  return (await code.textContent())!;
}

// A dealt game: the host plus friends who joined through the QR link.
async function dealtGame(p: Phones, friends: number, size?: { width: number; height: number }) {
  const host = await p.open("/", size);
  const code = await createGame(host);
  const others = [];
  for (let i = 0; i < friends; i++) others.push(await p.open(`/?join=${code}`, size));
  await expect(host.locator(".joined .count")).toHaveText(String(friends + 1));
  await host.getByRole("button", { name: "Deal the cards" }).click();
  const all = [host, ...others];
  for (const page of all) await expect(page.getByText("Round 1")).toBeVisible();
  return all;
}

const serverURL = () => test.info().config.metadata.serverURL as string;
// Pages and game server on different addresses, like Vercel + Render.
const separateServer = () => new URL(serverURL()).origin !== new URL(test.info().project.use.baseURL!).origin;

// The first two tests say what's wrong when the live game doesn't connect. They are separate, so one
// run reports both a server that is down and pages built for the wrong address.
test("the pages connect to the game server address built into them", async ({ page }) => {
  const server = new URL(serverURL()).host;
  const socket = page.waitForEvent("websocket", { predicate: (ws) => ws.url().includes("/socket.io/") });
  await page.goto("/?join=ZZZZ"); // a join link opens the game connection straight away
  const used = new URL((await socket).url()).host;
  expect(used, `the pages connect to ${used}: they were built for another game server address`).toBe(server);
});

test("the game server is running and accepts this site", async ({ request, baseURL }) => {
  test.setTimeout(180_000); // a free Render server that was asleep takes up to a minute to answer
  const server = serverURL();
  const health = await request.get(`${server}/healthz`, { timeout: 150_000 });
  expect(health.status(), `${server}/healthz should be answered by server.ts. A 404 means no game server runs there (only Next.js, as on Vercel, or no Render service)`).toBe(200);
  // The site's pages connect from their own origin: the server must accept it.
  const origin = new URL(baseURL!).origin;
  const handshake = await request.get(`${server}/socket.io/?EIO=4&transport=polling`, { headers: { origin } });
  expect(handshake.status(), `the game server refused pages from ${origin}: check ALLOWED_ORIGINS`).toBe(200);
  expect(await handshake.text()).toMatch(/^0\{"sid"/);
  if (separateServer()) expect(handshake.headers()["access-control-allow-origin"]).toBe(origin);
});

test("a full game: friends join by QR link and by code, and rounds stay in sync", async ({ phones: p }) => {
  const host = await p.open();
  const code = await createGame(host);
  await expect(host.getByRole("button", { name: "Deal the cards" })).toBeDisabled();

  const byLink = await p.open(`/?join=${code}`);
  const byCode = await p.open();
  await byCode.getByRole("button", { name: "Join with a code" }).click();
  await byCode.getByLabel("Game code").fill(code.toLowerCase());
  await byCode.getByRole("button", { name: "Join", exact: true }).click();
  const third = await p.open(`/?join=${code}`);
  const all = [host, byLink, byCode, third];

  await expect(host.locator(".joined .count")).toHaveText("4");
  await expect(byLink.getByText("Waiting for the host to deal")).toBeVisible();
  await host.getByRole("button", { name: "Deal the cards" }).click();
  for (const page of all) await expect(page.getByText("Round 1")).toBeVisible();

  let starters = 0;
  for (const page of all) starters += await page.getByText("You go first").count();
  expect(starters, "exactly one phone goes first").toBe(1);

  await byCode.getByRole("button", { name: "Tap to see your card" }).click();
  await expect(byCode.locator(".front")).toContainText(/Your word|Impostor/);

  // Nobody moves on until the last person taps Next round.
  for (const page of [host, byLink, byCode]) await page.getByRole("button", { name: "Next round" }).click();
  await expect(third.getByText("3 of 4 ready")).toBeVisible();
  await expect(host.getByText("Waiting for 1 more")).toBeVisible();
  for (const page of all) await expect(page.getByText("Round 1")).toBeVisible();
  await third.getByRole("button", { name: "Next round" }).click();
  for (const page of all) await expect(page.getByText("Round 2")).toBeVisible();

  expect(p.errors).toEqual([]);
});

test("reloading the page rejoins with the same card", async ({ phones: p }) => {
  const [, phone] = await dealtGame(p, 2);
  await phone.getByRole("button", { name: "Tap to see your card" }).click();
  const card = (await phone.locator(".front").textContent())!;
  await phone.reload();
  await expect(phone.getByText("Round 1")).toBeVisible();
  await phone.getByRole("button", { name: "Tap to see your card" }).click();
  await expect(phone.locator(".front")).toHaveText(card);
  expect(p.errors).toEqual([]);
});

test("a phone that taps Leave is out of the game, so nobody waits for it", async ({ phones: p }) => {
  const [host, a, b, leaver] = await dealtGame(p, 3);
  await leaver.getByRole("button", { name: "Leave" }).click();
  await expect(leaver.getByRole("button", { name: "Start a game" })).toBeVisible();
  // Kept as an offline player instead, it would hold up every round.
  for (const page of [host, a, b]) await page.getByRole("button", { name: "Next round" }).click();
  for (const page of [host, a, b]) await expect(page.getByText("Round 2")).toBeVisible();
  await expect(host.locator(".pill.live")).toHaveText("3 online");
  expect(p.errors).toEqual([]);
});

test("coming back to a game that has ended says so, on the start screen", async ({ phones: p }) => {
  const page = await p.open();
  // As after the game server restarted: this tab's game no longer exists.
  await page.evaluate(() => sessionStorage.setItem("impostor-room", "ZZZZ"));
  await page.reload();
  await expect(page.locator(".err")).toHaveText("That game has ended. Start a new one or join another.");
  await page.getByRole("button", { name: "Start a game" }).click();
  await expect(page.locator(".err")).toHaveCount(0);
  expect(p.errors).toEqual([]);
});

test("Next round is on screen without scrolling on a small phone", async ({ phones: p }) => {
  const small = { width: 375, height: 560 }; // about an iPhone SE in Safari
  const all = await dealtGame(p, 2, small);
  for (const page of all) {
    const box = await page.getByRole("button", { name: "Next round" }).boundingBox();
    expect(box && box.y + box.height).toBeLessThanOrEqual(small.height);
  }
  expect(p.errors).toEqual([]);
});

test("languages: only English and Mongolian, and the choice is remembered", async ({ phones: p }) => {
  const page = await p.open();
  const langs = page.getByRole("group", { name: "Language" }).getByRole("button");
  await expect(langs).toHaveText(["EN", "МН"]);
  await langs.nth(1).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Тагнуул");
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Тагнуул");
  expect(p.errors).toEqual([]);
});

test("a wrong code shows an error", async ({ phones: p }) => {
  const page = await p.open();
  await page.getByRole("button", { name: "Join with a code" }).click();
  await page.getByLabel("Game code").fill("AB");
  await page.getByRole("button", { name: "Join", exact: true }).click();
  await expect(page.locator(".err")).toHaveText("That code doesn't look right.");
  await page.getByLabel("Game code").fill("ZZZZ");
  await page.getByRole("button", { name: "Join", exact: true }).click();
  await expect(page.locator(".err")).toHaveText("No game with that code is running.");
  expect(p.errors).toEqual([]);
});

test("says so when the game server can't be reached", async ({ phones: p }) => {
  const page = await p.open();
  await page.clock.install(); // time runs as usual, but the test can skip ahead
  // A server that never answers: the socket connects to nothing, and HTTP fallback requests fail.
  await page.routeWebSocket(/socket\.io/, () => {});
  await page.route(/socket\.io/, (route) => route.abort());
  await page.reload(); // WebSocket routing and the clock apply from the next page load
  await page.getByRole("button", { name: "Start a game" }).click();
  await page.getByRole("button", { name: "Create game" }).click();
  if (separateServer()) {
    // A separate free server may be asleep: for up to 90 s it is "starting", then it is "down".
    await expect(page.getByText("Starting the game server")).toBeVisible({ timeout: 15_000 });
    await page.clock.fastForward("01:40");
  }
  await expect(page.getByText("Can't reach the game server")).toBeVisible({ timeout: 15_000 });
  // The blocked requests log browser errors here on purpose, so page errors are not checked.
});
