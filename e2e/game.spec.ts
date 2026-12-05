// Real browsers playing real games. Each "phone" is its own browser context (own storage, own socket).

import { devices, expect, test as base, type APIRequestContext, type BrowserContext, type Page, type WebSocket } from "@playwright/test";
import { GAME_VERSION } from "../lib/protocol";

type Phones = { open(path?: string, size?: { width: number; height: number }): Promise<Page>; errors: string[] };

// `phones` opens phones that record page errors (tests check there were none) and closes them after
// the test, so their connections don't linger into the next one. Their speech is silent, and ends
// soon after it starts: the device's voice would otherwise talk out loud while the tests run.
const test = base.extend<{ phones: Phones }>({
  phones: async ({ browser, baseURL }, use) => {
    const errors: string[] = [];
    const contexts: BrowserContext[] = [];
    await use({
      errors,
      async open(path = "/", size) {
        const name = `phone ${contexts.length + 1}`;
        const context = await browser.newContext({ ...devices["Pixel 7"], ...(size && { viewport: size }), baseURL });
        await context.addInitScript(silentSpeech);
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

function silentSpeech() {
  if (typeof speechSynthesis === "undefined") return;
  speechSynthesis.speak = (u: SpeechSynthesisUtterance) => void setTimeout(() => u.dispatchEvent(new Event("end")), 200);
  speechSynthesis.cancel = () => {};
}

// The start page: Ominigames' list of games, each a link to its own page, with its settings.
const home = (page: Page) => page.getByRole("heading", { level: 1, name: "Ominigames" });
const impostor = (page: Page) => page.getByRole("link", { name: /^Impostor/ });
const wolves = (page: Page) => page.getByRole("link", { name: /^Werewolf/ });

async function createGame(host: Page) {
  await impostor(host).click();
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
// A deployed game server may run an older version than these pages (another deployment's pages, or
// the live check of a push the game server hasn't caught up with yet): the tests that one can't pass
// are skipped. A game server this run started is always this version, so locally nothing is skipped.
async function needsServerVersion(request: APIRequestContext, version = GAME_VERSION) {
  if (!deployed()) return;
  const res = await request.get(`${serverURL()}/version`, { timeout: 30_000 });
  const running = res.ok() ? Number((await res.json()).version) : 1; // version 1 had no /version
  test.skip(running < version, `the game server runs version ${running}, and this needs ${version}`);
}

// The first two tests say what's wrong when the live game doesn't connect. They are separate, so one
// run reports both a server that is down and pages built for the wrong address.
test("the pages connect to the game server address built into them", async ({ page }) => {
  const server = new URL(serverURL()).host;
  const socket = page.waitForEvent("websocket", { predicate: (ws) => /\/games\/\d+/.test(ws.url()) });
  await page.goto("/0000"); // a game's address opens the game connection straight away
  const used = new URL((await socket).url()).host;
  expect(used, `the pages connect to ${used}: they were built for another game server address`).toBe(server);
});

test("the game server is running and accepts this site", async ({ request, baseURL }) => {
  const server = serverURL();
  const health = await request.get(`${server}/healthz`, { timeout: 30_000 });
  expect(health.status(), `${server}/healthz: ${await health.text()}. A 404 means no game server runs there; a 503 that it can't reach its Redis database`).toBe(200);
  expect(await health.text()).toBe("ok");
  // The site's pages make games from their own origin: the server must accept it (the browser asks first).
  const origin = new URL(baseURL!).origin;
  const preflight = await request.fetch(`${server}/games`, {
    method: "OPTIONS",
    headers: { origin, "access-control-request-method": "POST", "access-control-request-headers": "content-type" },
  });
  expect(preflight.status(), `the game server refused pages from ${origin}: check SITES in omini-game-backend's src/origins.ts`).toBe(204);
  expect(preflight.headers()["access-control-allow-origin"]).toBe(origin);
  // The live check trusts /version to say when the live server is behind, so it must report this one.
  if (!deployed()) expect((await (await request.get(`${server}/version`)).json()).version).toBe(GAME_VERSION);
});

test("a full game: friends join by QR link and by code, and the host deals", async ({ phones: p }) => {
  const host = await p.open();
  const code = await createGame(host);
  await expect(host.getByRole("button", { name: "Deal the cards" })).toBeDisabled();

  const byLink = await p.open(`/${code}`);
  const byCode = await p.open();
  await byCode.getByRole("link", { name: "Join with a code" }).click();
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

test("each game being played has its own address, and only a game's page keeps a connection open", async ({ phones: p }) => {
  const host = await p.open();
  const code = await createGame(host);
  await expect(host).toHaveURL(new RegExp(`/impostor/${code}$`));

  const friend = await p.open("about:blank");
  const sockets: WebSocket[] = [];
  friend.on("websocket", (ws) => sockets.push(ws));
  await friend.goto("/");
  await friend.waitForLoadState("networkidle");
  expect(sockets, "the start page opens no connection").toHaveLength(0);
  await friend.getByRole("link", { name: "Join with a code" }).click();
  await friend.getByLabel("Game code").fill(code);
  await friend.getByRole("button", { name: "Join", exact: true }).click();
  await expect(friend).toHaveURL(new RegExp(`/impostor/${code}$`)); // the code alone becomes the game's full address
  await expect(host.locator(".joined .count")).toHaveText("2");

  // Back to the join page: the connection closes, and the friend is offline in the game, not out of it.
  await friend.goBack();
  await expect(friend).toHaveURL(/\/join$/);
  await expect.poll(() => sockets.length > 0 && sockets.every((ws) => ws.isClosed())).toBe(true);
  await expect(host.locator(".joined .count")).toHaveText("1");
  await expect(host.getByText("1 offline")).toBeVisible();
  // Forward: back in the game.
  await friend.goForward();
  await expect(friend.getByText("Waiting for the host to deal")).toBeVisible();
  await expect(host.locator(".joined .count")).toHaveText("2");

  // QR codes from before games had their own address link to /?join=CODE.
  const old = await p.open(`/?join=${code}`);
  await expect(old).toHaveURL(new RegExp(`/impostor/${code}$`));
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
  await expect(home(leaver)).toBeVisible();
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
  await expect(home(host)).toBeVisible();
  await expect(host).toHaveURL(/\/$/);
  for (const page of others) {
    await expect(page.locator(".err")).toHaveText("The host ended the game. Start a new one or join another.");
    await expect(page).toHaveURL(/\/$/);
    await page.reload(); // and the tab doesn't go back into it
    await expect(home(page)).toBeVisible();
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
  await impostor(page).click();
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
  // Settings saved while the With hint mode existed come back as Classic. Put in place before the
  // page's scripts run: written once the page is open, they could land between the page reading the
  // settings and saving them, and be overwritten.
  await page.addInitScript(() => localStorage.setItem("impostor-v3", JSON.stringify({ setup: { impostors: 2, category: 0, mode: 1 } })));
  await page.reload();
  await impostor(page).click();
  await expect(page.getByRole("button", { name: "Classic" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "2", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "With hint" })).toHaveCount(0);
  // Each mode is a card with a few words; the (i) beside it says what each means.
  await page.getByRole("button", { name: "Undercover" }).click();
  await expect(page.getByRole("button", { name: "Undercover" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Undercover" })).toContainText("A similar word");
  await expect(page.getByText("doesn't know they're the impostor")).toBeHidden();
  await page.getByRole("button", { name: "Mode: what does it mean?" }).click();
  await expect(page.getByText("doesn't know they're the impostor")).toBeVisible();
  expect(p.errors).toEqual([]);
});

test("languages: only English and Mongolian, and the choice is remembered", async ({ phones: p }) => {
  const page = await p.open();
  const langs = page.getByRole("group", { name: "Language" }).getByRole("button");
  await expect(langs).toHaveText(["EN", "МН"]);
  await langs.nth(1).click();
  await expect(page.locator(".game b")).toHaveText(["Тагнуул", "Хүн чоно"]);
  await page.reload();
  await expect(page.locator(".game b")).toHaveText(["Тагнуул", "Хүн чоно"]);
  expect(p.errors).toEqual([]);
});

test("game codes are 4 digits", async ({ phones: p, request }) => {
  await needsServerVersion(request, 3);
  expect(await createGame(await p.open())).toMatch(/^[1-9]\d{3}$/);
  expect(p.errors).toEqual([]);
});

test("several games at once: each keeps to its own players and rounds", async ({ phones: p, request }) => {
  await needsServerVersion(request, 3);
  // Three games, created and joined side by side.
  const games = await Promise.all(
    [1, 2, 3].map(async () => {
      const host = await p.open();
      const code = await createGame(host);
      const friends = await Promise.all([p.open(`/${code}`), p.open(`/${code}`)]);
      return { code, host, all: [host, ...friends] };
    }),
  );
  expect(new Set(games.map((g) => g.code)).size, "every game has its own code").toBe(3);
  for (const g of games) await expect(g.host.locator(".joined .count")).toHaveText("3"); // only its own players
  await Promise.all(games.map((g) => g.host.getByRole("button", { name: "Deal the cards" }).click()));
  for (const g of games) for (const page of g.all) await expect(page.getByText("Round 1")).toBeVisible();

  // A new round in the first game only.
  const [a, b, c] = games;
  await a.host.getByRole("button", { name: "Next round" }).click();
  for (const page of a.all) await expect(page.getByText("Round 2")).toBeVisible();
  for (const page of [...b.all, ...c.all]) await expect(page.getByText("Round 1")).toBeVisible();

  // The third game ends: only its players are told, and the others go on.
  await c.host.getByRole("button", { name: "End game" }).click();
  await c.host.getByRole("dialog", { name: "End the game for everyone?" }).getByRole("button", { name: "End game" }).click();
  for (const page of c.all.slice(1)) await expect(page.locator(".err")).toHaveText("The host ended the game. Start a new one or join another.");
  await b.host.getByRole("button", { name: "Next round" }).click();
  for (const page of b.all) await expect(page.getByText("Round 2")).toBeVisible();
  await a.host.getByRole("button", { name: "Next round" }).click();
  for (const page of a.all) await expect(page.getByText("Round 3")).toBeVisible();
  for (const page of [...a.all, ...b.all]) await expect(page.locator(".err")).toHaveCount(0);
  expect(p.errors).toEqual([]);
});

test("the code field brings up the number pad, and a wrong code shows an error", async ({ phones: p }) => {
  const page = await p.open();
  await page.getByRole("link", { name: "Join with a code" }).click();
  await expect(page.getByLabel("Game code")).toHaveAttribute("inputmode", "numeric");
  await page.getByLabel("Game code").fill("12");
  await page.getByRole("button", { name: "Join", exact: true }).click();
  await expect(page.locator(".err")).toHaveText("Game codes have 4 digits.");
  const sockets: WebSocket[] = [];
  page.on("websocket", (ws) => sockets.push(ws));
  await page.getByLabel("Game code").fill("0000"); // codes start at 1000
  await page.getByRole("button", { name: "Join", exact: true }).click();
  await expect(page.locator(".err")).toHaveText("No game with that code is running.");
  // Back on the join page, which keeps no connection open.
  await expect(page).toHaveURL(/\/join$/);
  await expect.poll(() => sockets.length > 0 && sockets.every((ws) => ws.isClosed())).toBe(true);
  expect(p.errors).toEqual([]);
});

test("a game's connection is renewed every 4½ minutes without a gap, before Vercel ends it at 5", async ({ phones: p }) => {
  const host = await p.open();
  await host.clock.install(); // time runs as usual, but the test can skip ahead
  await host.reload(); // the clock applies from the next page load
  const sockets: WebSocket[] = [];
  host.on("websocket", (ws) => /\/games\/\d+/.test(ws.url()) && sockets.push(ws));
  const code = await createGame(host);
  const friend = await p.open(`/${code}`);
  await expect(host.locator(".joined .count")).toHaveText("2");
  expect(sockets).toHaveLength(1);
  // 4½ minutes, 10 seconds at a time, so the page's pings are answered as they would be
  for (let s = 0; s < 270; s += 10) {
    await host.clock.fastForward(10_000);
    await host.waitForTimeout(30);
  }
  await expect.poll(() => sockets.length).toBe(2);
  await expect.poll(() => sockets[0].isClosed()).toBe(true);
  expect(sockets[1].isClosed()).toBe(false);
  await expect(host.getByText("Reconnecting")).toHaveCount(0);
  // Still in the game, and still its host.
  const third = await p.open(`/${code}`);
  await expect(host.locator(".joined .count")).toHaveText("3");
  await host.getByRole("button", { name: "Deal the cards" }).click();
  for (const page of [host, friend, third]) await expect(page.getByText("Round 1")).toBeVisible();
  expect(p.errors).toEqual([]);
});

test("says so when the game server can't be reached", async ({ phones: p }) => {
  const page = await p.open();
  // A server that never answers: making a game fails, and so would its connection.
  await page.route(`${serverURL()}/games**`, (route) => route.abort());
  await page.routeWebSocket(/\/games\/\d+/, () => {});
  await impostor(page).click();
  await page.getByRole("button", { name: "Create game" }).click();
  await expect(page.locator(".loader .shuffle")).toBeVisible(); // the loading animation
  await expect(page.getByText("Can't reach the game server")).toBeVisible({ timeout: 15_000 });
  // The blocked requests log browser errors here on purpose, so page errors are not checked.
});

test("the start page lists the games, and each remembers its settings", async ({ phones: p }) => {
  const page = await p.open();
  await expect(home(page)).toBeVisible();
  await expect(page.locator(".game b")).toHaveText(["Impostor", "Werewolf"]);
  await wolves(page).click();
  await expect(page.locator(".brand")).toHaveText("Werewolf");
  await expect(page.getByRole("button", { name: "The app" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Me", exact: true }).click();
  await expect(page.getByRole("button", { name: "Me", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Doctor" }).click();
  await page.getByRole("button", { name: "3 min" }).click();
  await page.reload(); // still Werewolf's page
  await expect(page.getByRole("button", { name: "Me", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Doctor" })).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByRole("button", { name: "3 min" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("link", { name: "Back" }).click();
  await impostor(page).click();
  await expect(page.locator(".brand")).toHaveText("Impostor");
  expect(p.errors).toEqual([]);
});

test("each game has its own page, which the browser's Back and Forward know", async ({ phones: p, request }) => {
  const page = await p.open("/werewolf");
  await expect(page.locator(".brand")).toHaveText("Werewolf");
  await expect(page).toHaveTitle("Werewolf — Ominigames");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/werewolf$/);
  await page.getByRole("link", { name: "Back" }).click();
  await expect(home(page)).toBeVisible();
  await expect(page).toHaveTitle("Ominigames — party games");
  await impostor(page).click();
  await expect(page).toHaveURL(/\/impostor$/);
  await expect(page).toHaveTitle("Impostor — Ominigames");
  await page.goBack();
  await expect(home(page)).toBeVisible();
  await page.goForward();
  await expect(page.getByRole("button", { name: "Undercover" })).toBeVisible();
  await page.goto("/join");
  await expect(page.getByLabel("Game code")).toBeVisible();
  // Addresses that are no page of the site.
  for (const path of ["/chess", "/werewolf/12", "/werewolf/1234/x", "/join/1234"]) expect((await request.get(path)).status(), path).toBe(404);
  expect(p.errors).toEqual([]);
});

test("a game's address names its game, whatever address it was opened at", async ({ phones: p }) => {
  const host = await p.open("/werewolf");
  await host.getByRole("button", { name: "Create game" }).click();
  await expect(host.locator(".codebox .code")).toHaveText(/^\d{4}$/);
  const code = (await host.locator(".codebox .code").textContent())!;
  await expect(host).toHaveURL(new RegExp(`/werewolf/${code}$`));
  await expect(host).toHaveTitle("Werewolf — Ominigames");
  // Opened as another game's, or as the code alone: it becomes the game's own address.
  for (const path of [`/impostor/${code}`, `/${code}`]) {
    const friend = await p.open(path);
    await expect(friend).toHaveURL(new RegExp(`/werewolf/${code}$`));
    await expect(friend.locator(".brand")).toHaveText("Werewolf");
  }
  expect(p.errors).toEqual([]);
});

// ---- Werewolf (Wolves in the code)

test("a game's settings: choices as pictures, what each means behind its (i), and Back in the top bar", async ({ phones: p }) => {
  const page = await p.open("/werewolf");
  // The mayor: two cards, each with a picture and a few words; the chosen one has a tick.
  await expect(page.getByRole("button", { name: "The app" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "The app" }).locator(".tick.on")).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Me", exact: true })).toContainText("You don't play");
  // What a setting means, behind its (i).
  const info = page.getByRole("button", { name: "Mayor: what does it mean?" });
  await expect(page.getByText("You read out the calls")).toBeHidden();
  await info.click();
  await expect(info).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByText("You read out the calls")).toBeVisible();
  await info.click();
  await expect(page.getByText("You read out the calls")).toBeHidden();
  // The roles, each switched on and off: a tick when on, a plus when off.
  const doctor = page.getByRole("button", { name: "Doctor" });
  await expect(doctor).toHaveAttribute("aria-pressed", "true");
  await expect(doctor.locator(".tick.on")).toHaveCount(1);
  await doctor.click();
  await expect(doctor).toHaveAttribute("aria-pressed", "false");
  await expect(doctor.locator(".tick.on")).toHaveCount(0);
  // No long texts on the page itself.
  await expect(page.locator("main .small.mute")).toHaveCount(0);
  // Back, in the top bar, goes to the start page.
  await page.locator("header").getByRole("link", { name: "Back" }).click();
  await expect(page.getByRole("link", { name: /^Werewolf/ })).toBeVisible();
  expect(p.errors).toEqual([]);
});

test("Werewolf's page has a tab with every role and what it does", async ({ phones: p }) => {
  const page = await p.open("/werewolf");
  await expect(page.getByRole("tab")).toHaveText(["New game", "All roles"]);
  await expect(page.getByRole("tab", { name: "New game" })).toHaveAttribute("aria-selected", "true");
  await page.getByRole("button", { name: "Doctor" }).click(); // a setting, kept while looking at the roles
  await page.getByRole("tab", { name: "All roles" }).click();
  await expect(page.getByRole("button", { name: "Create game" })).toHaveCount(0);
  const roles = page.locator(".roleItem");
  await expect(roles.locator("b")).toHaveText(["Werewolf", "Seer", "Doctor", "Witch", "Hunter", "Traitor", "Villager"]);
  await expect(roles.nth(0)).toContainText("Team: the werewolves");
  await expect(roles.nth(0)).toContainText("Together, choose who to kill");
  await expect(roles.nth(3)).toContainText("Team: the village");
  await expect(roles.nth(3)).toContainText("Your saving potion saves them.");
  await expect(roles.nth(5)).toContainText("Team: the werewolves, in secret");
  await expect(page.locator(".winLines")).toContainText("The village wins when every werewolf is out");
  await expect(page.locator(".winLines")).toContainText("The werewolves win when the werewolves alive are as many");
  // Each role's scene of the animated rules, a tap away.
  await roles.nth(3).getByRole("button", { name: "Watch it animated" }).click();
  const show = page.getByRole("dialog", { name: "How to play" });
  await expect(show.locator(".xCaption")).toHaveText("The witch can save the victim…");
  await show.getByRole("button", { name: "Close" }).click();
  await expect(show).toHaveCount(0);
  // In Mongolian too.
  await page.getByRole("button", { name: "МН", exact: true }).click();
  await expect(page.getByRole("tab")).toHaveText(["Шинэ тоглоом", "Бүх дүр"]);
  await expect(roles.locator("b")).toHaveText(["Хүн чоно", "Зөнч", "Эмч", "Шулам", "Анчин", "Урвагч", "Энгийн иргэн"]);
  await page.getByRole("button", { name: "EN", exact: true }).click(); // the group's name is in Mongolian now
  // Back on the first tab, with the arrow keys: the settings are as they were.
  await page.getByRole("tab", { name: "All roles" }).press("ArrowLeft");
  await expect(page.getByRole("tab", { name: "New game" })).toBeFocused();
  await expect(page.getByRole("button", { name: "Doctor" })).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByRole("button", { name: "Create game" })).toBeVisible();
  expect(p.errors).toEqual([]);
});

test("Werewolf's How to play: the cards, the night role by role, who does what, who wins, and as text", async ({ phones: p }) => {
  const page = await p.open();
  await wolves(page).click();
  await page.getByRole("button", { name: "Doctor" }).click(); // a game without the doctor
  // One How to play: the animated rules, with the same rules as text on its Read tab.
  await expect(page.getByRole("button", { name: "How to play" })).toHaveCount(1);
  await expect(page.locator("summary")).toHaveCount(0);
  await page.getByRole("button", { name: "How to play" }).click();
  const show = page.getByRole("dialog", { name: "How to play" });
  const caption = show.locator(".xCaption");
  await expect(show.getByRole("tab")).toHaveText(["Watch", "Read"]);
  await expect(show.getByRole("tab", { name: "Watch" })).toHaveAttribute("aria-selected", "true");
  // A dot for each chapter, and the chapter's name over the picture.
  const dots = show.getByRole("navigation", { name: "Chapters" }).getByRole("button");
  expect(await dots.evaluateAll((all) => all.map((b) => b.getAttribute("aria-label")))).toEqual(["Cards", "Night", "Who does what", "Day", "Who wins"]);
  await expect(dots.first()).toHaveAttribute("aria-current", "step");
  const title = show.locator(".xTitle");
  await expect(title).toHaveText("Cards");
  // The cards: dealt face down, then the werewolves, who know each other, then the village.
  await expect(caption).toHaveText("Everyone gets a secret card.");
  await expect(show.locator(".stage .card")).toHaveCount(10);
  await expect(page.locator("html")).toHaveCSS("overflow", "hidden"); // the page behind stays still
  // The voice reads the captions; it can be turned off, and stays off.
  await show.getByRole("button", { name: "Sound off" }).click();
  await expect(show.getByRole("button", { name: "Sound on" })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("ominigames-rules-sound"))).toBe("off");
  await expect(show.locator(".xCall")).toHaveText("The app saysEveryone, look at your card."); // the quotation marks are drawn by <q>
  await show.getByRole("button", { name: "Next", exact: true }).click();
  await expect(caption).toHaveText("3 werewolves. They know each other.");
  await expect(show.locator(".stage .badge.bad")).toHaveCount(3);
  await page.keyboard.press("ArrowLeft");
  await expect(caption).toHaveText("Everyone gets a secret card.");

  // The night, with this game's mayor, the app, calling the roles. Each role wakes in turn, and the
  // werewolves kill from the very first night.
  await show.getByRole("button", { name: "Night", exact: true }).click();
  await expect(title).toHaveText("Night");
  await expect(caption).toHaveText("Night. The app calls each role in turn.");
  await expect(show.getByRole("button", { name: "A host" })).toHaveCount(0); // the game's mayor: no switch
  await show.getByRole("button", { name: "Next", exact: true }).click();
  await expect(caption).toHaveText("The werewolves wake up.");
  await show.getByRole("button", { name: "Next", exact: true }).click();
  await expect(caption).toHaveText("They pick someone to kill. Even on night 1.");

  // Who does what: this game's roles, a few words each.
  await show.getByRole("button", { name: "Who does what" }).click();
  await expect(title).toHaveText("Who does what");
  await expect(caption).toHaveText("A few words on each role.");
  const legend = show.locator(".xLegend li");
  await expect(legend.locator("b")).toHaveText(["Werewolf", "Seer", "Witch", "Hunter", "Villager"]);
  await expect(legend.nth(0)).toContainText("kill one person every night");
  await expect(legend.nth(2)).toContainText("one save, one poison");

  // Who wins: the village once every werewolf is out, the werewolves once they're as many as the rest.
  await show.getByRole("button", { name: "Who wins" }).click();
  await expect(caption).toHaveText("The village wins when every werewolf is out.");
  await expect(show.locator(".score .n")).toHaveText(["3", "7"]);
  await show.getByRole("button", { name: "Next", exact: true }).click();
  await expect(show.locator(".banner")).toHaveText("The village wins!");
  await expect(show.locator(".score .n")).toHaveText(["0", "7"]);
  for (const [n, others] of [
    [2, "5"],
    [1, "4"],
    [1, "3"],
  ] as const) {
    for (let i = 0; i < n; i++) await show.getByRole("button", { name: "Next", exact: true }).click();
    await expect(show.locator(".score .n")).toHaveText(["3", others]);
  }
  await show.getByRole("button", { name: "Next", exact: true }).click();
  await expect(show.locator(".banner")).toHaveText("The werewolves win!");

  // The doctor's scene isn't in this game's show.
  await show.getByRole("button", { name: "Night", exact: true }).click();
  for (let i = 0; i < 8; i++) {
    await expect(caption).not.toContainText("doctor");
    await show.getByRole("button", { name: "Next", exact: true }).click();
  }

  // Read: the steps of a game, who does what in this game, and who wins, as text.
  await show.getByRole("tab", { name: "Read" }).click();
  await expect(caption).toHaveCount(0);
  await expect(show.getByRole("navigation", { name: "Chapters" })).toBeHidden();
  const read = show.getByRole("tabpanel");
  await expect(read.locator("h3")).toHaveText(["How it goes", "Who does what", "Who wins"]);
  await expect(read.locator(".xSteps li")).toHaveCount(6);
  await expect(read).toContainText("The werewolves kill from the very first night: no night is safe.");
  await expect(read.locator(".roleItem b")).toHaveText(["Werewolf", "Seer", "Witch", "Hunter", "Villager"]);
  await expect(read.locator(".winLines")).toContainText("The village wins when every werewolf is out");
  // Back to Watch with the arrow keys: the show is where it was.
  await show.getByRole("tab", { name: "Read" }).press("ArrowLeft");
  await expect(show.getByRole("tab", { name: "Watch" })).toBeFocused();
  await expect(caption).toBeVisible();
  await expect(title).toHaveText(/^(Night|Who does what)$/);
  // Escape closes it.
  await page.keyboard.press("Escape");
  await expect(show).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Create game" })).toBeVisible();

  // With the host as the mayor, the night's calls are theirs to read out.
  await page.getByRole("button", { name: "Me", exact: true }).click();
  await page.getByRole("button", { name: "How to play" }).click();
  await show.getByRole("button", { name: "Night", exact: true }).click();
  await expect(caption).toHaveText("Night. The mayor calls each role in turn.");
  await expect(show.locator(".xCall")).toHaveText(/^The mayor reads outThe village sleeps\./);
  await show.getByRole("button", { name: "Close" }).click();
  await expect(show).toHaveCount(0);

  // In Mongolian too.
  await page.getByRole("button", { name: "МН", exact: true }).click();
  await page.getByRole("button", { name: "Хэрхэн тоглох вэ" }).click();
  const mn = page.getByRole("dialog", { name: "Хэрхэн тоглох вэ" });
  await expect(mn.getByRole("tab")).toHaveText(["Үзэх", "Унших"]);
  await expect(mn.locator(".xCaption")).toHaveText("Хүн бүр нууц карт авна.");
  await mn.getByRole("tab", { name: "Унших" }).click();
  await expect(mn.getByRole("tabpanel")).toContainText("Хүн чононууд анхны шөнөөс эхлэн ална");
  await mn.getByRole("button", { name: "Хаах" }).click();
  await expect(mn).toHaveCount(0);
  expect(p.errors).toEqual([]);
});

test("Impostor's How to play: on the game's page and in the lobby, watched or read", async ({ phones: p }) => {
  const page = await p.open();
  await impostor(page).click();
  await expect(page.getByRole("button", { name: "How to play" })).toHaveCount(1);
  await expect(page.locator("summary")).toHaveCount(0);
  await page.getByRole("button", { name: "How to play" }).click();
  const show = page.getByRole("dialog", { name: "How to play" });
  const caption = show.locator(".xCaption");
  await expect(caption).toHaveText("Friends, one phone each. One is the impostor.");
  await expect(show.getByRole("button", { name: /^(The game|A round|Who wins|Modes)$/ })).toHaveCount(4);

  // A round: one word each, going round the circle.
  await show.getByRole("button", { name: "A round" }).click();
  await expect(caption).toHaveText("Take turns: one word about it.");
  await expect(show.locator(".bubble")).toHaveText(["Cheese"]);
  await show.getByRole("button", { name: "Next", exact: true }).click();
  await expect(show.locator(".bubble")).toHaveText(["Cheese", "Italy", "Slice", "Oven"]);

  // Who wins: a caught impostor's one guess decides. Voting out anyone else, the impostor wins.
  await show.getByRole("button", { name: "Who wins" }).click();
  await expect(caption).toHaveText("Caught! One guess at the word.");
  await expect(show.locator(".xcard.impostor")).toHaveCount(1);
  await show.getByRole("button", { name: "Next", exact: true }).click();
  await expect(show.locator(".bubble")).toHaveText("Burger?");
  await expect(show.locator(".banner")).toHaveText("Everyone else wins!");
  await show.getByRole("button", { name: "Next", exact: true }).click();
  await expect(show.locator(".bubble")).toHaveText("Pizza!");
  await expect(show.locator(".banner")).toHaveText("The impostor wins!");
  await show.getByRole("button", { name: "Next", exact: true }).click();
  await expect(caption).toHaveText("Wrong person out: the impostor wins.");
  await expect(show.locator(".banner")).toHaveText("The impostor wins!");

  // The modes: in Undercover the impostor's card has a similar word.
  await show.getByRole("button", { name: "Modes" }).click();
  await expect(caption).toHaveText("Classic: the impostor gets no word.");
  await page.keyboard.press("ArrowRight");
  await expect(caption).toHaveText("Undercover: a similar word. They don't know.");
  await expect(show.locator(".xcard.alt")).toHaveText("Burger");
  // Read: the steps of a game, as text.
  await show.getByRole("tab", { name: "Read" }).click();
  await expect(show.getByRole("tabpanel").locator("h3")).toHaveText(["How it goes"]);
  await expect(show.getByRole("tabpanel")).toContainText("The impostor doesn't know the word, so they bluff.");
  await page.keyboard.press("Escape");
  await expect(show).toHaveCount(0);

  // In the lobby, while friends join.
  await page.getByRole("button", { name: "Create game" }).click();
  await expect(page.locator(".codebox .code")).toHaveText(/^\d{4}$/);
  await page.getByRole("button", { name: "How to play" }).click();
  await expect(caption).toHaveText("Friends, one phone each. One is the impostor.");
  await show.getByRole("button", { name: "Close" }).click();
  await expect(show).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Deal the cards" })).toBeVisible();
  expect(p.errors).toEqual([]);
});

type Seat = { page: Page; name: string };

// The row for this player among the choices. Rows also list who chose them, so by the name a row starts with.
const choice = (page: Page, name: string) => page.getByRole("button", { name: new RegExp(`^${name}( |$)`) });

// A Werewolf game: the host creates it, and friends join by its link and enter their names.
async function wolvesGame(p: Phones, names: string[], mayor: "The app" | "Me") {
  const host = await p.open();
  await wolves(host).click();
  await host.getByRole("button", { name: mayor, exact: true }).click();
  await host.getByRole("button", { name: "Create game" }).click();
  await expect(host.locator(".codebox .code")).toHaveText(/^\d{4}$/);
  const code = (await host.locator(".codebox .code").textContent())!;
  const players: Seat[] = [];
  for (const name of names) {
    const page = await p.open(`/${code}`);
    await page.getByLabel("Your name").fill(name);
    await page.getByRole("button", { name: "Join the game" }).click();
    await expect(page.locator(".roster .me")).toContainText(name);
    players.push({ page, name });
  }
  await expect(host.locator(".roster li")).toHaveCount(names.length);
  return { host, players };
}

// Each player looks at their card: who has which role. With the usual settings, 4 players get one
// each of these. Every card's name has as many letters as any other, so none stands out.
async function lookAtCards(players: Seat[]) {
  const roles: Record<string, Seat> = {};
  for (const seat of players) {
    await seat.page.getByRole("button", { name: "Tap to see your card" }).click();
    const name = seat.page.locator(".front .disguise");
    await expect(name.locator("span")).toHaveCount("Villager".length + 3);
    await expect(seat.page.locator(".front .roleArt")).toBeVisible();
    roles[(await name.getAttribute("aria-label"))!] = seat;
  }
  expect(Object.keys(roles).sort()).toEqual(["Seer", "Villager", "Werewolf", "Witch"]);
  return { wolf: roles.Werewolf, seer: roles.Seer, witch: roles.Witch, villager: roles.Villager };
}

test("Werewolf: a whole game, with the host as the mayor", async ({ phones: p, request }) => {
  await needsServerVersion(request, 5);
  const { host, players } = await wolvesGame(p, ["Ariun", "Bold", "Chimeg", "Dorj"], "Me");
  await expect(host.getByLabel("Your name")).toHaveCount(0); // the mayor doesn't play
  await host.getByRole("button", { name: "Deal the cards" }).click();
  const { wolf, seer, witch, villager } = await lookAtCards(players);
  const everyone = [host, ...players.map((x) => x.page)];
  // Under the card: what the role does, and its scene of the animated rules, with this game's mayor.
  await witch.page.getByRole("button", { name: "What does my role do?" }).click();
  const sheet = witch.page.getByRole("dialog", { name: "What does my role do?" });
  await expect(sheet).toContainText("Team: the village");
  await expect(sheet).toContainText("Your saving potion saves them.");
  await expect(sheet).toContainText("You win when every werewolf is out");
  await sheet.getByRole("button", { name: "Watch it animated" }).click();
  const show = witch.page.getByRole("dialog", { name: "How to play" });
  await expect(show.locator(".xCaption")).toHaveText("The witch can save the victim…");
  await expect(show.getByRole("button", { name: /^Sound/ })).toHaveCount(0); // no voice: the room would hear her role
  await expect(show.locator(".xCall")).toHaveText(/^The mayor reads outWitch, wake up\./); // the quotation marks are drawn by <q>
  await show.getByRole("button", { name: "Close" }).click();
  await expect(show).toHaveCount(0);
  await sheet.getByRole("button", { name: "Close" }).click();
  await expect(sheet).toHaveCount(0);
  // The mayor sees every role; nobody else does.
  await expect(host.locator(".roster li", { hasText: wolf.name })).toContainText("Werewolf");
  await expect(host.locator(".roster li", { hasText: seer.name })).toContainText("Seer");
  await host.getByRole("button", { name: "Start the night" }).click();

  // The night: the mayor reads out each call and moves on with Next.
  await expect(host.locator(".say")).toContainText("The village sleeps.");
  for (const x of players) await expect(x.page.locator(".sleep")).toBeVisible();
  await expect(wolf.page.locator("body")).toHaveClass(/night/);
  await host.getByRole("button", { name: "Next" }).click();
  await expect(host.locator(".say")).toContainText("Werewolves, wake up");
  await choice(wolf.page, villager.name).click();
  await expect(host.locator(".roster li", { hasText: wolf.name }).first()).toContainText(`→ ${villager.name}`);
  await expect(seer.page.locator(".sleep")).toBeVisible();
  await host.getByRole("button", { name: "Next" }).click();
  await expect(host.locator(".say")).toHaveText(/Werewolves, sleep\. Seer, wake up/);
  await expect(wolf.page.locator(".sleep")).toBeVisible();
  await choice(seer.page, wolf.name).click();
  await seer.page.getByRole("button", { name: `Check ${wolf.name}` }).click();
  await expect(seer.page.locator(".check")).toHaveText(`${wolf.name} is a werewolf!`);
  await expect(host.locator(".check")).toHaveText(`${wolf.name} is a werewolf!`);
  await host.getByRole("button", { name: "Next" }).click();

  // The witch sees the wolves' choice and saves them.
  await expect(host.locator(".say")).toHaveText(/Seer, sleep\. Witch, wake up/);
  await expect(witch.page.locator(".news")).toHaveText(`The werewolves chose ${villager.name}.`);
  await witch.page.getByRole("button", { name: `Save ${villager.name}` }).click();
  await expect(host.getByText(`Saves ${villager.name}`)).toBeVisible();
  await witch.page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(witch.page.locator(".news")).toHaveText("Done. Close your eyes.");
  await host.getByRole("button", { name: "Wake the village" }).click();

  // Day 1: the witch saved the wolves' choice. Only the mayor knows.
  for (const page of everyone) await expect(page.locator(".news")).toHaveText("Nobody died tonight.");
  await expect(host.locator(".say")).toContainText("Witch, sleep. Village, wake up.");
  await expect(host.getByText(`Saved tonight: ${villager.name}`)).toBeVisible();
  await expect(villager.page.getByText("Saved tonight")).toHaveCount(0);
  await expect(wolf.page.locator("body")).not.toHaveClass(/night/);
  await expect(seer.page.locator(".roster")).not.toContainText("Werewolf"); // roles stay hidden by day
  await seer.page.getByRole("button", { name: "Tap to see your role" }).click();
  await expect(seer.page.locator(".strip")).toContainText(`${wolf.name} is a werewolf!`);
  await expect(seer.page.getByRole("button", { name: "What does my role do?" })).toBeVisible();
  await witch.page.getByRole("button", { name: "Tap to see your role" }).click();
  await expect(witch.page.locator(".strip")).toContainText("Potions left: poison");
  // By day, anyone can look at the game's roles and what each does.
  const reminder = villager.page.locator(".dayRoles");
  await reminder.getByText("Roles in this game: who does what").click();
  await expect(reminder.locator(".roleItem b")).toHaveText(["Werewolf", "Seer", "Witch", "Villager"]);
  await expect(reminder).toContainText("One potion saves the werewolves' victim");
  await expect(host.locator(".dayRoles")).toBeVisible(); // the mayor too
  await host.getByRole("button", { name: "Start the vote" }).click();

  // Everyone but the wolf nominates the wolf, then votes them out.
  for (const x of players) await expect(x.page.getByRole("heading", { name: "Who should we vote on?" })).toBeVisible();
  await expect(reminder.locator(".roleItem")).toHaveCount(4); // still open through the day's stages
  for (const x of [seer, witch, villager]) await choice(x.page, wolf.name).click();
  await wolf.page.getByRole("button", { name: "Nobody" }).click();
  for (const x of players) await expect(x.page.getByRole("heading", { name: "Vote: who is out?" })).toBeVisible();
  for (const x of [seer, witch, villager]) await choice(x.page, wolf.name).click();
  await wolf.page.getByRole("button", { name: "No one" }).click();

  for (const page of everyone) await expect(page.getByRole("heading", { name: "The village wins!" })).toBeVisible();
  await expect(villager.page.locator(".roster li", { hasText: wolf.name })).toContainText("Werewolf · voted out on day 1");
  await host.getByRole("button", { name: "New game" }).click();
  for (const x of players) await expect(x.page.getByText("Waiting for the host to deal")).toBeVisible();
  await expect(host.locator(".roster li")).toHaveCount(4); // everyone keeps their name for the next game
  expect(p.errors).toEqual([]);
});

test("Werewolf with the app as the mayor: a shared screen, and the night runs by itself", async ({ phones: p, request }) => {
  await needsServerVersion(request, 5);
  const { host, players } = await wolvesGame(p, ["Erdene", "Gerel", "Khulan", "Nomin"], "The app");
  await host.getByRole("button", { name: "This is a shared screen (TV)" }).click();
  await expect(host.getByRole("button", { name: "Play on this device too" })).toBeVisible();
  await host.getByRole("button", { name: "Deal the cards" }).click();
  await expect(host.locator(".call")).toHaveText("Everyone, look at your card.");
  const { wolf, seer, witch, villager } = await lookAtCards(players);
  await host.getByRole("button", { name: "Start the night" }).click();

  await expect(host.locator(".call")).toHaveText("Everyone closes their eyes");
  for (const x of players) await expect(x.page.locator(".sleep")).toBeVisible();
  // After a few seconds the app wakes the wolves: only the wolf's phone shows a choice, with a clock.
  await expect(wolf.page.getByText("Choose who to kill")).toBeVisible({ timeout: 15_000 });
  await expect(wolf.page.locator(".clock")).toHaveText(/^0:\d\d$/);
  await expect(host.locator(".call")).toHaveText("The werewolves are awake");
  for (const x of [seer, witch, villager]) await expect(x.page.locator(".sleep")).toBeVisible();
  await expect(host.getByRole("button", { name: "Next" })).toHaveCount(0); // nobody hurries the app's night
  expect(p.errors).toEqual([]);
});
