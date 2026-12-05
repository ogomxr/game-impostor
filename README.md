# Ominigames — party games

Games for friends in one room, each on their own phone. Free, no ads, no accounts. English or Mongolian.

- **Impostor** (Тагнуул): everyone gets the same secret word, except the impostor. Each player says one word about it, then everyone votes.
- **Werewolf** (Хүн чоно): the classic party game, like Mafia. At night the werewolves kill someone, the seer checks someone, the doctor protects someone and the witch can save or poison. By day the village talks, nominates suspects and votes one of them out.

The start page lists the games. Pick one, choose its settings (each game remembers its own), and tap **Create game**. The settings page keeps its words short: each choice is a picture or a short label, the chosen one has a tick, and the (i) beside a setting's name opens what it means. Werewolf's roles are tiles, each switched on (a tick) or off (a plus). The arrow at the top left goes back to the start page.

## Starting a game

Each game has its own page, ominigames.vercel.app/impostor and ominigames.vercel.app/werewolf, where the host chooses its settings and creates a game. The game gets a 4-digit code and its own address, such as ominigames.vercel.app/werewolf/4209. Friends scan the QR code, which opens that address, or type the code, and are added to the game automatically.

The host runs the game: only the host deals and moves the game on. When the host taps **End game**, the game ends for everyone and every phone goes back to the start screen.

## Impostor

There are no seats. The lobby shows how many people have joined, and the host taps **Deal the cards** once everyone is in.

After each round the host taps **Next round**, and every phone gets its new card at the same moment; everyone else just waits for it. People who join mid-game get a card from the next round.

Cards stay face down: tap yours to see it, and tap again to hide it, as often as you like. Nobody is told to go first; anyone can start.

Modes: **Classic** (impostor gets no word) and **Undercover** (impostor gets a similar word and doesn't know they're the impostor).

**How to play**, on the setup screen and in the lobby, plays Impostor's rules as a short animated show, read aloud like Werewolf's (below): six friends in a room get their cards, say one word each about Pizza (the impostor bluffs), and vote. Then who wins, the most important part with its own chapter: a caught impostor's one guess at the word decides, and voting out anyone else lets the impostor win. Last, the two modes, how many impostors a game can have, and the next round. Its **Read** tab has the steps of a game as text.

## Werewolf

The classic party game Werewolf (Хүн чоно), of the same family as Mafia. In the code it is called Wolves. Everyone who joins types their name first. The host deals once at least 4 players have names, and the game gives out the roles and keeps the time. Anyone who joins after the deal watches, and plays in the next game.

**Roles.** Werewolf: as many as the host chooses, up to one for 4 to 6 players, two from 7 and three from 10. Then, while there are players for them, the seer, the witch, the hunter, the doctor and the traitor, in that order. Each of these can be switched off; the traitor is off by default. At least one player is always a plain villager (энгийн иргэн).

- **Werewolf** (Хүн чоно): each night, agrees with the other werewolves on someone to kill. The werewolves know each other.
- **Seer** (Зөнч): each night, checks one person and learns whether they're a werewolf.
- **Doctor** (Эмч): each night, protects one person from the werewolves, never the same one two nights running.
- **Witch** (Шулам): sees whom the werewolves chose. One potion saves that person, the other poisons anyone. Each works once per game, and she can use both on the same night.
- **Hunter** (Анчин): when he dies, by night or by vote, he shoots one person, who goes down with him. He has 20 seconds to choose. A hunter who leaves the game first shoots no one.
- **Traitor** (Урвагч): knows the werewolves, but they don't know him. He helps them by talking, and wins with them. When the game checks who has won, he counts with the village.
- **Villager** (Энгийн иргэн): no powers.

**Cards that keep their secret.** Every card looks the same from a step away: the same colours, the same layout, a description about as long as any other, and a role name with as many letters as any other. The name sits among faint letters of no meaning, at a different place on each card; up close its owner reads it easily. A faint drawing of the role (a werewolf, an eye, a cross, a potion, a rifle, a paw print, a ger) is behind the text. Each phone shows only its own role, and roles stay hidden until the game is over.

**The mayor** calls the night and runs the day. The host chooses who it is:

- **The app.** Everyone plays, the host too. The app calls each role at night, keeps the time and counts the votes. The host's device says each call aloud after a soft chime, so players with their eyes closed know when to open them. Only that device makes a sound: a sound from a player's own phone would give their role away. The host can also enter no name and use the device as a shared screen, such as a TV, which shows the calls in large text. Browsers speak with the device's own voices. Without a Mongolian voice, a Russian one reads the Mongolian calls, and without either the chime still plays and the screen shows the words.
- **Me.** The host is the mayor and doesn't play. The mayor's phone shows what to say, everyone's role and every choice, and the mayor taps **Next** to move the night on.

