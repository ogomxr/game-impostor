// Real browsers playing real games. Each "phone" is its own browser context (own storage, own socket).

import { devices, expect, test as base, type APIRequestContext, type BrowserContext, type Page, type WebSocket } from "@playwright/test";
import { GAME_VERSION } from "../lib/protocol";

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
  await expect(code).toHaveText(/^[0-9A-Z]{4}$/); // 4 digits, or letters too on game servers before version 3
  return (await code.textContent())!;
}

// A dealt game: the host plus friends who joined through the QR link.
async function dealtGame(p: Phones, friends: number, size?: { width: number; height: number }) {
  const host = await p.open("/", size);
  const code = await createGame(host);
  const others = [];
  for (let i = 0; i < friends; i++) others.push(await p.open(`/${code}`, size));
  await expect(host.locator(".joined .count")).toHaveText(String(friends + 1));
  await host.getByRole("button", { name: "Deal the cards" }).click();
  const all = [host, ...others];
  for (const page of all) await expect(page.getByText("Round 1")).toBeVisible();
  return all;
}

const serverURL = () => test.info().config.metadata.serverURL as string;
const deployed = () => test.info().config.metadata.deployed === true;
// Pages and game server on different addresses, like Vercel + Render.
const separateServer = () => new URL(serverURL()).origin !== new URL(test.info().project.use.baseURL!).origin;

// A push that changes how the game plays reaches the live game server last: Render deploys it only
// after every check on the push has passed, this live check included. So the live check of such a
// push plays against the previous game server, and skips the tests that one can't pass. Once Render
// has deployed it, run `npm run test:live` (or the Live check again) to play them all. A game server
// this run started is always this version, so locally nothing is skipped.
async function needsServerVersion(request: APIRequestContext, version = GAME_VERSION) {
  if (!deployed()) return;
  const res = await request.get(`${serverURL()}/version`, { timeout: 150_000 });
  const running = res.ok() ? Number((await res.json()).version) : 1; // version 1 had no /version
  test.skip(running < version, `the game server runs version ${running}, and this needs ${version}: Render deploys it after this check passes`);
}

// The first two tests say what's wrong when the live game doesn't connect. They are separate, so one
// run reports both a server that is down and pages built for the wrong address.
test("the pages connect to the game server address built into them", async ({ page }) => {
  const server = new URL(serverURL()).host;
  const socket = page.waitForEvent("websocket", { predicate: (ws) => ws.url().includes("/socket.io/") });
  await page.goto("/0000"); // a game's address opens the game connection straight away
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
  // The live check trusts /version to say when the live server is behind, so it must report this one.
  if (!deployed()) expect((await (await request.get(`${server}/version`)).json()).version).toBe(GAME_VERSION);
});

test("a full game: friends join by QR link and by code, and the host deals", async ({ phones: p }) => {
  const host = await p.open();
  const code = await createGame(host);
  await expect(host.getByRole("button", { name: "Deal the cards" })).toBeDisabled();

  const byLink = await p.open(`/${code}`);
  const byCode = await p.open();
  await byCode.getByRole("button", { name: "Join with a code" }).click();
  await byCode.getByLabel("Game code").fill(`${code.slice(0, 2)} ${code.slice(2)}`); // as read out: "48 27"
  await byCode.getByRole("button", { name: "Join", exact: true }).click();
  const third = await p.open(`/${code}`);
  const all = [host, byLink, byCode, third];

  await expect(host.locator(".joined .count")).toHaveText("4");
  await expect(byLink.getByText("Waiting for the host to deal")).toBeVisible();
  await host.getByRole("button", { name: "Deal the cards" }).click();
  for (const page of all) await expect(page.getByText("Round 1")).toBeVisible();

  // Nobody is told to go first: anyone can start.
  for (const page of all) await expect(page.getByText("You go first")).toHaveCount(0);

  await byCode.getByRole("button", { name: "Tap to see your card" }).click();
  await expect(byCode.locator(".front")).toContainText(/Your word|Impostor/);
  expect(p.errors).toEqual([]);
});

