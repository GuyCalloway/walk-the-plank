# Inkwell: A Plan for a Draw-Pad-and-Chat Parlour Games App

The app should be a web-first, link-to-join "modern parlour" with one shared draw pad and one chat strip, launching with 10 games where the app itself plays the Victorian "leader" (hiding secrets, folding the paper, keeping time and enforcing rules). The 10 lean on Mary White's 1896 classics and the best drawing and grid games. It should run on Cloudflare Durable Objects with a custom perfect-freehand canvas, and be private-room-only and high-privacy by default so it meets the UK Online Safety Act and the ICO Children's Code from day one.

## TL;DR
- **What to build:** a free, no-account, invite-link app (working name *Inkwell*) in which every game uses the same two surfaces: a draw pad and a chat/guess strip. The app is the games master, doing what a human leader used to do: secret phases, folding, timers, rule enforcement and the reveal. The reveal is the payoff, and it ends with a spoiler-free shareable card in the style of Wordle.
- **What to launch with:** 10 games across drawing, words, deduction and strategy, for 2 to 20 players. They are Telephone Sketch (Eat Poop You Cat), Dumb Motions *Drawn*, Exquisite Corpse, Spirits, Telegrams, Teapot, The Green Glass Door (with The Seasons), Surrealist Question & Answer, Paper Soccer, and Dots & Boxes. Sprouts, Hex, Balda, Categories, Mafia and the other 30-plus candidates follow in later phases.
- **How to build it:** a TypeScript PWA with one Cloudflare Durable Object per room, a server-authoritative phase machine, and a custom canvas built on perfect-freehand rather than the paid tldraw SDK. Moderation uses OpenAI's free omni-moderation, and rooms are private by default. A team of 4–5 can reach a UK beta in about 4 months and public launch in about 7–8 months, with infrastructure costing tens of pounds a month at early scale.

---

## How this report was produced

Three specialists researched separately, each from their own angle:
- **the UX Designer:** what makes this feel instant and beautiful;
- **the Games Master:** which games, and how to adapt them;
- **the Tech Expert:** how to build it cheaply, robustly and legally.

Their findings appear below, one section each, and are then merged into a single plan. The last section records where they agreed, where they disagreed, and how each disagreement was settled.

---

## Researcher 1 — The UX Designer

### What the best precedents get right (and wrong)

**Jackbox: a tiny controller vocabulary.** Jackbox's phone-as-controller model works because the controller is deliberately limited. Senior engineer Chase McClure, hired in 2019 as the studio's "advocate" for the phone, describes it as a limited pool of components: the user can draw, choose between a collection of buttons, or enter text. Jackbox also targets players without the latest phones, aiming for "games that just about anyone with a phone and an internet connection can experience."\[1\]

*Lesson:* three input types are enough for every game in this app (**draw / tap a choice / type**). Never invent a fourth.

**Jackbox: varied looks, careful prototyping.** Jackbox games look deliberately different from one another. Its chief creative officer, Allard Laban, said in 2017 that the studio would "spend a few months dedicating a day each week to prototyping and paper-and-pencil testing gameplay", creating "over 50 play-tested concepts" for the then-unreleased Party Pack 4 (as reported by TechCrunch).

*Lesson:* paper-test every adaptation before building it. Give each game its own colour and "stationery" while keeping the controls identical.

**Gartic Phone: the gallery reveal is the product.** Gartic Phone's design is built around transformation, not artistic skill. Separating each player from earlier context guarantees misinterpretation, and the final gallery "turns every mistake into a punchline everyone can share."\[2\]

Its modes are a good pacing toolkit:
- **No Rush:** the timer only starts once half the group has submitted, which keeps the game moving without rushing slow drawers.\[3\]\[4\]
- **Animation:** traces a faint outline of the previous frame and exports a GIF.\[3\]\[5\]
- **Story:** a no-drawing, text-only chain.\[6\]
- **Custom settings:** hosts can mix rules from different modes.\[5\]

**skribbl.io: the guess-in-chat pattern.** skribbl.io is the reference for guessing in the chat:
- No download and no account; a random nickname and simple avatar are generated.\[7\]
- The drawer is offered 1–5 word choices.\[7\]
- The word appears as blanks, and letters are revealed as hints over time.\[7\]
- Faster guesses score more, and the drawer scores when others guess.\[8\]
- Rooms take 2–20 players, 15–240 second draw times, and 28 languages.\[7\]
- A correct guess is hidden from players still guessing.\[9\]

*Lesson:* copy the guess-strip mechanics wholesale; they are now a convention players already know.

**Wordle: spoiler-free sharing is the growth engine.** The share button generated "a spoiler-free emoji grid."\[10\] When Josh Wardle added it on 16 December 2021 he gave a "shoutout to @irihapeta for inventing such a cool way to share your results"; that player, Elizabeth S., is described by BuzzFeed News as an adviser to the New Zealand government.

*Lesson:* every game ends with a share card that teases without spoiling. Examples: a thumbnail strip of the telephone chain with the final caption hidden, or "Spirits: I survived 3 rounds as a ghost".

### Core UX patterns the app needs

1. **Join in one tap.** An invite link or a 4-letter room code; ask only for a name, then pick a doodle avatar.
   - Accounts are optional and only needed for history and async games.
   - Target: under 30 seconds from tapping the link to the first stroke.
2. **One persistent "Leader's card".** A banner at the top of every screen shows the phase, whose turn it is, your secret role or word (tap to peek, auto-hide), and a single timer ring.
3. **Secret phases made physical.** When Teapot's guesser must "leave the room", their screen turns to a dimmed "hallway" with a gentle animation while others pick the word. The secret never reaches their device; that is a tech requirement too.
4. **Teach in seconds.** Each game opens on a single card with the user's Purpose / Start / Play / End structure, then a 20-second "practice turn" that the Butler (the app host) plays with you.
   - Rules appear just in time ("Now add one letter…"), never all at once.
5. **The reveal is a ceremony.** Use dedicated reveal screens:
   - sequential unfolding for Telephone Sketch and Exquisite Corpse;
   - anonymous cards with tap-to-vote for Telegrams and Surrealist Q&A;
   - a short stroke-by-stroke replay of each drawing.
6. **Real-time and async in the same shell.** Fast party games run live. Telephone Sketch, Paper Soccer, Dots & Boxes and Telegrams can also run "by post" over hours, with a notification when it is your turn.
7. **Three ways to be together:**
   - **Remote:** a phone each, alongside an existing voice call.
   - **Same room:** a phone each.
   - **Table mode:** a tablet, laptop or TV shows the shared board, Jackbox-style, while phones are the private controllers. Pass-and-play on one tablet suits 2-player strategy games.

### Draw pad feel and layout