**A round.**

1. **Night.** Everyone closes their eyes. The werewolves wake and choose whom to kill. They see each other's choices and should agree; if they don't, the one most of them chose is killed, and a tie is decided at random. The seer wakes and checks one person. The traitor wakes and sees who the werewolves are. The doctor wakes and protects one person. The witch wakes, sees the werewolves' choice, and can save them, poison someone, both or neither; she can change her mind until she taps **Done**. When the app is the mayor, each turn ends once it's taken, but lasts at least 10 seconds, and at most 30 (45 for the werewolves). The turn of a role that's out still lasts a while, so the night's length gives nothing away.
2. **Morning.** Everyone sees who died, or that nobody did. If the hunter died, he shoots first. The village talks for 1, 2, 3 or 5 minutes (2 by default). The host can start the vote at any time; when the app is the mayor, it starts by itself once the time is up.
3. **Nominations** (20 seconds). Each player names a suspect, or nobody.
4. **Vote** (20 seconds). Each player votes for a nominee, or for no one. The nominee with the most votes is out. If another nominee, or "no one", has as many, nobody is out. Both of these end early once everyone has chosen.
5. **Verdict.** A hunter who was voted out shoots. Then night falls again.

**Who wins.** The village wins once every werewolf is out. The werewolves win once they're as many as everyone else. A hunter's last shot comes first, since it can change who wins. Then every role is shown, and the host can start a new game with the same players.

**Learning the rules.**

- **How to play**, on the setup screen and in the lobby, the only one there, plays the rules as a short animated show over the whole screen (and in full screen, where the browser allows it). A village of ten gets its cards face down, then the three werewolves, who know each other, and the village are shown. Night falls and each role wakes in turn, in the order the game calls them: the werewolves kill from the very first night. Then **Who does what**: the game's roles, a few words each, over the picture. Then a day, and the two ways to win: the most important part, with its own chapter. Its example counts the werewolves against everyone else, 3 against 5, then 4, then 3, when the werewolves win. The captions are a few words each. A voice reads each one aloud, with the device's own voices (Mongolian by a Russian voice where the device has no Mongolian one), and each beat plays on once it has finished; the sound button turns it off, and the page remembers. It is laid out like a video: the chapter's name at the top, the picture in the middle, the caption under it like a subtitle, then a dot for each chapter (the current one fills up as it plays) and back, play and next in the middle. The dots and the arrow keys jump around. The night's calls are said as in the game: by the app, or read out by the host, whichever the game's settings choose. Only the scenes of the roles the game has are shown.
- Its **Read** tab has the same rules as text, for those who'd rather read: how a game goes, step by step (the first night's kill included), **Who does what** in the game, one card for each role, and who wins. The show pauses, and its voice stops, while it is open; **Watch** goes back to where it was.
- **All roles**, a tab on Werewolf's page next to **New game**, lists every role with its drawing, its team, what it does at night and by day, and its scene of the show, then when each side wins (`components/RoleList.tsx`).
- **Roles in this game: who does what**, under each day's screen (the morning, the nominations, the vote and the verdict), opens the roles the game has, how many of each and one line on what each does, to remind everyone. It stays open from one stage of the day to the next. Nothing in it is secret: the game's roles are already on everyone's screen.
- **What does my role do?**, under each card and next to the role by day, opens the player's role: its team, what it does at night and by day, and when it wins. From there **Watch it animated** plays that role's scene of the show, and **Who wins** its chapter on winning, both without the voice: in a game, the room would hear the player's role. The role's name is disguised there too, as on the card.

The roles and rules follow the classic party games Werewolf (Loups-garous de Thiercelieux) and Mafia.

## How it works