test("each game has its own address, and only a game's page keeps a connection open", async ({ phones: p }) => {
  const host = await p.open();
  const code = await createGame(host);
  await expect(host).toHaveURL(new RegExp(`/${code}$`));

  const friend = await p.open("about:blank");
  const sockets: WebSocket[] = [];
  friend.on("websocket", (ws) => sockets.push(ws));
  await friend.goto("/");
  await friend.waitForLoadState("networkidle");
  expect(sockets, "the start page opens no connection").toHaveLength(0);
  await friend.getByRole("button", { name: "Join with a code" }).click();
  await friend.getByLabel("Game code").fill(code);
  await friend.getByRole("button", { name: "Join", exact: true }).click();
  await expect(friend).toHaveURL(new RegExp(`/${code}$`));
  await expect(host.locator(".joined .count")).toHaveText("2");

  // Back to the start page: the connection closes, and the friend is offline in the game, not out of it.
  await friend.goBack();
  await expect(friend.getByRole("button", { name: "Start a game" })).toBeVisible();
  await expect.poll(() => sockets.length > 0 && sockets.every((ws) => ws.isClosed())).toBe(true);
  await expect(host.locator(".joined .count")).toHaveText("1");
  await expect(host.getByText("1 offline")).toBeVisible();
  // Forward: back in the game.
  await friend.goForward();
  await expect(friend.getByText("Waiting for the host to deal")).toBeVisible();
  await expect(host.locator(".joined .count")).toHaveText("2");

  // QR codes from before games had their own address link to /?join=CODE.
  const old = await p.open(`/?join=${code}`);
  await expect(old).toHaveURL(new RegExp(`/${code}$`));
  await expect(host.locator(".joined .count")).toHaveText("3");
  expect(p.errors).toEqual([]);
});