- **Strokes:** pressure-sensitive, smoothed and tapered, so even finger doodles look like ink. Pressure is simulated from speed when there is no stylus.\[11\]\[12\]
- **Tools:** a pen in 3 sizes, 8 colours (colour-blind-safe palette), an eraser, undo/redo (two-finger tap) and clear.
  - Nothing else in the default tray. Fills and shapes stay inside specific games only.
- **Phone, portrait:**
  - the canvas takes the upper ~60% at a fixed aspect ratio, so drawings look the same on every device;
  - chat is a bottom sheet collapsed to a one-line "guess bar", pulled up to read;
  - in drawing turns the keyboard never appears.
- **Tablet and desktop:** a side-by-side split, with the canvas left and the chat/leader column right.
- **Text-only games** (Spirits, Telegrams, Teapot): the draw pad becomes "the parlour table", showing the growing word, the telegram's initials or the clue cards. Players can still doodle in the margins.

### Visual direction: "modern parlour"

- **Mood:** warm paper stock, ink-blue and oxblood accents, and subtle texture, laid out with clean modern spacing. Victorian charm without clutter or faux-antique fonts.
- **Type:** a humanist serif for game titles and the "telegram" voice, and a highly legible sans-serif for UI and chat. Offer a dyslexia-friendly option with wider spacing.
- **Motion and sound:** paper folding and unfolding, ink blots on submit, a soft bell when it is your turn; light haptics on submit and vote.
  - Everything respects reduce-motion and mute settings.
- **Dark mode:** a "lamplight" theme with dark paper and light ink.
- **Design system:**
  - tokens for paper, ink, accent and per-game colour;
  - one component set: Leader's card, Timer ring, Guess bar, Choice chips, Reveal card, Vote stamp, Share card;
  - 44pt minimum touch targets.

### Accessibility and localisation

- **Colour:** never rely on colour alone. Player identity is shown by avatar plus name; Dots & Boxes uses patterns as well as colours.
- **Screen readers:** full support for all word and chat games. In drawing games, blind or low-vision players can take writer and guesser roles, with drawings described by alt text the drawer can add.
- **Motor access:**
  - longer timers per player ("No Rush" style);
  - tap-to-place for grid games;
  - stroke simplification, so shaky lines still read.
- **Localisation:** UI strings, rules and word lists per language from launch planning. Word games are language-bound by room: each room has a language, and every game credits its tradition.

### Safety and moderation UX

- Rooms are private by default, invite-only, with no public lobby, no DMs and no profile browsing.
- The host can kick, lock the room and turn chat off (drawing-only mode).
- One-tap report on any message or drawing, with a clear "what happens next".
- A family mode with curated prompt packs and stricter filters.
- Under-18 accounts (if any) are high-privacy by default, with no nudges to loosen settings.

### UX Designer's deliverable: information architecture

- **Home:** Start a game · Join with code · Your games (async) · Settings
- **Game shelf:** 10 game cards with player count, time and type icons, and a "Tonight's table" pick for your group size
- **Lobby:** invite link/QR · players · host settings (timers, family mode, language) · "How to play" card
- **In-game:** Leader's card · draw pad/parlour table · guess bar/chat sheet
- **Reveal and vote** → **Results and share card** → "Play again" / "Pick another"

---

## Researcher 2 — The Games Master

### Sorting the candidate pool by fit to the medium

| Fit | Games | Why |
|---|---|---|
| **Native drawing** | Eat Poop You Cat (telephone pictionary), Exquisite Corpse, Squiggle Game, Dumb Motions (as drawing), Krokodil (as drawing) | The draw pad *is* the game; the app does the "fold" perfectly |
| **Shared-canvas strategy** | Paper Soccer, Dots & Boxes / Russian Dots, Sim, Hex, Bridg-it, Ultimate Tic-Tac-Toe, Notakto, Gomoku, Racetrack, Sprouts | Digital rule enforcement removes arguments; async-friendly |
| **Chat word games** | Spirits (Ghost), Jotto, Bulls & Cows, Shiritori family, Balda, Hinky Pinky, Impossible Cat, Word Squares | Need dictionaries or timers that the app supplies |
| **Secret-rule / hidden-info** | Teapot, How? Where? When?, It, Famous Characters, The Seasons, Green Glass Door, Coffeepot, Mafia, Raja Mantri Chor Sipahi | The app can be the leader who knows the secret, which fixes the "someone must sit out" problem |
| **Write-and-vote / fold** | Telegrams, Boston Telegrams, Stuff and Nonsense, Bequests, Biography, Surrealist Definitions/Conditionals/Opposites, Fictionary, What Is My Thought Like? | The app handles anonymous submission, shuffling and reveal |
| **Needs voice or video, or doesn't translate** | Dumb Crambo, In the Manner of the Word, The Hat (charades rounds), Cross-questions (laughter-based), Morra, Chopsticks, Throwing the Smile, katajjaq, Are You There Moriarty | Physical, mime or laughter-based; adapt or defer |

### Launch selection: 10 games

Selection criteria:
- at least 3 games that work with exactly 2 players;
- at least 3 that scale to 10 or more;
- a balance of drawing, words, deduction and strategy;
- at least 4 that can be played async;
- at least 5 drawn from the user's Mary White sheet.

**1. Telephone Sketch** (*Eat Poop You Cat*) — 4–20 players · 10–20 min · live or async · drawing
- **Purpose:** watch a phrase mutate through alternating drawings and captions.
- **Start:** everyone writes a phrase (or takes a prompt from a pack).
- **Play:** you see only the previous item; if it was a phrase you draw it, if a drawing you caption it.
- **End:** the album reveal, chain by chain, with stroke replay.
- **App automates:** routing, the fold, "No Rush" timers, replay and the GIF/share card.
- **Fun:** misinterpretation is guaranteed and nobody needs to draw well.