This repo is the pages. The game server is its own repo, [omini-game-backend](https://github.com/ogomxr/omini-game-backend): a [Hono](https://hono.dev) app with WebSockets, with the games in Redis. Both run on Vercel, as two projects (see Deploy; both addresses are in `lib/config.ts`).

- **Phones:** each phone in a game keeps a WebSocket open. The server deals the cards and runs the clock.
- **What each phone sees:** only what that phone may know: its own card or role, and the night's choices only to the role that makes them.
- **5-minute limit:** Vercel ends each WebSocket after 5 minutes, so a page opens a new one every 4½ minutes and switches to it without a gap (`components/useRoom.ts`).

The messages between phones and server, and both games' rules, are in `lib/` (`protocol.ts`, `engine.ts`, `words.ts`, `wolves.ts`). The game server keeps an identical copy in its `shared/` folder.

- **Phones that lock or lose signal** keep their place and their card, and rejoin when the screen comes back on. A round dealt while a phone is offline goes to the others (the host sees how many are offline before tapping **Next round**). A phone offline for 15 minutes is taken out of the game; in Werewolf, that player is out.
- **The host** is the phone that created the game. Only the host deals, so nobody can while the host is offline, and the others see that. When the host ends the game, or stays offline for 15 minutes, every phone goes back to the start screen.
- **Leave** takes a player's phone out of the game for everyone. If the phone is offline just then, it keeps trying for a minute.
- **The screen stays on** while you're in a game, so phones don't lock mid-round. This needs HTTPS, so it works once deployed but not on `http://192.168.x.x` during development.
- **Every page has its own address** (`lib/address.ts`, a page for each in `app/`): `/` lists the games, `/impostor` and `/werewolf` are each game's own page, `/join` joins with a code, and a game being played is at `/werewolf/4209`. A code alone, `/4209`, also opens the game, for codes typed in and QR codes from before; the page then shows the game's full address. All of them show the same component (`components/Game.tsx`), which moves between them with the browser's history, so Back and Forward work and nothing reloads. Each page has its own title and description for link previews (`lib/meta.ts`), and `app/sitemap.ts` lists the pages for search engines.
- **Only a game's page keeps a connection open**: the other pages have none. The browser's Back button leaves a game's page without leaving the game: the phone is offline in it, and Forward (or the address) brings it back. QR codes from before (`/?join=CODE`) still work.
- **Reloading a game's page** rejoins it with the same card. Each tab keeps its player id in `sessionStorage`.
- **Pages say which games they can play** when they join. A page left open from before Werewolf finds no game at a Werewolf code, rather than joining a game it can't show. Reloading it fixes that.
- **Games survive the game server restarting** or being redeployed: they are in Redis. A game nobody changes for 2 hours is deleted.

## Run locally

```bash
npm install
npm run dev
```

The game server must be next to this folder. Clone it once:

```bash
git clone git@github.com:ogomxr/omini-game-backend.git ../omini-game-backend
```

`npm run dev` then starts:
- the pages on http://localhost:3000
- the game server on port 8787, with the games in memory (the first time, it also installs the server's packages)

Both reload when you edit them. To put the server somewhere else, set `GAME_SERVER_DIR`.

To join from your phone, use the "On your Wi-Fi" address it prints, for example `http://192.168.1.20:3000`. Your phone must be on the same Wi-Fi.

## Tests

```bash
npm test                # rules, word list, translations, production settings (a few seconds)
npm run test:e2e        # real browsers play full games against a production build and the game server next to this folder (about a minute)
npm run check           # type check + all of the above: run this before pushing
npm run test:live       # the browser tests against the live site and its game server
```

The first time, install the test browser: `npx playwright install chromium`.

- `test/rules.test.ts`: impostor limits, cards per mode, word list checks (both languages filled in, no repeats), and English/Mongolian text.
- `test/wolves.test.ts`: Werewolf's rules: how many werewolves, the roles dealt, the night's turns, the werewolves' choice, the vote, who wins, names, settings.
- `test/address.test.ts`: the site's addresses: each game's own page, a game being played at its game's name and code or at its code alone, and anything else being no page.
- `test/shows.test.ts`: both games' rules as players learn them. Every beat of the animated rules has its caption in both languages (and in Werewolf one for each mayor where they differ), no longer than 100 characters as they are read aloud. In Werewolf, each role has its rules and its scene, the mayor's calls are the game's own lines, a game's show leaves out the roles it doesn't have, and the pictures of who wins agree with the game's rule. In Impostor, the show's words are a pair from the word list that no clue gives away, the one caught has the most votes, who wins follows the guess, and the cards are the game's own for each mode.
- `test/config.test.ts`: the production settings agree. It checks that:
  - the game server address built into the pages is a Vercel project's
  - a production build of the pages waits for its game server
  - the files in `lib/` that the game server shares are the same in omini-game-backend's `shared/` (skipped if that folder isn't next to this one; never skipped in CI)
- The game server's own tests, with fake phones over real WebSockets, are in omini-game-backend.
- `e2e/game.spec.ts`: browser "phones" play through real games: the start page's list of games and their saved settings, each game's own page (with Back and Forward, its title, and addresses that are no page), a game's address naming its game, joining, the host dealing every round, leaving, the host ending the game, game addresses, reloads, a game that has ended, small screens, modes, languages, 4-digit codes, wrong codes, an unreachable server, and three games played at once (each keeps its own players and rounds, and ending one ends no other). In Werewolf they check the page's All roles tab (every role, its team, what it does, its scene, in both languages), that every card's name is as long as any other, play a whole game with the host as the mayor (the witch saves the werewolves' choice, after reading what her role does and watching its scene; by day, the game's roles and what each does stay open through the day's stages), start one with the app as the mayor on a shared screen, and play through the animated rules' chapters and their sound button. The settings page shows its choices as pictures with a tick, the meaning of each setting behind its (i), and Back in the top bar. Impostor's animated rules play from its page and its lobby: the clues, who wins after the guess or a wrong vote, and Undercover's card. Speech is silent in these tests. The first two tests check that the pages connect to the game server address built into them, and that the server answers, can reach its games, and accepts the site's pages.