test("only the host deals the next round, and every phone gets it at once", async ({ phones: p, request }) => {
  await needsServerVersion(request, 2);
  const [host, ...others] = await dealtGame(p, 3);
  for (const page of others) {
    await expect(page.getByText("Waiting for the host to deal the next round")).toBeVisible();
    await expect(page.getByRole("button", { name: "Next round" })).toHaveCount(0);
  }
  await host.getByRole("button", { name: "Next round" }).click();
  for (const page of [host, ...others]) await expect(page.getByText("Round 2")).toBeVisible();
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

test("a player who taps Leave is out of the game, not just offline", async ({ phones: p }) => {
  const [host, , , leaver] = await dealtGame(p, 3);
  await leaver.getByRole("button", { name: "Leave" }).click();
  await expect(leaver.getByRole("button", { name: "Start a game" })).toBeVisible();
  await expect(leaver).toHaveURL(/\/$/);
  await expect(host.locator(".pill.live")).toHaveText("3 online");
  expect(p.errors).toEqual([]);
});

test("when the host ends the game, every phone goes back to the start screen", async ({ phones: p, request }) => {
  await needsServerVersion(request, 2);
  const [host, ...others] = await dealtGame(p, 2);
  const dialog = host.getByRole("dialog", { name: "End the game for everyone?" });
  await host.getByRole("button", { name: "End game" }).click();
  await dialog.getByRole("button", { name: "Keep playing" }).click();
  await expect(dialog).toHaveCount(0);

  await host.getByRole("button", { name: "End game" }).click();
  await dialog.getByRole("button", { name: "End game" }).click();
  await expect(host.getByRole("button", { name: "Start a game" })).toBeVisible();
  await expect(host).toHaveURL(/\/$/);
  for (const page of others) {
    await expect(page.locator(".err")).toHaveText("The host ended the game. Start a new one or join another.");
    await expect(page).toHaveURL(/\/$/);
    await page.reload(); // and the tab doesn't go back into it
    await expect(page.getByRole("button", { name: "Start a game" })).toBeVisible();
    await expect(page.locator(".err")).toHaveCount(0);
  }
  expect(p.errors).toEqual([]);
});

test("coming back to a game that has ended says so, on the start screen", async ({ phones: p }) => {
  const page = await p.open();
  // As after the game server restarted: this tab's game no longer exists.
  await page.evaluate(() => sessionStorage.setItem("impostor-room", "0000"));
  await page.reload();
  await expect(page.locator(".err")).toHaveText("That game has ended. Start a new one or join another.");
  await page.getByRole("button", { name: "Start a game" }).click();
  await expect(page.locator(".err")).toHaveCount(0);
  expect(p.errors).toEqual([]);
});

test("the host's Next round, and what the others wait for, fit on a small phone's screen", async ({ phones: p }) => {
  const small = { width: 375, height: 560 }; // about an iPhone SE in Safari
  const [host, ...others] = await dealtGame(p, 2, small);
  const bottom = async (box: Promise<{ y: number; height: number } | null>) => {
    const b = await box;
    return b && b.y + b.height;
  };
  expect(await bottom(host.getByRole("button", { name: "Next round" }).boundingBox())).toBeLessThanOrEqual(small.height);
  for (const page of others)
    expect(await bottom(page.getByText("Waiting for the host to deal the next round").boundingBox())).toBeLessThanOrEqual(small.height);
  expect(p.errors).toEqual([]);
});

test("game modes: Classic and Undercover", async ({ phones: p }) => {
  const page = await p.open();
  // Settings saved while the With hint mode existed come back as Classic.
  await page.evaluate(() => localStorage.setItem("impostor-v3", JSON.stringify({ setup: { impostors: 2, category: 0, mode: 1 } })));
  await page.reload();
  await page.getByRole("button", { name: "Start a game" }).click();
  await expect(page.getByRole("button", { name: "Classic" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "2", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "With hint" })).toHaveCount(0);
  await page.getByRole("button", { name: "Undercover" }).click();
  await expect(page.getByText("doesn't know they're the impostor")).toBeVisible();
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

test("game codes are 4 digits", async ({ phones: p, request }) => {
  await needsServerVersion(request, 3);
  expect(await createGame(await p.open())).toMatch(/^[1-9]\d{3}$/);
  expect(p.errors).toEqual([]);
});

test("the code field brings up the number pad, and a wrong code shows an error", async ({ phones: p }) => {
  const page = await p.open();
  await page.getByRole("button", { name: "Join with a code" }).click();
  await expect(page.getByLabel("Game code")).toHaveAttribute("inputmode", "numeric");
  await page.getByLabel("Game code").fill("12");
  await page.getByRole("button", { name: "Join", exact: true }).click();
  await expect(page.locator(".err")).toHaveText("Game codes have 4 digits.");
  const sockets: WebSocket[] = [];
  page.on("websocket", (ws) => sockets.push(ws));
  await page.getByLabel("Game code").fill("0000"); // codes start at 1000
  await page.getByRole("button", { name: "Join", exact: true }).click();
  await expect(page.locator(".err")).toHaveText("No game with that code is running.");
  // Back on the start page, which keeps no connection open.
  await expect(page).toHaveURL(/\/$/);
  await expect.poll(() => sockets.length > 0 && sockets.every((ws) => ws.isClosed())).toBe(true);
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
  await expect(page.locator(".loader .shuffle")).toBeVisible(); // the loading animation
  if (separateServer()) {
    // A separate free server may be asleep: for up to 90 s it is "starting", then it is "down".
    await expect(page.getByText("Starting the game server")).toBeVisible({ timeout: 15_000 });
    await page.clock.fastForward("01:40");
  }
  await expect(page.getByText("Can't reach the game server")).toBeVisible({ timeout: 15_000 });
  // The blocked requests log browser errors here on purpose, so page errors are not checked.
});