**2. Dumb Motions *Drawn*** (Mary White's mime game, re-imagined as Pictionary) — 3–12 players, solo or teams · 15 min · live · drawing and guessing
- **Start:** the drawer gets a trade (period and modern packs: chimney sweep, lamplighter, barista) plus its first and last letters, as in the original.
- **Play:** they draw; others guess in the guess bar. Each player gets one guess per reveal step, honouring White's "one guess each" rule and stopping spam.
- **End:** after everyone has drawn once (or twice).
- **App automates:** prompts, hint letters, scoring for guessers and drawer, and hiding correct guesses.

**3. Exquisite Corpse** — 3–8 players · 8 min · live or async · drawing
- **Play:** head, torso and legs are drawn in turn. Each player sees only a 5% strip of the previous section's edge, which is the digital fold.
- **End:** the creature unfolds top to bottom, everyone names it in chat, and players vote for the best name.

**4. Spirits** (Ghost) — 2–8 players · 10 min · live · words
- **Play:** add a letter in turn without completing a real word of 4 or more letters. You may challenge the previous player; the app validates against the room-language dictionary instantly.
- **Spirits mechanic:** at zero lives you become a spirit, whose chat messages appear in ghostly ink. A living player who replies to a spirit loses a life (White's house rule), so eliminated players stay in the game as tempters.
- **End:** the last player with lives wins.

**5. Telegrams** — 2–12 players · 8 min · live or async · writing and voting
- **Start:** the app draws 10 letters, weighted to avoid Q/X/Z clumps.
- **Play:** everyone writes a 10-word telegram with those initials in order. The app checks the initials as you type.
- **End:** anonymous telegrams, styled as a period telegram form, are read and voted; points go to votes received.
- **Variants:** Boston Telegrams (your own letter, reply to the left) as a later mode.

**6. Teapot** (and the German Teekesselchen) — 4–10 players · 15 min · live · deduction
- **Play:** the guesser goes to the hallway while the app offers the others three homonyms to choose from. Each player then posts one true clue with "teapot" in place of the word.
- **End:** whoever's clue gives it away becomes the next guesser.
- **Teekesselchen mode:** two players each take one meaning.
- **How? Where? When?** is a quick variant toggle.

**7. The Green Glass Door / The Seasons** — 3–12 players · 10 min · live · secret rule
- **Play:** the app is the leader who knows the rule.
  - *Green Glass Door:* only words with double letters may pass.
  - *The Seasons:* each player's answers must start with their season's first letter.
  - Players propose items in chat, and the app stamps them "may come through" or "turned away".
- **End:** players type a guess at the rule. Correct guessers become "insiders" who can then test others.
- **Fun:** no human has to sit out as leader, and the rule can't be fudged.

**8. Surrealist Question & Answer** (folded-paper "Definitions") — 3–10 players · 8 min · live or async · writing
- **Play:** each player secretly writes a question ("What is…?") and, separately, an answer ("It is…") without seeing any question. The app pairs them at random.
- **End:** pairs are revealed one by one; players vote for the best accidental poem.
- **Stuff and Nonsense** (fill-in slots) ships as a sister mode.

**9. Paper Soccer** (*piłkarzyki na kartce*) — 2 players · 5–15 min · live or async · strategy
- **Rules:** an 8×10 pitch with 2×1 goals; the ball starts on the centre dot. Each move is a line to one of the 8 neighbouring points. No line may be reused or drawn along the border.\[13\]\[14\]
- **Bounce rule:** landing on a previously visited point or on the edge grants another move.\[15\]
- **Win:** score in the opponent's goal, or leave them with no legal move.\[13\]
- **App automates:** it highlights legal moves and chains bounces automatically.
- **Credit:** a Polish school-notebook classic, credited in-app.\[16\]

**10. Dots & Boxes** (Pipopipette, with Russian Dots as a later variant) — 2–4 players · 5–10 min · live or async · strategy
- **Play:** tap between two dots to draw a line; completing a box scores and earns another turn.
- **End:** the grid fills; most boxes wins.
- **App automates:** legal lines, scoring and an optional end-game "chain" hint for beginners.

**Coverage:** 2-player options are Paper Soccer, Dots, Spirits and Telegrams. Large-group options are Telephone, Dumb Motions, Telegrams and Green Glass Door. Async options are Telephone, Corpse, Telegrams, Q&A, Paper Soccer and Dots. Six of the ten come from the user's White sheet (Spirits, Telegrams, Teapot, Seasons, Stuff and Nonsense, and Dumb Motions).

### Later phases

- **Phase 2** (about 3 months after launch):
  - Sim and Ultimate Tic-Tac-Toe as quick 2-player fillers;
  - Jotto and Bulls & Cows (async 2-player);
  - Bequests and Biography (write-and-vote);
  - Famous Characters and It (app-run deduction);
  - Hinky Pinky;
  - Gardening (pun prompts with an app-checked answer list);
  - What Is My Thought Like?;
  - The Impossible Cat, as a timed chat relay with a 10-second ring.
- **Phase 3:**
  - Hex and Bridg-it;
  - Racetrack;
  - Sprouts, once the engine is ready (see Tech);
  - Balda and the Shiritori family (kkeunmaritgi, jielong, Fazan), per language;
  - Categories (Stadt-Land-Fluss, Petit Bac);
  - Fictionary;
  - Squiggle Game;
  - Mafia and Raja Mantri Chor Sipahi with app-assigned roles;
  - Kitendawili? Tega! riddling packs, made with Swahili-speaking contributors.
- **Phase 4:** voice and video games played *alongside* a call:
  - The Hat/Fishbowl and Krokodil, where the app deals words and keeps score while the call carries the acting;
  - Just a Minute;
  - Cross-questions, with app-paired question/answer cards read aloud.

### Design lessons and failure modes

- **Downtime:**
  - every waiting player must have something to do: vote, doodle in the margin, or spectate a live drawing;
  - Gartic's "timer starts when half have submitted" rule is the best simple fix.\[3\]
- **One player dominating:**
  - score per round, not just in total;
  - give "best line" vote bonuses to the least-voted player's next turn only as a light catch-up;
  - in Teapot, the next guesser is chosen by the rule, not by skill.
- **Unclear endings:** every game shows "Round 2 of 3" and a defined end card.
- **Cheating by search:**
  - prefer games where search doesn't help (creative writing, drawing, secret rules);
  - Fictionary and Categories are deferred until anti-cheat timers and "plausibility voting" are tested.
- **Eliminated players:** Spirits' ghosts, Mafia's spectating dead and Telephone's universal participation are the models. Nobody should ever watch a "you are out" screen.

### Optional AI "Butler" (games master)

**Good uses:**
- the secret-rule leader (Green Glass Door, Seasons);
- prompt and word generation for packs;
- a filler opponent in 2-player abstract games (deterministic engines, not an LLM);
- a "Butler's guess" in Dumb Motions, recognising doodles;
- tie-break commentary.

**Risky uses:**
- judging humour, which feels unfair and erodes the social core;
- inventing facts in riddles;
- generating unsafe content in family rooms.

**Recommendation:** the Butler hosts and suggests but never decides a human vote by default.

**Cultural credit:** each game card carries an origin line, for example "Paper Soccer — Polish school classic; played in Russia on larger pitches"\[17\] and "Telegrams — from Mary White, *The Book of a Hundred Games*, 1896". Non-English traditions get native names alongside English ones.

---

## Researcher 3 — The Tech Expert

### Platform strategy

- **Web-first PWA:** the only way to deliver "tap a link, play in 10 seconds" on any device, and the foundation for Table mode on a TV or laptop browser and for a Discord Activity.
- **iOS caveat:** web push works on iOS 16.4 or later only once the user has added the site to the Home Screen, and permission must follow a tap.\[18\] Since iOS 26, any site added to the Home Screen opens as a web app by default.\[19\]\[20\]\[21\] Async play on iPhone therefore depends on an "Add to Home Screen" moment, or a native wrapper.
- **Recommendation:**
  - ship the PWA for MVP;
  - add a thin native wrapper (Capacitor or Expo) at public launch for App Store presence and reliable push;
  - keep one TypeScript codebase.
- **Discord Activities:** these are "a web application hosted in an iframe", connected via the Embedded App SDK, so the same web build can be distributed inside Discord voice channels. Discord supplies identity and participants, not netcode.\[22\]\[23\]\[24\]
- **iMessage-style games:** a separate native extension; defer.

### Real-time architecture

- **One Cloudflare Durable Object per room.** Each holds the authoritative game state, the phase machine, timers (via alarms) and the WebSockets.
  - Durable Objects support WebSocket hibernation, so an idle async room costs nothing while two people think about their next move.\[25\]
  - One independent developer built exactly this for chess, Dots & Boxes and similar link-shared games: "No accounts, no app."\[25\]
- **Pricing per Cloudflare's Durable Objects pricing page** (with third-party worked examples):
  - the paid plan starts at a $5 monthly minimum including 1 million requests, then $0.15 per million;\[26\]
  - Cloudflare states "a 20:1 ratio is applied to incoming WebSocket messages", outgoing messages are free, and "calling accept() on a WebSocket in an Object will incur duration charges for the entire time the WebSocket is connected";
  - one worked example puts a 10,000-socket chat app across 200 rooms at about $830 a month with plain accept() versus about $6 with hibernation.\[27\]
  - *Lesson:* hibernation is non-negotiable.
- **Server-authoritative state machine:** phases are Lobby → Secret → Play → Reveal → Vote → Results. Clients send intents; the server validates and broadcasts per-player views.
- **Hidden information:** the server builds a filtered view per player. Teapot's word, the Seasons rule and Telephone's unrevealed pages never leave the server for players who shouldn't see them.
- **Reconnection and async:**
  - state is persisted in the Durable Object's SQLite;
  - a reconnecting client receives a snapshot;
  - turn notifications go via web push or native push.
- **CRDTs (Yjs):** not needed for turn-based play, where only one person draws on a given page at a time. Yjs, the CRDT core that Liveblocks also builds on, is reserved for an optional "free doodle" lobby or a co-op canvas mode.\[28\] Managed options such as Liveblocks speed up document-style collaboration, but games need custom authoritative logic, which suits PartyKit and Durable Objects better.\[29\]
- **Alternatives considered:**
  - Liveblocks: excellent for presence and documents, but less suited to game rules;
  - Colyseus or Nakama: needs servers to run;
  - Firebase or Supabase Realtime: fast to prototype, but hidden-information logic lives awkwardly in security rules;\[30\]
  - boardgame.io: good for rules, older ecosystem.

### Drawing technology

- **Rendering:** HTML Canvas 2D for rendering, with strokes stored as vectors ([x, y, pressure, t]).
- **perfect-freehand** (by tldraw founder Steve Ruiz) turns input points into pressure-sensitive outlines. Options include size, thinning, smoothing and streamline, and it simulates pressure from velocity when there is no stylus.\[12\] That gives the "ink" feel for free.
- **tldraw SDK — avoid for this product.** Since SDK 4.0 (September 2025) a licence key is mandatory in production. The free hobby key is non-commercial and carries a "made with tldraw" watermark, and commercial pricing is through tldraw's sales team, with Quickdraw's comparison blog noting that "users on Hacker News have reported quotes around $6k/year for small teams". It is also an infinite-canvas editor, which is more than a game pad needs.
- **Excalidraw:** MIT-licensed,\[31\] but its hand-drawn diagram aesthetic and tooling are the wrong fit.
- **Stroke format:** delta-encoded and quantised points, simplified with Ramer–Douglas–Peucker. A typical game drawing should be tens of KB, small enough to stream live to guessers.
- **Replay and export:** replay on the client from timestamps. Export the share card as PNG on the client; generate GIFs server-side or in a Web Worker.
- **Latency targets:**
  - local ink rendering under 16 ms (never wait for the network);
  - remote stroke visible to guessers in under 150 ms in the UK and EU;
  - guess acknowledgement under 200 ms.

### Game logic

- **Grid games** (Paper Soccer, Dots, Sim, Hex, Ultimate TTT) are small graph problems: legal-move generation, win detection and minimax or MCTS bots in a shared TypeScript rules package run on both server and client.
  - Paper Soccer's bounce rule is a simple "visited vertex or boundary" check.
- **Sprouts is the hard one.** Researchers note that the pen-and-paper game "hides a surprisingly high combinatorial complexity". Čížek and Balko (2021) describe "the first user-friendly Sprouts application with a strong artificial intelligence". It uses nimber theory, Delaunay triangulations and crossing-preserving force-directed drawing, and plays perfectly up to 11 spots.\[32\]
  - Freehand curve validation needs planar-region tracking: a curve must stay within one face, cross nothing, and respect each spot's maximum degree of 3.\[33\]
  - *Defer to Phase 3*, building on the string-position representations from Applegate et al. and Lemoine and Viennot.\[34\]\[35\]
- **Dictionaries** (see the licence table in the combined plan):
  - English: SCOWL/ENABLE-derived lists for Spirits, Jotto and word chains;\[36\]
  - Hunspell dictionaries per language for Balda and Shiritori variants;
  - avoid Collins Scrabble Words unless licensed.\[37\]\[38\]
- **Timers:** server-owned via Durable Object alarms; clients only display them.

### AI features: costs and guardrails

- **Doodle recognition (the "Butler's guess"):** Google's Quick, Draw! dataset holds 50 million drawings across 345 categories, stored as timestamped vectors under CC BY 4.0.\[39\] A small on-device classifier trained on it can "guess" doodles in Dumb Motions or a solo warm-up at zero marginal cost.
- **LLM host and prompt generation:** small fast models are now very cheap:
  - Anthropic lists Claude Haiku 5.5 at $0.10 per million input and $0.50 per million output tokens for prompts up to 100K tokens;\[40\]
  - OpenAI's pricing page shows GPT-6 Luna at $0.10 input / $0.50 output (short context);\[41\]
  - GPT-5 nano is listed by trackers at $0.05 / $0.40.\[42\]\[43\]
  - A game session using about 10 Butler calls of ~1,000 tokens in and ~200 out costs about $0.002.
- **Guardrails:**
  - Butler outputs pass through moderation;
  - prompts are pre-generated and human-reviewed for family packs;
  - no free-form LLM chat with minors;
  - the LLM never sees personal data beyond in-game text.

### Trust and safety, and compliance (UK first)

- **Online Safety Act.** Chat and shared drawings make this a user-to-user service.
  - Ofcom's illegal content codes came into force on 17 March 2025. Per Ofcom's regulatory documents page, intimate-image-abuse amendments took effect on 30 September 2026 and crisis-response "Amendments (No. 2)" on 2 November 2026, and draft Amendments (No. 3) were laid before Parliament on 16 November 2026.
  - The Protection of Children Codes apply from 25 July 2025: services likely to be accessed by children had to complete a children's risk assessment by 24 July 2025,\[44\]\[45\] and a new service must do one before launch.
  - Several costlier measures are scoped to large or multi-risk services, and Ofcom says some no longer apply to small, low-risk services.\[46\] A private, invite-only design keeps the app in the lowest-risk bracket.
- **ICO Children's Code (Age Appropriate Design Code).** 15 standards for services "likely to be accessed by children", explicitly including games.\[47\]
  - Settings must be "high privacy" by default, geolocation off, no nudge techniques, and minimal data.\[47\]\[48\]
- **COPPA (if marketed in the US).** The FTC's amended COPPA Rule took effect on 23 June 2025, with compliance required by 22 April 2026. It adds written security and data-retention requirements and limits on keeping children's data indefinitely.\[49\]\[50\]
- **Moderation stack:**
  - OpenAI's Moderation guide says "the moderation endpoint is free to use, and image files can be up to 20 MB". omni-moderation-latest (launched 26 September 2024, built on GPT-4o) returns 13 category scores, but only 6 of them accept images, per aimoderationtools.com, which limits how well it can moderate drawings;
  - run it on chat messages, and on drawings at submit (rendered PNG), before the reveal;
  - add per-language word blocklists, rate limits and prompt-pack curation;
  - pre-reveal moderation fits naturally because reveal is already a separate phase.
- **Age assurance:** self-declared age band at account creation, with family mode forced for under-13s. Avoid features (public lobbies, DMs, friend discovery) that would push toward "highly effective age assurance".
- **Data retention:** guest rooms are deleted after 7 days, and saved albums only for account holders. Logs are pseudonymised and kept 30 days for safety review.

### Delivery: testing, analytics, team and timeline

- **Testing and analytics:** headless multiplayer bots for load and phase testing; privacy-preserving, cookieless analytics.
- **Team:** 2 full-stack TypeScript engineers, 1 product designer, a part-time game designer/producer, plus contract illustration and sound, and a part-time T&S/legal adviser.
- **Timeline:** 6-week prototype → 4-month closed beta → 7–8 month public launch.

---

## The Combined Plan

### 1. Vision and positioning

**Inkwell is "the parlour in your pocket".** It offers a handful of beautifully adapted, time-tested games that need nothing but a pen and a chat, hosted by an app that is the perfect games master. It sits between Gartic Phone (one great mode) and Jackbox (paid packs needing a host screen).

What makes it distinctive:
1. **One mental model:** draw, chat, reveal.
2. **The app as leader:** secrets, folds, rules and timing done flawlessly.
3. **Heritage with credit:** Mary White's Victorian games and notebook classics from Poland to Japan.
4. **Async plus live in one product.**
5. **Family-safe by architecture,** not just by filter.

**Primary users:**
- UK friend groups and families on calls or around a table;
- long-distance couples and grandparents (async 2-player);
- teachers, later, via a classroom mode.

### 2. Launch games and rationale

The 10 launch games are the Games Master's list above, accepted by UX (all use the same three inputs) and Tech (none needs novel engine work).
- Spirits, Telephone Sketch and Paper Soccer are the "hero" trio for marketing: one word, one drawing, one strategy game.
- Phases 2–4 follow the Games Master's later-phase lists.
- Sprouts is the flagship "only on Inkwell" Phase 3 release, once its planar-curve engine is ready.

### 3. Core user journeys

1. **Create:** Home → pick a game (or "Tonight's table" by headcount) → lobby with link, QR and code → share via WhatsApp, iMessage or Discord.
2. **Join:** tap the link → type a name → doodle or pick an avatar → you're in. No account and no install.
3. **Play:**
   - the Leader's card explains the phase;
   - the draw pad or parlour table is centre stage;
   - the guess bar is at the bottom;
   - secret phases and timers are handled by the app.
4. **End:** the reveal ceremony → voting → results with per-round highlights → "Play again" (same room, new game).
5. **Share:** a spoiler-free card or GIF (telephone chain teaser, Corpse creature, winning telegram) with a deep link back to the game.
6. **Async return:** "Your turn in Paper Soccer with Gran" by push or email → open → play one move → back to waiting, with a doodle-able margin.

**Key screens:** Home; Game shelf; Lobby; In-game (draw / text / grid variants); Hallway (secret wait); Reveal; Vote; Results and Share; Your games (async inbox); Settings and Family mode; Report sheet.

### 4. Design principles

1. Three inputs only: draw, tap, type.
2. Every second of waiting has something to watch or do.
3. The app holds the secrets, so nobody sits out to be leader.
4. The reveal is the climax; design it first.
5. Teach by playing, using Purpose/Start/Play/End cards and a 20-second practice turn.
6. Warm "modern parlour" look; calm motion; sound and haptics optional.
7. Accessible by default: colour-blind-safe palette, screen-reader-complete text games, adjustable timers.
8. Private, kind and high-privacy by default.

### 5. Technical architecture and stack

| Layer | Choice | Why |
|---|---|---|
| Client | TypeScript, React, Vite PWA; Canvas 2D + perfect-freehand | Instant link-join on any device; ink feel with no licence fees |
| Native shell | Capacitor (or Expo) wrapper at launch | App Store presence and reliable iOS push |
| Realtime and state | Cloudflare Workers + one Durable Object per room (Hibernation API, SQLite, alarms) | Authoritative, cheap at idle, global edge\[30\]\[51\] |
| Rules | Shared TypeScript rules package; phase state machine | Same validation on server and client |
| Storage | DO SQLite for live state; R2 for albums and share images | Simple, colocated |
| Dictionaries | SCOWL/ENABLE (English), Hunspell per language | Permissive licences (see below) |
| Moderation | OpenAI omni-moderation (text and image) + blocklists + reports queue | Free and multimodal\[52\] |
| AI (optional) | On-device Quick, Draw!-trained doodle classifier; small LLM for the Butler | About $0.002 per session |
| Distribution | Web, App Store/Play, Discord Activity (Phase 3) | Same web build |

**Word-list licences** (from the dedicated licence check):

| List | Licence | Commercial use |
|---|---|---|
| Collins Scrabble Words | © HarperCollins; private, non-commercial use only without a licence\[53\] | **Needs a licence**; also clear any "Scrabble" naming with Mattel. The US alternative, the NASPA Word List, has Community, Developer and Commercial tiers\[37\]\[54\] |
| ENABLE / ENABLE2K, 12dicts | Public domain\[36\] | Yes |
| SCOWL | Permissive (MIT/X11-style); keep notices, including WordNet and Ispell\[38\]\[55\] | Yes, with the copyright file |
| Hunspell engine | GPL/LGPL/MPL tri-licence\[56\] | Yes (use under MPL/LGPL) |
| Spanish (es) | GPL-3+ / LGPL-3+ / MPL-1.1+\[57\] | Yes (MPL/LGPL) |
| French (fr_FR) | MPL-2.0 (hyphenation LGPL-2.1+)\[58\] | Yes |
| German (de_DE, igerman98) | GPL 2/3\[59\] | Risky inside closed code; serve server-side or seek an alternative |
| Russian (ru_RU, Lebedev) | Reported BSD-style (thesaurus LGPL-2.1); verify the README\[57\]\[58\] | Likely yes |

**Small-model API prices** (USD per million tokens, December 2026):

| Model | Input / output | Source note |
|---|---|---|
| Claude Haiku 5.5 | $0.10 / $0.50 (up to 100K-token prompts); $0.50 / $2.50 above; up to 90% off with caching, 50% with batch\[40\] | Anthropic product page |
| Claude Haiku 4.5 | $1 / $5\[60\] | Anthropic launch post |
| GPT-6 Luna | $0.10–0.20 / $0.50–0.75 (short/long); Flex $0.05 / $0.25\[41\]\[61\]\[62\] | OpenAI pricing page (via search results; an earlier July post listed $0.20 / $1.20) |
| GPT-5 nano / GPT-5 mini / GPT-5.4 nano | $0.05 / $0.40; $0.25 / $2.00; $0.20 / $1.25\[63\] | Third-party trackers citing OpenAI |
| Gemini 3.5 Flash-Lite / 3.1 Flash-Lite / 2.5 Flash-Lite | $0.30 / $2.50; $0.25 / $1.50 (3.1 reportedly retiring 7 May 2027); $0.10 / $0.40 (reportedly legacy accounts only)\[64\]\[65\] | Third-party sites citing Google |
| Gemini 3.8 Flash | $0.75 / $3.75 introductory, reportedly rising to $1.50 / $7.50 on 1 January 2027\[66\]\[67\] | Third-party reports; verify |

### 6. Trust, safety and compliance approach

- **Before beta:**
  - complete and record an OSA illegal-content risk assessment and a children's risk assessment;
  - complete a Data Protection Impact Assessment (DPIA) against the 15 Children's Code standards.
- **Product controls:**
  - invite-only rooms; no public matchmaking, DMs or profiles;
  - host controls (kick, lock, chat off);
  - moderation before the reveal;
  - one-tap reporting with an acknowledged response;
  - family mode with curated packs.
- **Data:** guest data auto-deleted after 7 days; no ads, no behavioural profiling, geolocation off.
- **Review triggers:** revisit all of this before adding public lobbies, voice, or US child marketing (COPPA).

### 7. Monetisation and costs

**Recommendation: a "one pays, the table plays" model.** These prices are proposals, not market data:
- the core 10 games are free forever;
- an optional **Parlour Pass** (around £2.99/month or £19.99/year) unlocks Phase 2+ games, themed prompt packs, extra paper and ink themes and saved albums. Only the host needs it for the whole room to play premium games;
- one-off packs (e.g. a "Victorian Christmas" pack) at £1.99–£3.99.

**No ads:** they conflict with the Children's Code, the family positioning and the aesthetic.

**Running costs (estimates):**
- **Infrastructure:** Durable Objects with hibernation start at the $5/month minimum.\[26\]\[68\] Expect roughly tens of pounds a month at 10,000 monthly players, and low hundreds at 100,000, dominated by storage of albums and egress.
- **Moderation:** free.
- **LLM Butler:** under £0.01 per session.
- **Build:** the main cost is the team, about 4–5 people for 8 months.

### 8. Phased roadmap

| Phase | Timing | Scope | Team |
|---|---|---|---|
| **0. Paper and prototype** | Weeks 0–6 | Paper-test all 10 adaptations; clickable Figma; tech spike: Durable Object room + perfect-freehand canvas + Telephone Sketch end-to-end | Designer, 1 engineer, game designer |
| **1. MVP / closed beta** | Months 2–4 | 6 games (Telephone, Dumb Motions Drawn, Spirits, Telegrams, Teapot, Paper Soccer); link-join; reveal and share; moderation; risk assessments; 200 UK beta groups | + 2nd engineer, illustrator |
| **2. Public launch (UK)** | Months 5–8 | All 10 games; async inbox and push; native wrappers; Table mode; family mode; accessibility audit; Parlour Pass | + part-time T&S adviser |
| **3. Grow** | Months 9–14 | Phase 2–3 games including Sprouts and multilingual word games; Discord Activity; classroom mode | + 1 engineer (game AI) |
| **4. Later** | Year 2 | Call-companion games (Hat, Krokodil, Just a Minute); EU languages; US (COPPA review) | — |

### 9. Where the researchers agreed, conflicted, and how it was resolved

**Agreed:**
- link-join with no account;
- the app as the trusted leader;
- the reveal as the emotional peak;
- server-authoritative hidden information;
- private rooms first;
- Wordle-style spoiler-free sharing.

**Conflicts and resolutions:**

| Conflict | UX Designer | Games Master | Tech Expert | Resolution |
|---|---|---|---|---|
| Canvas engine | Wanted tldraw-grade polish | — | tldraw SDK needs a paid licence (quotes of ~$6k/yr reported by Hacker News users, per Quickdraw) and is overkill | **Custom canvas on perfect-freehand**: same ink quality, no licence or watermark |
| Library size | Fewer choices = more intuitive | Wanted 16+ games at launch | Each game adds QA load | **10 at launch** with a "Tonight's table" recommender; 6 in beta |
| Native vs web | Async needs reliable push | Async strategy games are key | Web is the only instant-join path; iOS push needs Home Screen install\[21\] | **PWA for MVP; native wrappers at launch** |
| AI Butler | Humans must stay central | Loved AI as leader, filler and judge | Cost trivial; safety and fairness risks | **Butler hosts, generates prompts, leads secret rules and plays grid bots; never overrules human votes by default** |
| Public lobbies and strangers | Wary | Wanted spectators and pick-up games | OSA and Children's Code risk rises sharply | **Invite-only at launch**; revisit with age assurance |
| Voice/video games | Prefer the user's own call | Wanted Krokodil, Dumb Crambo, The Hat | WebRTC adds cost and safety burden | **"Play alongside your call"**: the app deals cards and keeps score, the call carries the voice |
| Aesthetic | Clean modern | Victorian parlour flavour | Performance on low-end phones | **"Modern parlour"**: paper textures as lightweight assets, clean layout, motion optional |
| Sprouts at launch | — | Iconic, wanted early | Planar validation is research-grade\[32\] | **Phase 3 flagship** |

### 10. Key risks and open questions

- **Cold start:** party apps need groups. Mitigate with async 2-player games (Paper Soccer with Gran) and share cards as the growth loop.
- **Competition:** Gartic Phone and skribbl.io are free and entrenched. The differentiators are the curated multi-game parlour, the app-as-leader secret games, async play and the design.
- **iOS push friction:** may limit async retention until the native wrapper ships.
- **Moderation of drawings:** classifiers miss crude doodles. Rely on private rooms, host controls and reports; review false-positive rates in beta.
- **Word-list licensing:** confirm the German and Russian licences before shipping those languages.
- **Regulation is moving:** Ofcom's illegal content codes were amended with effect from 30 September and 2 November 2026, and draft Amendments (No. 3) were laid before Parliament on 16 November 2026. Assign someone to track Ofcom bulletins.
- **AI model churn:** model names and prices changed many times in 2026. Keep the Butler provider-agnostic.
- **Open questions:**
  - Should there be a paid "Table mode" for schools?
  - How far should prompt packs be localised versus translated?
  - Is White's "spirit" house rule (answering a ghost costs a life) fun or frustrating online? Beta-test both.

### 11. Success metrics

- **Activation:** median time from opening the link to the first stroke or letter, under 30 seconds; at least 85% of invitees who open a link join a game.
- **Fun:** game completion rate at least 80%; "Play again" in the same room at least 50% of sessions.
- **Growth:** at least 0.3 share cards per session; at least 20% of new rooms created by people first invited as guests.
- **Retention:** week-4 return of room creators at least 25%; async games with at least 70% of turns taken within 24 hours.
- **Safety:** reports under 1 per 1,000 messages; median report handling under 24 hours; zero unmoderated reveals.
- **Quality:** crash-free sessions at least 99.5%; remote stroke latency p95 under 150 ms in the UK.

---

## Caveats

- **Third-party sources:** several pricing and licensing figures come from third-party summaries rather than vendor pages, notably the tldraw ~$6k/yr quote (Hacker News reports relayed by Quickdraw; tldraw itself prices through sales), the Durable Objects cost examples, most Gemini and some OpenAI prices, and the German and Russian dictionary licences. Verify them before you commit.
- **Late-2026 models:** the LLM models named (e.g. Claude Haiku 5.5, GPT-6 Luna) are late-2026 releases reported by the licence-and-pricing check; prices were explicitly in flux, with a Gemini price change due on 1 January 2027.
- **Proposals, not data:** cost projections, monetisation prices, timelines and success thresholds are the researchers' planning estimates, not market data.
- **Not legal advice:** the regulatory summary is not legal advice. A UK online-safety and data-protection lawyer should review the risk assessments before beta.

## Sources

1. [These Design Principles Made Jackbox a Party Game Phenomenon](https://www.builtinchicago.org/articles/jackbox-games-design-party-pack)
2. [Gartic Phone Review & History — Everalonia](https://everalonia.com/games/gartic-phone.html)
3. [All Game Modes in Gartic Phone, Ranked](https://jagf.devcompanies.com/gartic-phone-all-game-modes-ranked/)
4. [All 13 Gartic Phone Modes Unlocked - TECH RORSCHACH](https://techrorschach.com/all-gartic-phone-modes/)
5. [Gartic Phone Game Modes](https://shapes.inc/fandom/gartic-phone/game-modes)
6. [Gartic Phone Updates: 4 Fresh Game Modes to Spark Your Creativity](https://medium.com/gartic/gartic-phone-updates-4-fresh-game-modes-to-spark-your-creativity-5bf7e1578974)
7. [Skribbl.io Mod Hub - Skribbl.io Mod Hub by sizzil](https://sizzil.itch.io/skribblio-mod-hub/devlog/1714921/skribblio-mod-hub)
8. [Skribbl.io](https://www.kizoogames.com/game/skribbl-io/)
9. [Skribbl.io — Play Free Online](https://ironsnout.io/skribblio)
10. [Josh Wardle on X: "Added a share button to Wordle that generates a spoiler-free emoji grid for you. Shoutout to @irihapeta for inventing such a cool way to share your results each day. 👇 ⬛⬛⬛⬛⬛ 🟨⬛🟨🟩⬛ 🟩🟩🟩🟩🟩 Wordle 180 3/6 Try it out: https://t.co/pZTmeT1p7E" / X](https://x.com/powerlanguish/status/1471493886031773707)
11. [GitHub - steveruizok/perfect-freehand: Draw perfect pressure-sensitive freehand lines. · GitHub](https://github.com/steveruizok/perfect-freehand)
12. [perfect-freehand - npm](https://www.npmjs.com/package/perfect-freehand/v/0.4.9?activeTab=readme)
13. [Paper Soccer — Free Online Game vs a Neural-Net AI](https://paper.soccer/)
14. [Paper Soccer](https://www.goobix.com/games/paper-soccer/)
15. [paper football](https://www.paper-football.com/)
16. [Enjoying Football... on Paper • PrintHouse Corporation](https://printhouse.co.uk/2014/06/paper-soccer-football-game/)
17. [Paper soccer — Grokipedia](https://grokipedia.com/page/Paper_soccer)
18. [What PWAs can and cannot do on iPhone in 2026](https://openpwa.net/news/pwas-on-iphone-what-works-and-what-does-not-october-2026/)
19. [PWA on iPhone in 2026: what works and what is missing](https://ecomize.pl/en/blog/pwa-on-iphone-for-business)
20. [Do Progressive Web Apps Work on iOS? The Complete Guide for 2026](https://www.mobiloud.com/blog/progressive-web-apps-ios/)
21. [Can a Web App Replace Your First iPhone App? PWA on iPhone in 2026 - DEV Community](https://dev.to/ashtech52/can-a-web-app-replace-your-first-iphone-app-pwa-on-iphone-in-2026-32ge)
22. [GitHub - discord/embedded-app-sdk: 🚀 The Discord Embedded App SDK lets you build rich, multiplayer experiences as Activities inside Discord. · GitHub](https://github.com/discord/embedded-app-sdk)
23. [Build a Discord Activity — Needle Engine](https://engine.needle.tools/docs/how-to-guides/deployment/playable-ads/discord-activities.html)
24. [How to Publish a Game on Discord Activities (2026)](https://app.cinevva.com/guides/publish-game-discord-activities)
25. [How I added online multiplayer to my browser games with Cloudflare Durable Objects - DEV Community](https://dev.to/almirgames/how-i-added-online-multiplayer-to-my-browser-games-with-cloudflare-durable-objects-327p)
26. [WebSocket vs WebRTC for Multiplayer Games \[2026\]](https://tech-insider.org/websocket-vs-webrtc-multiplayer-games-2026/)
27. [Cloudflare Durable Objects Pricing: Hibernation Math](https://leanopstech.com/blog/cloudflare-durable-objects-pricing/)
28. [Real-time Collaboration Engines & Sync 2026 Deep Dive - Liveblocks, PartyKit, Yjs, Automerge, ElectricSQL, Replicache, Zero (Rocicorp), Convex, Triplit, Jazz.tools, Loro — TT Lab Blog](https://ttlab.hopto.org/blog/culture/2026-05-16-realtime-collaboration-engines-sync-2026-liveblocks-partykit-yjs-automerge-electricsql-replicache-zero-jazz-tools-deep-dive?lang=en)
29. [Liveblocks vs PartyKit vs Custom for Real Time Features](https://yashveerlabs.vercel.app/blog/liveblocks-vs-partykit-vs-custom-for-real-time-features)
30. [Durable Objects Game Backend Tutorial \[2026\]](https://futuretweets.com/durable-objects-game-backend-tutorial-2026/)
31. [tldraw vs Excalidraw vs Miro: Best Open Source Whiteboard in 2026](https://meetrix.io/blogs/open-source-whiteboard-tools/)
32. [arxiv.org](https://arxiv.org/abs/2108.07671v1)
33. [A LOGIC PROGRAMMING MODEL OF THE GAME OF SPROUTS Ralph M. Butler, Selden Y.](https://dl.acm.org/doi/pdf/10.1145/31726.31779)
34. [Computer analysis of Sprouts](https://www.semanticscholar.org/paper/Computer-analysis-of-Sprouts-Applegate-Jacobson/286c54787d26231625cb6aedda9ef4b4e183c14e)
35. [Games of No Chance 4 MSRI Publications Volume 63, 2015](https://library.slmath.org/books/Book63/files/131105-LeMoine.pdf)
36. [Scribble-games](https://scribble-games.com/wordbuzz-scowl-copyright.txt)
37. [Tools - Scrabble & Word Finder](https://scrabble.collinsdictionary.com/tools/)
38. [The Word List And Its Licences](https://letterkit.co.uk/word-list)
39. [quickdraw-dataset/README.md at master · googlecreativelab/quickdraw-dataset · GitHub](https://github.com/googlecreativelab/quickdraw-dataset/blob/master/README.md)
40. [Claude Haiku \\ Anthropic](https://www.anthropic.com/claude/haiku)
41. [Pricing](https://developers.openai.com/api/docs/pricing)
42. [OpenAI API Pricing — All Models](https://www.usagepricing.com/ai-token-pricing/openai)
43. [OpenAI API Pricing 2026: Every Model, Compared](https://www.calcis.dev/pricing/openai)
44. [Ofcom publishes Protection of Children Codes of Practice and guidance](https://www.techuk.org/insights/news/ofcom-publishes-protection-of-children-codes-of-practice-and-guidance)
45. [Children first: How Ofcom's Children's code and age checks change the digital game](https://www.crowell.com/en/insights/client-alerts/children-first-how-ofcoms-childrens-code-and-age-checks-change-the-digital-game)
46. [Summary of Chapters](https://www.ofcom.org.uk/siteassets/resources/documents/consultations/category-1-10-weeks/consultation-online-safety---additional-safety-measures/statement-main-docs/summary-of-chapters.pdf?v=427943)
47. [Introduction to the Children's code](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/childrens-information/childrens-code-guidance-and-resources/introduction-to-the-childrens-code/)
48. [ICO publishes final version of Age Appropriate Design Code - Society for Computers & Law](https://www.scl.org/10795-ico-publishes-final-version-of-age-appropriate-design-code/)
49. [COPPA Compliance: Key Requirements COPPA Compliance: Requirements and Checklist](https://usercentrics.com/us/knowledge-hub/coppa-compliance/)
50. [COPPA Rule 2025 Amendments: Security and Retention Duties](https://nhimg.org/coppa-2025-rule-amendments-guide)
51. [Cloudflare Durable Objects in Practice: Building Stateful Edge Applications — Let's Build](https://letsbuildsolutions.com/blog/web-engineering/cloudflare-durable-objects-in-practice-building-stateful-edge-applications/)
52. [The AI Explainer: OpenAI Omni Moderation: How to Filter Text & Images for Free 🔥](https://theaiexplainer-blog.blogspot.com/2026/05/openai-omni-moderation-how-to-filter.html)
53. [Scrabble™ Tools - Collins Dictionary Language Blog](https://blog.collinsdictionary.com/scrabble/scrabble-Tools/)
54. [Licensing - NASPAWiki](https://www.scrabbleplayers.org/w/Licensing)
55. [scspell/SCOWL-LICENSE.txt at master · myint/scspell · GitHub](https://github.com/myint/scspell/blob/master/SCOWL-LICENSE.txt)
56. [GitHub - hunspell/hunspell: The most popular spellchecking library. · GitHub](https://github.com/hunspell/hunspell)
57. [Release Dictionare pentru detectarea datelor (2026-12-19) · realbasescu/Book-Universe · GitHub](https://github.com/realbasescu/Book-Universe/releases/tag/dictionare-2026-12-19)
58. [Debian](https://tracker.debian.org/media/packages/libr/libreoffice-dictionaries/copyright-126.8.0.3-1)
59. [GitHub - kotoshu/dictionaries · GitHub](https://github.com/kotoshu/dictionaries)
60. [Introducing Claude Haiku 4.5 \\ Anthropic](https://www.anthropic.com/news/claude-haiku-4-5)
61. [Advancing the price-performance frontier with GPT-5.6](https://openai.com/index/advancing-the-price-performance-frontier-with-gpt-5-6/)
62. [Pricing](https://developers.openai.com/api/docs/pricing?latest-pricing=ultrafast)
63. [OpenAI API Pricing Calculator: GPT-5 Token Costs](https://www.spurnow.com/en/tools/openai-chatgpt-api-pricing-calculator)
64. [Gemini Pricing in 2026: Plans, API Costs, and Is It Free?](https://geotoolbox.ai/blog/gemini-pricing)
65. [Gemini API Pricing (December 2026): Rates & Price Increases](https://benchlm.ai/google/api-pricing)
66. [Gemini API Pricing 2026: Every Model per 1M Tokens](https://scriptrun.ai/blog/gemini-api-pricing-every-model-per-1m-tokens)
67. [Google is quietly pricing out the developers and power users who built its AI ecosystem. Developers don't come back once they migrate their API keys and workflows - Google Antigravity - Google AI Developers Forum](https://discuss.ai.google.dev/t/google-is-quietly-pricing-out-the-developers-and-power-users-who-built-its-ai-ecosystem-developers-don-t-come-back-once-they-migrate-their-api-keys-and-workflows/214442)
68. [Cloudflare Durable Objects Game Server Setup \[2026\]](https://tech-insider.org/cloudflare-durable-objects-game-server-setup-2026/)