GitHub Actions runs all of this on every push and pull request (`.github/workflows/ci.yml`), against omini-game-backend's `main`. After every push to `main`, `.github/workflows/live.yml` waits for Vercel's deploys, then plays games on the live site (`npm run test:live`). If that fails, GitHub emails you.

The game server says which version of the game it plays at `/version` (`GAME_VERSION` in `lib/protocol.ts`). When you change how the game server plays, raise `GAME_VERSION`.
- A production build of the pages then waits until the live game server plays it (see Deploy).
- The live tests a game server can't pass yet are skipped.

**Changing a shared file** (`lib/protocol.ts`, `engine.ts`, `words.ts`, `wolves.ts`):
1. Change it here.
2. Run `npm run sync-shared` in omini-game-backend.
3. Push omini-game-backend first, then this repo.

## Deploy

The pages and the game server are two **Vercel** projects. Both addresses are in `lib/config.ts`:

- site: `https://ominigames.vercel.app` (Vercel project "omini-game-web", this repo; also at its own `https://omini-games.vercel.app`)
- game server: `https://omini-game-backend.vercel.app` (Vercel project "omini-game-backend", from the [omini-game-backend](https://github.com/ogomxr/omini-game-backend) repo; its README says how to create it)

If the game server's project gets another address, put it in `GAME_SERVER_URL` in `lib/config.ts` and push. To try a different server without changing code, set `NEXT_PUBLIC_GAME_SERVER_URL` in the pages' project and redeploy.

The game server only accepts pages from the sites in its `SITES` list (its `src/origins.ts`): this site and its Vercel preview builds. If you add a custom domain, add it there and to `SITE_URL`.

**Pushes to `main` go live:** Vercel deploys the pages.
- A production build waits up to 10 minutes until the game server is running and plays the pages' version of the game.
- If it isn't, the build fails, so the last good site stays up rather than pages no game server can play. Redeploy the pages once the game server is up.

**If the live game doesn't connect:**
1. Open https://omini-game-backend.vercel.app/healthz. If it doesn't say `ok`, see omini-game-backend's README.
2. Run `npm run test:live`. Its first two tests say what's wrong: pages built for another server address, no game server, or the server refusing the site.

The QR code always uses the address the site is opened on, so it keeps working with a custom domain.

## Edit the words or text

- Words: `lib/words.ts`. Each entry is a pair of similar words, each word as `[English, Mongolian]`. Undercover gives the impostor the other word in the pair.
- Screen text in English and Mongolian: `lib/i18n.ts`, and Werewolf's own in `lib/i18n-wolves.ts` (also what the app says aloud at night). Werewolf's card drawings: `components/RoleArt.tsx`.
- The rules as players learn them: the animated rules' captions (and Werewolf's role rules) in `lib/i18n-rules.ts`, one caption per beat; what each beat shows in `lib/wolves-show.ts` and `lib/impostor-show.ts`; the drawings in `components/WolvesShow.tsx` and `components/ImpostorShow.tsx`, played by `components/RulesShow.tsx` (timing, voice, chapters, full screen). The captions are read aloud, so keep them short.
- Rules shared by phones and server: Impostor's in `lib/engine.ts` (impostor limits, what goes on a card), Werewolf's in `lib/wolves.ts` (how many werewolves, the roles dealt, the night's turns, the vote, who wins). Messages between phones and server: `lib/protocol.ts`. After changing any of these, run `npm run sync-shared` in omini-game-backend. How the server keeps and runs a game is in omini-game-backend's `src/`.

## Stack

Next.js 16 (App Router), React 19, TypeScript. Game server (omini-game-backend): Hono on Node with `ws` WebSockets, Redis (ioredis), on Vercel Functions. Font: Rubik (self-hosted, includes Mongolian Cyrillic). QR codes: qrcode-generator. The night's calls: the browser's own speech (Web Speech API) and a chime made with Web Audio.
