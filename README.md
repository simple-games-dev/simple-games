# 🎲 Simple Games

Board games you can play in your browser — no installs. Invite-only: sign in with Google or email, and the owner approves each new account. Make a room, send the code to a friend, and play. Or just pass one device around the table.

**▶ Play:** https://simple-games-dev.github.io/simple-games/

---

## The games

| | Game | Players | What's it about? |
|---|---|---|---|
| 🦪 | **[Tidepool](games/tidepool/)** | 2 | There is no board: hexagonal sea creatures grow into one living reef. Crabs climb, shrimp leap, eels slip around the edge, seahorses take exactly three steps and urchins never budge. Close all six sides of the rival's Pearl to win. 15–25 minutes. |
| ⚡ | **[Live Wire](games/livewire/)** | 2 | Place one node a turn and wire your two glowing sides together before your rival does. A hex board can't fill up without someone getting through, so there are no draws. Swap rule keeps the first move fair. 5–10 minutes. |
| 🔥 | **[Embers](games/embers/)** | 2 | Slide a piece like a chess queen, then throw an ember that burns a square for good. Nothing is ever captured: the player who can't move loses. About 10 minutes. |
| 🧱 | **[Brink](games/brink/)** | 2–4 | Two steps a turn on a floating platform. Line your pieces up to shove rivals over the edge, and get off the cracks before the ring crumbles. Last one standing wins. |
| 🌟 | **[Supernova](games/supernova/)** | 2–4 | Add one orb a turn. Overload a star and it bursts into its neighbours and steals them, which can set off a whole chain reaction. Last colour on the board wins. |
| 🎲 | **[Liar's Cove](games/liars-cove/)** | 2–6 | Everyone rolls in secret, then bids on how many of a face are under *all* the cups (stars are wild). Raise, call "Liar!" or call "Spot on!". Wrong calls cost a die; the last pirate with dice wins. Based on the traditional tavern dice game. |
| 💼 | **[Honor Among Thieves](games/heist/)** | 3–6 | The Boss splits each job's loot; the whole crew votes in secret. No deal shrinks the loot and passes the hat. One double-cross per game steals from the Boss, but two on the same deal bring the cops. Secret grudges add a bonus. Most gold wins. |
| 💎 | **[Gem Merchants](games/merchants/)** | 2–4 | Collect gems, buy cards that make your next purchases cheaper, and attract nobles. First to 15 prestige triggers the final round. |
| 🗼 | **[Ascent](games/ascent/)** | 2–3 | Climb three storeys or be the last builder standing. Move, build, and out-think your rivals on a 3D tower board. |
| 🌿 | **[Hedgerow](games/hedgerow/)** | 2–4 | Race your pawn across the garden — or drag hedges onto the board to slow everyone else down. You can never trap a player completely. |
| 👻 | **[Ghosts](games/ghosts/)** | 2 | Each side has good and poisoned ghosts, and only you know which is which. Capture the wrong one and you lose your own. Get a good ghost across to win. |
| 🏝️ | **[Colonist](games/colonist/)** | 2–4 | Settle the island, trade with friends, build roads and cities, and race to 10 points. |
| ♞ | **[Tempo Chess](games/chess/)** | 2 | Chess with a clock. Premoves, move highlights, sudden-death finish. |

Online rooms disappear on their own about an hour after the last move.

## How the repo is laid out

```
index.html            the main page (game cards)
images/               card pictures for the main page
shared/
  firebase-config.js  Firebase + GIPHY settings — the ONLY place they live
  boot.js             loads config, Firebase and (optionally) Three.js, then sg.js
  sg.js               shared code: rooms, seats, chat + GIFs, turn timer, room cleanup
  sg.css              shared look (navy/amber theme, chat panel, buttons)
  sg-setup.js         the ONE "New game" screen + the table rules every game follows (see below)
  sg-fx.js            shared visual effects: living background, sparks, turn banners, who-goes-first cards, win card
  sg-cards.js         cards, gems and dice that fly, flip and slam (every game uses it, see "Cards and effects")
  sg-table*.js        the whole "table" around a standard-shape game: menu, same-device setup, online
                      rooms, lobby, seats, timer, computer seats, rematch (three flavours, listed below)
games/
  ascent/index.html   one folder per game — only that game's rules and drawing
  ascent/logic.js     Ascent's rules in the standard game shape (see below)
  livewire/  embers/  tidepool/  logic.js (rules) + ai.js (computer player) + index.html (board only, uses sg-table.js)
  brink/ supernova/   logic.js (rules) + ai.js (computer player, also runs in Node) + index.html (board only, uses sg-table-multi.js)
  liars-cove/  heist/ party games: logic.js (rules + computer player) and index.html (screen only), uses sg-table-party.js
  merchants/          index.html (whole game) + logic.js (its rules in the standard shape, for Node) + net.js / net-weights.js (the learned Expert player)
  chess/  colonist/  ghosts/  hedgerow/
firestore.rules       security rules to publish in the Firebase console
FIREBASE_SETUP.md     one-time Firebase checklist (rules, key restriction, App Check)
```

```
shared/sg-table.js    the whole table around a board for two-player standard-shape games (Live Wire, Embers, Tidepool): menus, rooms, lobby, seats, timer, bots, rematch
shared/sg-table-multi.js  the same for 2–4 player turn-based games (Brink, Supernova): adds colours, chat, reactions, stats, How-to-play sheet
shared/sg-table-party.js  the same for party games (Liar's Cove, Honor Among Thieves): same-device play with a
                      "pass the device" screen for secrets, simultaneous moves, online rooms + lobby, computer players, timers, rematch
shared/sg-live.js     sound, vibration, "your turn" alerts, emoji reactions, rematch vote, stats, app install
manifest.webmanifest  \ makes the site installable ("Add to home screen")
sw.js                 /  and lets the last pages you saw open offline
tools/bot-tune.py     self-play tuner for the Gem Merchants computer player
tools/merchants-nn/   trains the learned Gem Merchants player (Node plays the games, JAX learns)
tools/check-rules.js  plays random games with any logic.js in the standard shape to catch rule bugs
```

Everything is plain HTML/CSS/JS with no build step. Change `shared/sg.js` (chat, timer, rooms) or `shared/sg.css` once and every game gets it.

## Same rules in every game

Every game, whatever its rules, sits down at the table the same way (`shared/sg-setup.js`):

- **Who goes first is random** for the first game. Every game after that (Play again, or a new game with the same table), **the next player starts**; with two players that is simply the other player. Online rooms follow the same rule through `SG.assignSides`. A short dice animation announces who goes first.
- **Nicknames are prefilled and editable.** Player 1 is your saved name (or your account's first name), the others are the names used last time on this device; computer players get their own names, which you can change too. Online, the name you used last is filled in when you take a seat.
- **One "New game" screen**: number of players, opponents (people, or an Easy / Normal / Hard computer), one row per player with colour and name, the game's own options, the turn timer, Back / Start game.

A game page fills a card with `SG.localSetup({...})` and gets `{players:[{name,color,bot}], bot, timer, opts}` back with the players already in play order. `SG.localSetup.again(key)` starts the next game with the next player first.

## Visual effects

`shared/sg-fx.js` is loaded on every page and needs nothing else. Every page gets a slowly drifting starfield background, sparks where you tap the board, ripples and light sweeps on buttons, a banner when the turn passes, the dice reveal of the first player, and a glowing win card next to the fireworks. Games call `SG.fx.hit()`, `SG.fx.burst()`, `SG.fx.banner()`, `SG.fx.shake()` and `SG.fx.flash()` for their own big moments (captures, knock-outs, chain reactions, cities, promotions…). Everything turns itself off for people who ask their system for reduced motion, and `?nofx` in the address hides the background.

## What's shared, what's not

Shared by every game: chat with GIFs, the per-turn timer picker and countdown, room codes and the invite link, seat claiming (safe when two people click at once), room cleanup, the look of the buttons/cards/panels.

Per game: the rules, the board drawing, and anything unusual — Tempo has its own chess clock (not the turn timer), and Colonist keeps trade offers and move lines in the chat panel next to player messages.

## Adding a new game

**The quick way (two-player games):** write `logic.js` in the standard shape, then make an `index.html` that loads `../../shared/sg-table.js` and calls `SG.table({...})` with your rules, a `draw(state, ui)` function and a `bot(state, level)` function. The table brings the menus, same-device setup, online rooms and lobby, seats and colours, the turn timer, computer players, rematch and the log. Live Wire and Embers are built this way; read the comment at the top of `shared/sg-table.js`.

**By hand:**

1. Copy a small game's folder (e.g. `games/ascent/`) to `games/<new-name>/`. Write the rules in `logic.js` in the [standard game shape](#the-standard-game-shape), and keep `index.html` for the screen.
2. Keep the three lines in `<head>` that pull in `../../shared/sg.css` and `../../shared/boot.js` (add `data-libs="firebase,three"` if you need 3D).
3. Use the `SG` helpers instead of rewriting them: `SG.initFirestore()`, `SG.createChat({...})`, `SG.renderTimerPicker(...)`, `SG.writeKeys / writeState / mutateRoom`, `SG.copyInviteLink(...)`, `SG.sweepOldRooms(collection)`.
4. Put the new Firestore collection name (e.g. `fooRooms`) in `firestore.rules` and republish the rules.
5. Add a card to `index.html` and a 1312×784 picture in `images/`.

### The quick way for 2–4 players: `SG.table` from sg-table-multi.js

Brink and Supernova are built on `shared/sg-table-multi.js` (Live Wire, Embers and Tidepool use the two-player `shared/sg-table.js`, the party games use `shared/sg-table-party.js`; all three expose `SG.table`, and a page loads exactly one). The page loads it after `boot.js`, gives it the rules, a computer player and a draw function, and gets everything else (home screen, online rooms, lobby with seats and colours, turn timer, Easy/Normal/Hard computer seats, rematch votes, chat, reactions, stats, the win overlay and a How-to-play sheet) for free. Moves go through `SG.rules.play`, and online they are written in a transaction, so two devices can never both move. Each move's `fx` field (in the rules' state) tells the page what to animate. See the comment at the top of `sg-table-multi.js` and `games/brink/index.html`.

Their computer players live in `ai.js` next to `logic.js` and run in Node too, so they can be measured by self-play:

| Game | Normal vs Easy | Hard vs Normal |
|---|---|---|
| Brink (2 players) | 98% | 70% |
| Supernova (2 players) | 87% | 77% |

Brink's turn order shifts one seat every round. Without that, the last player in a round always got the final word before the edge crumbled, and won far too often.

## The standard game shape

Every game's rules can be written the same way: one plain object in the game's `logic.js`, with no DOM, no Firebase, no clock and no player names in it. The page draws the board and sends moves in; the rules say what is allowed and what happens. Because every game answers the same five questions, shared code (turn timers, computer players, tests, and later a game editor) can work with any of them without knowing the rules.

`games/ascent/logic.js` is the first game written this way. Its page now sends every move through it.

```js
const MyGame = {
  id: 'mygame', title: 'My Game', minPlayers: 2, maxPlayers: 4,

  setup(n, opts)              // -> state. A brand new game for n players. Plain JSON, so it can go into a Firestore room as is.
  turn(state)                 // -> seat number whose move it is, or -1 when anyone may act (co-op, real time) or nobody (game over)
  legalMoves(state, seat)     // -> list of moves that seat may make right now. A move is a small plain object, e.g. {t:'build', r:2, c:3}
  applyMove(state, move, seat)// changes state in place. Returns an error message, or nothing when it worked
  winner(state)               // -> null while the game goes on, else {seats:[0], text:'Player 1 wins — reached the 3rd storey.'}
                              //    seats:[] means nobody won (a draw, or the team lost a co-op game)
  view(state, seat)           // optional: the part of the state this seat may see, for games with hidden cards or pieces
  isLegal(state, move, seat)  // optional: for moves that can't all be listed (typing a code). Used instead of searching legalMoves
};
```

`shared/sg.js` has the helpers that work with any game in this shape, under `SG.rules`:

| Helper | What it does |
|---|---|
| `SG.rules.check(game)` | Throws if one of the five functions is missing. Returns the game, so pages write `const R = SG.rules.check(Ascent)`. |
| `SG.rules.play(game, state, move, seat)` | The one door every move goes through. Refuses it if the game is over, it isn't that seat's turn, or the move isn't in `legalMoves` (or `isLegal` says no). Otherwise calls `applyMove`. Returns an error message or nothing. |
| `SG.rules.randomMove(game, state, seat)` | Any legal move. Used when the turn timer runs out, and handy for an Easy computer player. |
| `SG.rules.playout(game, n, opts, {pick, maxPlies})` | Plays a whole game headless (random moves, or your own `pick`). For tests and for tuning computer players. |
| `SG.rules.sameMove(a, b)` | Compares two moves by their contents. |

Rules of thumb:

- **Small moves.** One move is one decision a player makes. In Ascent a turn is two moves (`move`, then `build`), each with its own timer.
- **Rules don't know names or time.** The page adds names and colours to the state after `setup`, and sets timer deadlines after a move. That keeps the rules testable in Node: `require('./games/ascent/logic.js')` works.
- **The page may keep its own screen-only fields** in the same state (Ascent keeps the picked-up pawn and the highlighted tiles), as long as the rules never depend on them.
- **Check your rules** with `node tools/check-rules.js games/<name>/logic.js`. It plays 300 random games per player count and fails if a game never ends or a legal move is refused.
- **The co-op games** on the `backup-before-rollback` branch use the same idea with older names. Their `init(n, opts)` is `setup`, `act(g, action, seat)` is `applyMove`, and `g.over = {win, text}` is what `winner` reports. They can move over by renaming those two, adding `winner`, `turn` (always -1 for the real-time ones) and `legalMoves`, plus `isLegal` where a move is typed in (Lockdown's codes).

## Running it locally

Open `index.html` in a browser, or run `python3 -m http.server` in this folder and visit http://localhost:8000. If you use a Firebase API-key restriction, add `http://localhost:*/*` while testing.

## Setting up Firebase

See [FIREBASE_SETUP.md](FIREBASE_SETUP.md). Short version: paste your config into `shared/firebase-config.js`, publish `firestore.rules`, restrict the API key to your site, turn on App Check.

## A note on names

Some of these games are inspired by well-known board games. They're fan-made, free, unofficial projects and aren't affiliated with or endorsed by the original publishers. If you're a rights holder and want something changed, please open an issue.


## Party games on sg-table-party.js (Liar's Cove, Honor Among Thieves)

These two pages only draw the game. Everything else comes from `shared/sg-table-party.js`: pick a player count, fill empty seats with computer players, play on one device or in an online room. Their rules (`logic.js`) use `view(state, seat)` so each player only sees their own dice, grudge and vote, and the computer players only ever see what a person in their seat would see.

- **Simultaneous moves.** Honor Among Thieves' votes happen all at once: `turn()` is `-1` during the vote and each move names its voter (`{t:'vote', p:2, v:'yes'}`). Online, every move goes through a Firestore transaction, so two players voting at the same moment can't overwrite each other.
- **Same device.** With more than one person on one screen, a "pass the device, everyone else look away" screen hides the secrets between turns.
- **Honest limit.** Like the rest of the site there is no server, so the whole room (including other players' dice) is in the room document. A player who opens the browser's developer tools could peek. Casual play is fine; a server (Cloud Functions) would be needed to make it cheat-proof.
- **Firestore:** the rooms live in `liarRooms` and `heistRooms`, already added to `firestore.rules`. Republish the rules once.

## Playing against the computer (Gem Merchants, Hedgerow, Ghosts, Ascent, Live Wire, Embers, Tidepool, Brink, Supernova)


Pick **Easy / Normal / Hard** (Gem Merchants also has **Expert**, see below) under "Opponents" for a same-device game, or under "Empty seats" in an online lobby (the computer fills any seat nobody joins). In an online room the first human's browser plays the computer's turns, so keep that tab open.

It is a hand-written evaluation (no model, no server): every legal move gets a score from prestige, discount value, noble progress, gem efficiency and denial, and the best-scoring move is played. The weights were found by self-play hill-climbing (`tools/bot-tune.py`). Measured over 300 games, alternating who goes first:

| Match-up | Win rate of the stronger level |
|---|---|
| Normal vs Easy | 83% |
| Hard vs Normal | 75% |
| Hard vs Easy | 95% |

### Gem Merchants: Expert (a trained neural network)

Gem Merchants has a fifth level, **Expert**. It is not hand-written: it is a small neural network that learned the game by playing it, and it runs entirely in the browser (no server, no libraries).

- **What it sees.** The whole current position from its own seat: the bank, every card on the table and in its reserve (cost, colour, prestige, how far it and each opponent are from affording it), the nobles and how close everyone is to them, every player's gems, discounts and prestige, the deck sizes and whether the final round has started. Opponents' reserved cards are counted but not read, so it knows only what a person in its seat would. It needs no memory of earlier turns.
- **What it outputs.** A score for each of the 72 possible actions (every way to take gems, buy or reserve each card, return a gem, pick a noble), with illegal ones masked out, plus a guess of who will win from here (the "value").
- **How it plays.** In two-player games it tries its four favourite moves, finishes the turn in each, and asks the value head how good the position looks for the opponent, averaged over a few guesses of the hidden deck order. That look-ahead costs about 25 network runs (a few milliseconds). In 3–4 player games it plays the network's favourite move directly.
- **How it was trained** (`tools/merchants-nn/`, all on a 4-core CPU, no GPU): first it copied the Hard bot over 12,000 games (imitation), then it improved by reinforcement learning (PPO): about 1,000 games per round against itself, older copies of itself and the Hard / Normal bots, rewarded only for winning. The games run in Node with the same `logic.js` and `net.js` the page uses.
- **Size.** 669 inputs, two hidden layers of 256, 73 outputs, about 256,000 weights stored as int8 in `games/merchants/net-weights.js` (345 KB, loaded only when someone picks Expert). If the file hasn't loaded yet, that turn is played by Hard.

Measured against the hand-written bot with the shipped weights (`node tools/merchants-nn/eval-shipped.js`, random seats):

| Match-up | Games | Expert wins | A fair share would be |
|---|---|---|---|
| Expert vs Hard, 2 players | 2,000 | **84%** | 50% |
| Expert vs Normal, 2 players | 2,000 | **93%** | 50% |
| Expert without the look-ahead vs Hard, 2 players | 2,000 | 74% | 50% |
| Expert vs two Hard bots, 3 players | 1,000 | 54% | 33% |
| Expert vs three Hard bots, 4 players | 1,000 | 42% | 25% |

Training ran for about two hours (420 rounds); the network alone went from 37% against Hard after imitation to 74%, and was still creeping up slowly when it stopped. Most of the training games were two-player, which is why it is relatively weaker with 3–4 players.

To train further (any machine with Node and Python):

```
pip install jax optax numpy
cd tools/merchants-nn
python train.py bc  --games 12000 --out runs/bc                      # imitation warm start (~2 min)
python train.py ppo --init runs/bc --out runs/ppo --iters 400        # self-play; ~10 s per round on 4 cores
python train.py export --w runs/ppo/best                             # writes games/merchants/net-weights.js
node eval-shipped.js 1000 hard 2
```

To keep improving the shipped player instead of starting over: `python train.py ppo --init ../../games/merchants/net-weights.js --out runs/more`. `tools/merchants-nn/baseline.js` is a copy of the hand-written bot for Node; if you change the bot in `index.html`, change it there too.

Easy ignores nobles and blocking and plays random moves now and then; Normal plays the same evaluation but takes the 2nd or 3rd best move 30% of the time; Hard never slips and also denies cards that opponents can afford.

The same Easy / Normal / Hard picker exists in **Hedgerow**, **Ghosts** and **Ascent**. They use the same approach (hand-written evaluation, weights tuned by self-play in a headless page, Easy = random-ish, Normal = full evaluation with occasional slips, Hard = no slips plus a short look-ahead). Measured self-play win rates of the stronger level:

| Game | Normal vs Easy | Hard vs Normal |
|---|---|---|
| Hedgerow | 100% | 80% |
| Ghosts | 75% | 68% (Hard vs Easy 94%) |
| Ascent | 100% | 85% |

**Live Wire** uses Monte-Carlo tree search instead of a hand-written score: it plays thousands of quick random games from the position (Normal and Hard mend broken bridges inside those games, which makes them far more realistic) and picks the hex that wins most. Easy thinks for a moment, Normal for under a second, Hard up to about two seconds and also answers attacks on its bridges at once. **Embers** scores every whole turn (slide + burn) by territory (which squares each side reaches first), mobility and boxed-in pieces; Hard also checks your best reply to its top ten turns. Measured self-play on the classic boards (`games/*/ai.js` run headless in Node):

| Game | Normal vs Easy | Hard vs Normal |
|---|---|---|
| Live Wire (9×9) | 80% | 85% |
| Embers (8×8) | 90% | 100% (6 games) |

In Ghosts the computer arranges and plays its own ghosts, but it never reads yours; it only sees what a human opponent would see.

**Tidepool** scores a reef by how crowded each Pearl is and how many creatures each side can still move (one that holds the reef together, or has a crab on its back, is stuck). Easy looks one move ahead with a lot of noise, Normal also checks your best answers, Hard searches deeper for about a second. Self-play in Node: Normal beat Easy in 27 of 30 games (1 draw); Hard against Normal, at a third of its usual thinking time, won 6, drew 4 and lost 2 of 12.

## Cards and effects

`shared/sg-cards.js` (`SG.cards`) makes things move like real objects on every game page: `fly` (one card, gem or die in an arc, turning over on the way), `deal` (cards leaving a deck one by one), `play` (lift, show in the middle, slam down), `show` (an announcement card for a big moment) and `tokens` (a stream of gems, coins or resources). The game paints its table first and these are only pictures above it, so a skipped animation can never lose a card, and nobody has to wait for one. Rules to keep when you add more:

- Never cover or clip a number for longer than the flight itself, and never put `overflow:hidden` on buttons: counts sit on their corners.
- Everything switches off by itself with "reduce motion" and in background tabs.
- Put hover styles inside `@media (hover:hover)`. On phones a hover change can swallow the first tap.

## Putting it on GitHub Pages

1. Make sure `shared/firebase-config.js` has your own keys (it is not part of updates from this assistant).
2. Upload everything in this folder to the repository root of `simple-games-dev/simple-games` (keep the folder structure), or from a terminal in this folder:
   ```
   git add -A
   git commit -m "Midnight redesign, colours, bots, reactions"
   git push
   ```
3. Repository **Settings → Pages → Build and deployment**: Source = *Deploy from a branch*, Branch = `main`, folder `/ (root)`.
4. Open https://simple-games-dev.github.io/simple-games/ after about a minute. Hard-refresh once so the new service worker takes over.
