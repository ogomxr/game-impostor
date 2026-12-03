# Impostor — word party game

Everyone gets the same secret word, except the impostor. Each player says one word about it, then everyone votes.
Free, no ads, no accounts. English or Mongolian.

## How to play

Everyone uses their own phone. The host creates a game and gets a 4-character code and a QR code. Friends scan the QR code (or type the code) and are added to the game automatically. There are no seats. The lobby shows how many people have joined, and the host taps **Deal the cards** once everyone is in.

After each round, everyone taps **Next round**. When the last person taps, every phone gets its new card at the same moment. People who join mid-game get a card from the next round.

Modes: **Classic** (impostor gets no word), **With hint** (impostor gets a similar word as a hint), **Undercover** (impostor gets a similar word and doesn't know they're the impostor).

## How it works

The game server (`server.ts`) is a Node process running [socket.io](https://socket.io). In production the pages are on Vercel and the game server is on Render (see Deploy). Locally, one process serves both. Each phone keeps a socket connection open. The server keeps each game in memory, deals the cards, and sends each phone only its own card.

- **Phones that lock or lose signal** keep their place and their card. The game waits for them, and they rejoin when the screen comes back on. If someone has really left, the players who are ready get a **Don't wait for the offline player** button.
- **The screen stays on** while you're in a game, so phones don't lock mid-round. This needs HTTPS, so it works once deployed but not on `http://192.168.x.x` during development.
- **Reloading the page** rejoins the same game with the same card. The tab remembers its game in `sessionStorage`.
- **Games are lost when the server restarts.** Start a new game after a deploy.

## Run locally

```bash
npm install
npm run dev
```

Open http://localhost:3000. To join from your phone, use the "On your Wi-Fi" address that `npm run dev` prints, for example `http://192.168.1.20:3000`. Your phone must be on the same Wi-Fi.

`npm run dev` reloads pages when you edit them. If you edit `server/rooms.ts` or `server.ts`, stop it and run it again.

## Tests

```bash
npm test                # rules, word list, translations, and the game server with fake phones (about 1 s)
npm run test:e2e        # real browsers play full games against a production build (about 20 s)
npm run test:e2e:split  # the same, with pages and game server on separate addresses, as in production
npm run check           # type check + all of the above: run this before pushing
```

The first time, install the test browser: `npx playwright install chromium`.

- `test/rules.test.ts`: impostor limits, cards per mode, word list checks (both languages filled in, no repeats), and English/Mongolian text.
- `test/rooms.test.ts`: the socket server over real websockets. It covers joining, dealing, every mode, next round, late joiners, dropped phones, skipping offline players, leaving, malformed messages, and which sites may connect. It also checks that no phone receives another player's card.
- `e2e/game.spec.ts`: four browser "phones" play through a real game, plus checks for reloads, small screens, languages, wrong codes and an unreachable server.

GitHub Actions runs all of this on every push and pull request (`.github/workflows/ci.yml`). Render deploys a push only after those checks pass.

**Check the live site.** Point the browser tests at production:

```bash
E2E_BASE_URL=https://ominigames.vercel.app E2E_SERVER_URL=https://impostor-server.onrender.com npm run test:e2e
```

The first test fails with a clear message in two cases: the game server isn't running, or it refuses the site's pages because `ALLOWED_ORIGINS` is wrong.

## Deploy

The pages are on **Vercel**, and the game server runs on **Render** (free, no credit card). Vercel can serve the pages but never runs `server.ts`, so it can't hold the games.

**1. Game server on Render.** The repo includes a `render.yaml` for it.

1. Push to GitHub.
2. In [Render](https://render.com), choose **New → Blueprint**, connect GitHub, and pick this repo. Click **Apply**.
3. When it's live, open `https://<your-service>.onrender.com/healthz`. It should say `ok`. Copy the service address.

The server only accepts pages from `ALLOWED_ORIGINS`, which `render.yaml` sets to `https://ominigames.vercel.app` and its preview builds. If you add a custom domain, add it there too, in Render's **Environment** settings.

**2. Pages on Vercel.** In the Vercel project, go to **Settings → Environment Variables** and add `NEXT_PUBLIC_GAME_SERVER_URL` = the Render address, for example `https://impostor-server.onrender.com`. Then **redeploy**: the address is built into the pages, so it only takes effect after a new deploy.

Pushes to `main` then redeploy both. Render waits until CI passes.

**Limits.** Run a single Render instance, because games live in that one server's memory. A free Render service sleeps after about 15 minutes without visitors. The page wakes it as soon as someone opens the site, but waking takes up to a minute; until then phones show "Can't reach the game server. Trying again…" and connect by themselves once it's up. Any game left open when the server went to sleep is gone.

**Everything on one host.** `npm run build && npm start` serves pages and game server together on one address. Use this on Render (build `npm ci --include=dev && npm run build`, start `npm start`) if you'd rather not use Vercel. Then leave `NEXT_PUBLIC_GAME_SERVER_URL` and `ALLOWED_ORIGINS` unset.

The QR code always uses the address the site is opened on, so it keeps working with a custom domain.

## Edit the words or text

- Words: `lib/words.ts`. Each entry is a pair of similar words, each word as `[English, Mongolian]`. Undercover and Hint modes give the impostor the other word in the pair.
- Screen text in English and Mongolian: `lib/i18n.ts`.
- Rules shared by phones and server (impostor limits, what goes on a card): `lib/engine.ts`. Rooms and dealing: `server/rooms.ts`. Messages between phones and server: `lib/protocol.ts`.

## Stack

Next.js 16 (App Router), React 19, TypeScript, socket.io, run with tsx. Font: Rubik (self-hosted, includes Mongolian Cyrillic). QR codes: qrcode-generator.
