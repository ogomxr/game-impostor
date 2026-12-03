# Impostor — word party game

Everyone gets the same secret word, except the impostor. Each player says one word about it, then everyone votes.
Free, no ads, no accounts. English or Mongolian.

## How to play

Everyone uses their own phone. The host creates a game and gets a 4-character code and a QR code. Friends scan the QR code (or type the code) and are added to the game automatically. There are no seats. The lobby shows how many people have joined, and the host taps **Deal the cards** once everyone is in.

After each round, everyone taps **Next round**. When the last person taps, every phone gets its new card at the same moment. People who join mid-game get a card from the next round.

Modes: **Classic** (impostor gets no word), **With hint** (impostor gets a similar word as a hint), **Undercover** (impostor gets a similar word and doesn't know they're the impostor).

## How it works

The app runs on one Node server (`server.ts`) that serves the Next.js pages and a [socket.io](https://socket.io) game server on the same port. Each phone keeps a socket connection open. The server keeps each game in memory, deals the cards, and sends each phone only its own card.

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
npm test            # rules, word list, translations, and the game server with fake phones (about 1 s)
npm run test:e2e    # real browsers play full games against a production build (about 30 s)
npm run check       # type check + both of the above: run this before pushing
```

The first time, install the test browser: `npx playwright install chromium`.

- `test/rules.test.ts`: impostor limits, cards per mode, word list checks (both languages filled in, no repeats), and English/Mongolian text.
- `test/rooms.test.ts`: the socket server over real websockets. It covers joining, dealing, every mode, next round, late joiners, dropped phones, skipping offline players, leaving, and malformed messages. It also checks that no phone receives another player's card.
- `e2e/game.spec.ts`: four browser "phones" play through a real game, plus checks for reloads, small screens, languages, wrong codes and an unreachable server.

GitHub Actions runs all of this on every push and pull request (`.github/workflows/ci.yml`). Render deploys a push only after those checks pass.

**Check a live deploy.** Point the browser tests at the live site:

```bash
E2E_BASE_URL=https://your-game.onrender.com npm run test:e2e
```

The first test fails straight away if the site serves only the pages without the game server, as happens on Vercel.

## Deploy

The game server needs a host that keeps a Node process running with WebSockets. **Vercel won't work.** It builds and serves the pages, but never runs `server.ts`, so phones get stuck on "Can't reach the game server". Render, Railway and Fly.io all work.

**Render (free, no credit card).** The repo includes a `render.yaml`:

1. Push to GitHub.
2. In [Render](https://render.com), choose **New → Blueprint**, connect GitHub, and pick this repo.
3. Click **Apply**. The first build takes a few minutes. Your game is then at `https://impostor-xxxx.onrender.com`.

Pushes to `main` redeploy automatically. To set it up by hand instead, create a **Web Service** with build command `npm ci --include=dev && npm run build` and start command `npm start`.

The server listens on the `PORT` the host provides. Run a single instance: games live in that one server's memory. A free Render service sleeps after about 15 minutes without visitors. The next visit then takes up to a minute to load, and any game in progress when it went to sleep is gone.

The QR code always uses the domain the site is opened on, so it keeps working if you add a custom domain.

## Edit the words or text

- Words: `lib/words.ts`. Each entry is a pair of similar words, each word as `[English, Mongolian]`. Undercover and Hint modes give the impostor the other word in the pair.
- Screen text in English and Mongolian: `lib/i18n.ts`.
- Rules shared by phones and server (impostor limits, what goes on a card): `lib/engine.ts`. Rooms and dealing: `server/rooms.ts`. Messages between phones and server: `lib/protocol.ts`.

## Stack

Next.js 16 (App Router), React 19, TypeScript, socket.io, run with tsx. Font: Rubik (self-hosted, includes Mongolian Cyrillic). QR codes: qrcode-generator.
