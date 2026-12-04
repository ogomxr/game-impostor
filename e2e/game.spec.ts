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

// The start page: Ominigames' list of games, each a button that opens its settings.
const home = (page: Page) => page.getByRole("heading", { level: 1, name: "Ominigames" });
const impostor = (page: Page) => page.getByRole("button", { name: /^Impostor/ });
const thieves = (page: Page) => page.getByRole("button", { name: /^Thieves & Police/ });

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
  await expect(home(friend)).toBeVisible();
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
  // Settings saved while the With hint mode existed come back as Classic.
  await page.evaluate(() => localStorage.setItem("impostor-v3", JSON.stringify({ setup: { impostors: 2, category: 0, mode: 1 } })));
  await page.reload();
  await impostor(page).click();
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
  await expect(page.locator(".game b")).toHaveText(["Тагнуул", "Хулгайч цагдаа"]);
  await page.reload();
  await expect(page.locator(".game b")).toHaveText(["Тагнуул", "Хулгайч цагдаа"]);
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
  await impostor(page).click();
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

test("the start page lists the games, and each remembers its settings", async ({ phones: p }) => {
  const page = await p.open();
  await expect(home(page)).toBeVisible();
  await expect(page.locator(".game b")).toHaveText(["Impostor", "Thieves & Police"]);
  await thieves(page).click();
  await expect(page.locator(".brand")).toHaveText("Thieves & Police");
  await expect(page.getByRole("button", { name: "The app" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Me", exact: true }).click();
  await expect(page.getByText("You read out the calls")).toBeVisible();
  await page.getByRole("button", { name: "Doctor" }).click();
  await page.getByRole("button", { name: "3 min" }).click();
  await page.reload();
  await thieves(page).click();
  await expect(page.getByRole("button", { name: "Me", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Doctor" })).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByRole("button", { name: "3 min" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Back" }).click();
  await impostor(page).click();
  await expect(page.locator(".brand")).toHaveText("Impostor");
  expect(p.errors).toEqual([]);
});

// ---- Thieves & Police

type Seat = { page: Page; name: string };

// The row for this player among the choices. Rows also list who chose them, so by the name a row starts with.
const choice = (page: Page, name: string) => page.getByRole("button", { name: new RegExp(`^${name}( |$)`) });

// A Thieves & Police game: the host creates it, and friends join by its link and enter their names.
async function thievesGame(p: Phones, names: string[], mayor: "The app" | "Me") {
  const host = await p.open();
  await thieves(host).click();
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

// Each player looks at their card: who has which role. 4 players get one each of these.
async function lookAtCards(players: Seat[]) {
  const roles: Record<string, Seat> = {};
  for (const seat of players) {
    await seat.page.getByRole("button", { name: "Tap to see your card" }).click();
    roles[(await seat.page.locator(".front .big").textContent())!] = seat;
  }
  expect(Object.keys(roles).sort()).toEqual(["Citizen", "Doctor", "Police", "Thief"]);
  return { thief: roles.Thief, police: roles.Police, doctor: roles.Doctor, citizen: roles.Citizen };
}

test("Thieves & Police: a whole game, with the host as the mayor", async ({ phones: p, request }) => {
  await needsServerVersion(request, 4);
  const { host, players } = await thievesGame(p, ["Ariun", "Bold", "Chimeg", "Dorj"], "Me");
  await expect(host.getByLabel("Your name")).toHaveCount(0); // the mayor doesn't play
  await host.getByRole("button", { name: "Deal the cards" }).click();
  const { thief, police, doctor, citizen } = await lookAtCards(players);
  const everyone = [host, ...players.map((x) => x.page)];
  // The mayor sees every role; nobody else does.
  await expect(host.locator(".roster li", { hasText: thief.name })).toContainText("Thief");
  await expect(host.locator(".roster li", { hasText: police.name })).toContainText("Police");
  await host.getByRole("button", { name: "Start the night" }).click();

  // The night: the mayor reads out each call and moves on with Next.
  await expect(host.locator(".say")).toContainText("The city sleeps.");
  for (const x of players) await expect(x.page.locator(".sleep")).toBeVisible();
  await expect(thief.page.locator("body")).toHaveClass(/night/);
  await host.getByRole("button", { name: "Next" }).click();
  await expect(host.locator(".say")).toContainText("Thieves, wake up");
  await choice(thief.page, citizen.name).click();
  await expect(host.locator(".roster li", { hasText: thief.name }).first()).toContainText(`→ ${citizen.name}`);
  await expect(police.page.locator(".sleep")).toBeVisible();
  await host.getByRole("button", { name: "Next" }).click();
  await expect(host.locator(".say")).toHaveText(/Thieves, sleep\. Police, wake up/);
  await expect(thief.page.locator(".sleep")).toBeVisible();
  await choice(police.page, thief.name).click();
  await police.page.getByRole("button", { name: `Check ${thief.name}` }).click();
  await expect(police.page.locator(".check")).toHaveText(`${thief.name} is a thief!`);
  await expect(host.locator(".check")).toHaveText(`${thief.name} is a thief!`);
  await host.getByRole("button", { name: "Next" }).click();
  await expect(host.locator(".say")).toContainText("Doctor, wake up");
  await choice(doctor.page, citizen.name).click();
  await expect(host.getByText(`Heals: ${citizen.name}`)).toBeVisible();
  await host.getByRole("button", { name: "Wake the city" }).click();

  // Day 1: the doctor saved the thieves' choice. Only the mayor knows.
  for (const page of everyone) await expect(page.locator(".news")).toHaveText("Nobody died tonight.");
  await expect(host.locator(".say")).toContainText("Doctor, sleep. City, wake up.");
  await expect(host.getByText(`The doctor saved ${citizen.name}.`)).toBeVisible();
  await expect(citizen.page.getByText("The doctor saved")).toHaveCount(0);
  await expect(thief.page.locator("body")).not.toHaveClass(/night/);
  await expect(police.page.locator(".roster")).not.toContainText("Thief"); // roles stay hidden by day
  await police.page.getByRole("button", { name: "Tap to see your role" }).click();
  await expect(police.page.locator(".strip")).toContainText(`${thief.name} is a thief!`);
  await host.getByRole("button", { name: "Start the vote" }).click();

  // Everyone but the thief nominates the thief, then votes them out.
  for (const x of players) await expect(x.page.getByRole("heading", { name: "Who should we vote on?" })).toBeVisible();
  for (const x of [police, doctor, citizen]) await choice(x.page, thief.name).click();
  await thief.page.getByRole("button", { name: "Nobody" }).click();
  for (const x of players) await expect(x.page.getByRole("heading", { name: "Vote: who is out?" })).toBeVisible();
  for (const x of [police, doctor, citizen]) await choice(x.page, thief.name).click();
  await thief.page.getByRole("button", { name: "No one" }).click();

  for (const page of everyone) await expect(page.getByRole("heading", { name: "The city wins!" })).toBeVisible();
  await expect(citizen.page.locator(".roster li", { hasText: thief.name })).toContainText("Thief · voted out on day 1");
  await host.getByRole("button", { name: "New game" }).click();
  for (const x of players) await expect(x.page.getByText("Waiting for the host to deal")).toBeVisible();
  await expect(host.locator(".roster li")).toHaveCount(4); // everyone keeps their name for the next game
  expect(p.errors).toEqual([]);
});

test("Thieves & Police with the app as the mayor: a shared screen, and the night runs by itself", async ({ phones: p, request }) => {
  await needsServerVersion(request, 4);
  const { host, players } = await thievesGame(p, ["Erdene", "Gerel", "Khulan", "Nomin"], "The app");
  await host.getByRole("button", { name: "This is a shared screen (TV)" }).click();
  await expect(host.getByRole("button", { name: "Play on this device too" })).toBeVisible();
  await host.getByRole("button", { name: "Deal the cards" }).click();
  await expect(host.locator(".call")).toHaveText("Everyone, look at your card.");
  const { thief, police, doctor, citizen } = await lookAtCards(players);
  await host.getByRole("button", { name: "Start the night" }).click();

  await expect(host.locator(".call")).toHaveText("Everyone closes their eyes");
  for (const x of players) await expect(x.page.locator(".sleep")).toBeVisible();
  // After a few seconds the app wakes the thieves: only the thief's phone shows a choice, with a clock.
  await expect(thief.page.getByText("Choose who to kill")).toBeVisible({ timeout: 15_000 });
  await expect(thief.page.locator(".clock")).toHaveText(/^0:\d\d$/);
  await expect(host.locator(".call")).toHaveText("The thieves are awake");
  for (const x of [police, doctor, citizen]) await expect(x.page.locator(".sleep")).toBeVisible();
  await expect(host.getByRole("button", { name: "Next" })).toHaveCount(0); // nobody hurries the app's night
  expect(p.errors).toEqual([]);
});
