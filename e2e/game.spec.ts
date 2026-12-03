// Real browsers playing real games. Each "phone" is its own browser context (own storage, own socket).

import { devices, expect, test, type Browser, type Page } from "@playwright/test";

type Phones = { open(path?: string, size?: { width: number; height: number }): Promise<Page>; errors: string[] };

// Phones that record page errors; every test checks there were none.
function phones(browser: Browser): Phones {
  const errors: string[] = [];
  let n = 0;
  return {
    errors,
    async open(path = "/", size) {
      const name = `phone ${++n}`;
      const context = await browser.newContext({
        ...devices["Pixel 7"],
        ...(size && { viewport: size }),
        baseURL: test.info().project.use.baseURL,
      });
      const page = await context.newPage();
      page.on("pageerror", (e) => errors.push(`${name}: ${e.message}`));
      page.on("console", (m) => m.type() === "error" && errors.push(`${name} console: ${m.text()}`));
      await page.goto(path);
      return page;
    },
  };
}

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

test("the game server is running and accepts this site", async ({ request, baseURL }) => {
  const server = test.info().config.metadata.serverURL as string;
  const health = await request.get(`${server}/healthz`);
  expect(health.status(), `${server}/healthz should be answered by server.ts. A 404 means only Next.js is running there (e.g. Vercel)`).toBe(200);
  // The site's pages connect from their own origin: the server must accept it.
  const origin = new URL(baseURL!).origin;
  const handshake = await request.get(`${server}/socket.io/?EIO=4&transport=polling`, { headers: { origin } });
  expect(handshake.status(), `the game server refused pages from ${origin}: check ALLOWED_ORIGINS`).toBe(200);
  expect(await handshake.text()).toMatch(/^0\{"sid"/);
  if (new URL(server).origin !== origin) expect(handshake.headers()["access-control-allow-origin"]).toBe(origin);
});

test("a full game: friends join by QR link and by code, and rounds stay in sync", async ({ browser }) => {
  const p = phones(browser);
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

test("reloading the page rejoins with the same card", async ({ browser }) => {
  const p = phones(browser);
  const [, phone] = await dealtGame(p, 2);
  await phone.getByRole("button", { name: "Tap to see your card" }).click();
  const card = (await phone.locator(".front").textContent())!;
  await phone.reload();
  await expect(phone.getByText("Round 1")).toBeVisible();
  await phone.getByRole("button", { name: "Tap to see your card" }).click();
  await expect(phone.locator(".front")).toHaveText(card);
  expect(p.errors).toEqual([]);
});

test("Next round is on screen without scrolling on a small phone", async ({ browser }) => {
  const p = phones(browser);
  const small = { width: 375, height: 560 }; // about an iPhone SE in Safari
  const all = await dealtGame(p, 2, small);
  for (const page of all) {
    const box = await page.getByRole("button", { name: "Next round" }).boundingBox();
    expect(box && box.y + box.height).toBeLessThanOrEqual(small.height);
  }
  expect(p.errors).toEqual([]);
});

test("languages: only English and Mongolian, and the choice is remembered", async ({ browser }) => {
  const p = phones(browser);
  const page = await p.open();
  const langs = page.getByRole("group", { name: "Language" }).getByRole("button");
  await expect(langs).toHaveText(["EN", "МН"]);
  await langs.nth(1).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Тагнуул");
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Тагнуул");
  expect(p.errors).toEqual([]);
});

test("a wrong code shows an error", async ({ browser }) => {
  const p = phones(browser);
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

test("says so when the game server can't be reached", async ({ browser }) => {
  const p = phones(browser);
  const page = await p.open();
  // A server that never answers: the socket connects to nothing, and HTTP fallback requests fail.
  await page.routeWebSocket(/socket\.io/, () => {});
  await page.route(/socket\.io/, (route) => route.abort());
  await page.reload(); // WebSocket routing applies from the next page load
  await page.getByRole("button", { name: "Start a game" }).click();
  await page.getByRole("button", { name: "Create game" }).click();
  await expect(page.getByText("Can't reach the game server")).toBeVisible({ timeout: 15_000 });
  // The blocked requests log browser errors here on purpose, so page errors are not checked.
});
