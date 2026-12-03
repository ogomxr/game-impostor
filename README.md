# Impostor — word party game

Everyone gets the same secret word, except the impostor. Each player says one word about it, then everyone votes.
Free, no ads, no accounts. English, Mongolian, or both.

## Ways to play

- **Everyone uses their own phone.** The host sets up a game and gets a 6-character code and a QR code. Friends scan the QR code (or type the code), then each picks a different seat number. Every phone works out the same word and impostor on its own, so there is no server or database.
- **Pass one phone around.** Each player taps to see their card, hides it, and passes the phone on.

Modes: **Classic** (impostor gets no word), **With hint** (impostor gets a similar word as a hint), **Undercover** (impostor gets a similar word and doesn't know they're the impostor).

## Run locally

```bash
npm install
npm run dev
```

Open http://localhost:3000. To test joining from your phone on the same Wi-Fi, use your computer's local IP address, for example `http://192.168.1.20:3000`.

## Deploy to Vercel

1. Push this folder to a new GitHub repo.
2. In Vercel, click **Add New → Project**, import the repo, and click **Deploy**. The default Next.js settings work as they are.

Or from this folder: `npx vercel` (preview) and `npx vercel --prod`.

The QR code always uses the domain the site is opened on, so it keeps working if you add a custom domain.

## Edit the words or text

- Words: `lib/words.ts`. Each entry is a pair of similar words, each word as `[English, Mongolian]`. Undercover and Hint modes give the impostor the other word in the pair.
- Screen text in English and Mongolian: `lib/i18n.ts`.
- Game logic (codes, dealing): `lib/engine.ts`.

When you change the word list, everyone in a game needs the same version of the site. They will be after a deploy, but a game started before a deploy can show different words to phones that load the site after it.

## Stack

Next.js 16 (App Router), React 19, TypeScript. Font: Rubik (self-hosted, includes Mongolian Cyrillic). QR codes: qrcode-generator.
