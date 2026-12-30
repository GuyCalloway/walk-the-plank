# Inkwell: technical delivery plan for a build agent

30 Dec 2026 · @Guy

This plan takes Inkwell from an empty repo to a UK public launch in ten milestones (M0–M9), with a six-game closed beta after M8. A coding agent should work through it in order and stop at every human checkpoint.

## How the agent should work

The agent builds one milestone at a time, proves it with tests, records what it did, and stops for a person at every checkpoint marked **HUMAN**.

1. **Work in order.** Do not start a milestone until every acceptance check in the previous one passes in CI.
2. **Loop for each task:** read the spec section, write the tests first for rules and contracts, implement, then run lint, typecheck and tests. Commit on a branch and open a pull request with the milestone checklist.
3. **Keep four files at the repo root:**
   - `PLAN.md`: this document. Only a person edits it.
   - `PROGRESS.md`: milestone checklist, what is done, what is next, open questions for a person.
   - `DECISIONS.md`: one entry per decision this plan leaves open (date, choice, options considered, reason).
   - `AGENTS.md`: the exact commands to install, run, test and deploy.
4. **Check docs before using a library.** APIs move. Read the current official docs (see Reference docs) and pin exact versions. If the docs contradict this plan, follow the docs and log it in `DECISIONS.md`.
5. **Keep game rules pure.** No `Date.now()`, `Math.random()` or I/O inside rules code. Time and a seeded random number generator are passed in.
6. **Never leak secrets to clients.** Every game ships with a leak test (see Core contracts).
7. **Keep it small.** No new dependency without a one-line reason in `DECISIONS.md`. Do not use the tldraw SDK or the Collins Scrabble Words list.
8. **Never commit secrets.** Use `wrangler secret` and a gitignored `.dev.vars` file.
9. **Stop and ask** at each HUMAN checkpoint, and also when a task needs money, an account or legal judgement, when a rule here is ambiguous, or when a test still fails after three honest attempts. Write the question in `PROGRESS.md` with options and your recommendation.
10. **Definition of done for any task:** strictly typed, tested, linted, keyboard and screen-reader usable (for UI), and green in CI.

**Kickoff prompt for the agent:**

```text
You are building Inkwell. Read PLAN.md fully before writing code.
Work milestone by milestone, starting at M0. Follow "How the agent should work".
Keep PROGRESS.md and DECISIONS.md current. Stop at every HUMAN checkpoint
and write your question, options and recommendation in PROGRESS.md.
```

## Scope

The closed beta ships six games for live, invite-only play on the web. Public launch adds four games, async play, optional accounts and native app wrappers.

| Area | Closed beta (after M8) | Public launch (after M9) |
| --- | --- | --- |
| Games | Telephone Sketch, Dumb Motions Drawn, Spirits, Telegrams, Teapot, Paper Soccer | Adds Exquisite Corpse, Green Glass Door and The Seasons, Surrealist Q&A (with Stuff and Nonsense), Dots and Boxes |
| Play modes | Live only | Live and async (“by post”), Table mode, pass-and-play for 2-player grid games |
| Joining | Invite link or 4-letter code, name and avatar, no account | Same, plus optional accounts for history and async |
| Devices | PWA in any modern browser | PWA plus Capacitor wrappers for iOS and Android |
| Safety | Moderation before reveal, reports, host controls, family mode | Same, plus age band on accounts |
| Sharing | Spoiler-free share cards | Same, plus GIF albums |
| AI | None | Butler host features behind a flag; bots for Paper Soccer and Dots and Boxes |
| Money | None | Parlour Pass entitlements |
| Languages | English (en-GB), all strings externalised | English; other languages are backlog |

**Non-goals (do not build):** public lobbies or matchmaking with strangers, direct messages, friend discovery, public profiles, photo or file uploads, voice or video, ads, the tldraw SDK, an iMessage extension, and any backlog game before M9 is done.

## Architecture

Each room is one Cloudflare Durable Object (RoomDO) that owns the game state, the timers and every player’s WebSocket. It is the only authority, and it sleeps between moves, so idle async rooms cost almost nothing. Cross-room data lives in one D1 database.

```text
 Browser PWA (React)            Capacitor shell, iOS and Android (M9)
        │  HTTPS: create room, join, static assets
        │  WebSocket: intents, strokes, chat  ⇄  per-player views
        ▼
 Cloudflare Worker (router)
   /api/rooms                  create a room, return its code
   /api/rooms/:code/ws         upgrade, forward to RoomDO(code)
   /api/reports  /api/push  /api/me (M9)
   static assets
        │
        ▼
 RoomDO: one Durable Object per room, SQLite-backed
   ├─ hibernatable WebSockets, one per player device
   ├─ room wrapper + game reducer   (packages/engine, packages/games)
   ├─ timer queue in SQLite → the object's single alarm
   ├─ event log + snapshots          (SQLite)
   └─ view builder: filters state per player (hidden information)
        │ items to check (RPC)              │ share images, albums
        ▼                                   ▼
 Moderation Worker (service binding)      R2 bucket
   strokes → SVG → PNG (resvg-wasm)
   text and PNG → OpenAI omni-moderation
   verdict returned to RoomDO

 D1 (central): reports, accounts, room memberships (async inbox),
               push subscriptions, entitlements
 Butler adapter (M9, flagged): provider-agnostic LLM calls
```

- **Request path:** the Worker creates a room by code, then upgrades each player’s WebSocket and forwards it to `RoomDO(code)` via `idFromName(code)`.
- **Inside the room:** clients send intents; the room validates them, runs the game reducer, persists the event, and sends each player only their own view.
- **Moderation:** the room hands submissions to the moderation Worker over a service binding and holds them until a verdict arrives.
- **Why not a CRDT library:** only one person draws on a given page at a time, so a server-ordered stroke stream is enough. Yjs is reserved for a possible free-doodle mode later.

## Stack and repo layout

Everything is strict TypeScript in one pnpm monorepo, so the same rules code runs on the server and the client.

| Layer | Choice | Notes |
| --- | --- | --- |
| Client | React, Vite, vite-plugin-pwa, React Router, Zustand | CSS Modules with CSS custom properties for design tokens; no runtime CSS-in-JS |
| Draw pad | Canvas 2D + perfect-freehand (MIT) | Custom package; no tldraw SDK |
| i18n | i18next + react-i18next | Every string externalised from M1; en-GB only at first |
| Server | Cloudflare Workers, SQLite-backed Durable Objects, Hibernation WebSocket API, alarms | Config in `wrangler.jsonc` with dev, staging and production environments |
| Central data | Cloudflare D1 | Reports, accounts, memberships, push subscriptions, entitlements |
| Files | Cloudflare R2 | Share images, albums, word lists |
| Validation | zod | Shared protocol schemas in `packages/protocol` |
| Moderation | OpenAI `omni-moderation-latest`, `@resvg/resvg-wasm` | Separate Worker behind a service binding; confirm resvg runs in Workers during M6 |
| Tests | Vitest, `@cloudflare/vitest-pool-workers`, Playwright, fast-check | See Quality bar |
| Lint and format | Biome | One tool for both |
| CI/CD | GitHub Actions + Wrangler | Preview deploy per pull request |
| Native (M9) | Capacitor | iOS and Android wrappers, native push |
| Analytics | Workers Analytics Engine | Cookieless, server-side events only |

```text
inkwell/
├─ PLAN.md  PROGRESS.md  DECISIONS.md  AGENTS.md  THIRD_PARTY_NOTICES.md
├─ apps/
│  ├─ web/            React PWA: screens, layouts, i18n
│  ├─ worker/         router Worker, RoomDO, wrangler.jsonc, D1 migrations
│  └─ moderation/     moderation Worker: rasterise and classify
├─ packages/
│  ├─ protocol/       zod schemas, message types, protocol version
│  ├─ engine/         GameDefinition types, room wrapper, timers, seeded RNG, test harnesses
│  ├─ games/
│  │  ├─ thirty-one/          engine test game (M2)
│  │  ├─ telephone-sketch/    rules.ts  view.ts  content/  rules.test.ts  leak.test.ts
│  │  └─ …                    one folder per game, same shape
│  ├─ canvas/         capture, render, encode and decode, replay, export
│  ├─ ui/             tokens, components, icons, sounds
│  ├─ dictionaries/   build scripts; generated lists are gitignored
│  └─ content/        prompt packs (JSON) with a review status per item
└─ tools/
   ├─ bots/           headless bot clients for simulation and load tests
   └─ scripts/        dictionary build, pack lint, seed data
```

## Core contracts

Every game is a pure, deterministic reducer behind one interface, and clients only ever receive what `view()` returns. Build these contracts in M2 and change them only through `DECISIONS.md`.

### Game interface

```ts
export type PlayerId = string;
export type Phase = 'lobby' | 'secret' | 'play' | 'reveal' | 'vote' | 'results';

export interface GameMeta {
  id: string;                          // 'telephone-sketch'
  name: string;
  origin: string;                      // credit line on the game card
  players: { min: number; max: number };
  async: boolean;                      // can run "by post"
  inputs: Array<'draw' | 'tap' | 'type'>;
  howToPlay: { purpose: string; start: string; play: string; end: string };
  defaultConfig: Record<string, unknown>;
}

export interface Ctx {
  now: number;                         // supplied by the room, never read inside rules
  rng: () => number;                   // seeded per room and event sequence
  players: PlayerInfo[];               // seat order, names, connection state
  config: GameConfig;
}

export interface GameDefinition<S, I, V> {
  meta: GameMeta;
  intentSchema: ZodType<I>;
  setup(ctx: Ctx): Result<S>;
  reduce(state: S, intent: I, actor: PlayerId, ctx: Ctx): Result<S>;
  onTimer(state: S, timerId: string, ctx: Ctx): Result<S>;
  onLeave(state: S, player: PlayerId, ctx: Ctx): Result<S>;
  onVerdict(state: S, itemId: string, verdict: Verdict, ctx: Ctx): Result<S>;
  view(state: S, viewer: PlayerId): V;           // the ONLY game data a client receives
  secretsFor(state: S, viewer: PlayerId): string[]; // values this viewer must never receive
  phase(state: S): Phase;
  isOver(state: S): boolean;
  results(state: S): Results;
}

export type Result<S> =
  | { ok: true; state: S; effects: Effect[] }
  | { ok: false; error: { code: string; message: string } };

export type Effect =
  | { kind: 'timer.set'; id: string; at: number }
  | { kind: 'timer.clear'; id: string }
  | { kind: 'moderate'; itemId: string; input: ModerationInput }
  | { kind: 'notify'; to: PlayerId[]; template: string }   // push, M9
  | { kind: 'event'; name: string; data: Record<string, unknown> };
```

### Room wrapper and phases

- The room wrapper owns the lobby, starting a game, “Play again” and “Pick another”. The game owns everything between its first and last phase.
- Games use any subset of `secret → play → reveal → vote → results`, in that order. Phase changes happen only inside reducers.
- The wrapper turns each effect into an action: it stores timers, calls moderation, sends notifications and records analytics events.

### Protocol

- **Client to server:** `hello {roomCode, token?, protocolVersion}`, `intent {seq, body}`, `stroke {pageId, strokeId, chunk}`, `strokeEnd {pageId, strokeId}`, `undo {pageId}`, `chat {text, replyTo?}`, `report {targetId, reason}`, `ping`.
- **Server to client:** `welcome {playerId, token?, snapshot}`, `view {rev, view}`, `stroke {pageId, strokeId, author, chunk}`, `chat {message}`, `timer {id, endsAt}`, `error {code, seq?}`, `upgradeRequired`.
- Validate every message with zod; drop and count invalid ones. Close a socket that sends no valid `hello` within 5 seconds.
- Send the full view after each change at first. Add diffs only if measured payloads need it.
- Batch outgoing frames and flush every 50 ms; Cloudflare recommends batching or flushing every 50–100 ms.

### Hidden information

- The room sends a player only `view(state, player)` plus the stroke and chat streams that view permits.
- **Leak test (required for every game):** bots play full games while a harness records every frame sent to each player, then asserts that no string from `secretsFor(state, player)` appears in that player’s frames.

### Strokes

- Logical canvas: 1200 × 900 units (4:3), scaled to the container and `devicePixelRatio`, so drawings look identical on every device.
- Point: `[x, y, pressure 0–255, dt ms]`, integers. Stroke: `{id, author, tool: 'pen' | 'eraser', size: 1 | 2 | 3, colour: 0–7, points}`.
- Encode points as delta + varint in binary WebSocket frames. Stream live chunks every 50 ms. Simplify with Ramer–Douglas–Peucker at stroke end.
- Erasing is a vector stroke drawn with `destination-out`, so replay stays exact. Undo removes the author’s last stroke on the server.
- Limits per page: 2,000 strokes and 300 KB encoded.

### Timers

- A Durable Object can have only one alarm at a time, and calling `setAlarm()` replaces the existing one. Keep a `timers` table and always set the alarm to the earliest entry.
- Alarms run at least once, so firing must be idempotent: check that the timer row still exists, delete it, then call `onTimer`.
- Catch every error inside `alarm()` and reschedule, as Cloudflare advises, so retries never run out. Clients only display `endsAt`.

### Persistence

- Use SQLite through `ctx.storage.sql.exec`, with tables `meta`, `players`, `events` (append-only), `snapshots`, `strokes`, `chat`, `moderation` and `timers`.
- Rebuild state from the latest snapshot and replay later events through the same reducer. Snapshot every 50 events and at each phase change, with a schema version and upgrade functions.
- In-memory state resets when the object hibernates and the constructor runs again on wake. Keep the constructor light and lazily load state from SQLite.
- Expire rooms 7 days after the last activity by calling `deleteAll()`. Set the compatibility date to 2026-02-24 or later, so `deleteAll()` also clears the alarm.

### Identity and room codes

- **Guest token:** on first join the Worker issues a random 128-bit token, returned once and stored on the device. The room stores only its hash. Reconnecting with the token restores the same `playerId`.
- **Socket attachment:** store `{playerId, deviceId}` with `serializeAttachment`. The limit is 16,384 bytes, and attachments are lost when the connection closes.
- **Host:** the room creator. If the host is gone for more than 60 seconds, host passes to the next seat.
- **Codes:** 4 letters from BCDFGHJKLMNPQRSTVWXZ (no vowels, so no rude words), giving 160,000 codes. Map codes with `idFromName(code)` and retry on collision with an active room. Invite links take the form `/r/CODE`. Rate-limit join attempts to 20 per minute per IP address.

## Milestones M0–M4: foundations to the first playable game

M0–M4 end with Telephone Sketch playable end to end on staging. That is the first real test of the room, engine and draw pad together.

### M0 Foundations

**Goal:** a clean monorepo that builds, tests and deploys a hello-world app to staging.

1. Create the monorepo and folders from Stack and repo layout, with strict TypeScript, Biome, Vitest and Playwright.
2. Add GitHub Actions for lint, typecheck, test and build on every pull request, plus a preview deploy.
3. Add `wrangler.jsonc` with dev, staging and production environments, and a Worker that serves the web app’s static assets.
4. Write `AGENTS.md`, `PROGRESS.md`, `DECISIONS.md` and `THIRD_PARTY_NOTICES.md`.
5. **HUMAN:** provide the Cloudflare account (Workers Paid plan), domain and GitHub repository.

**Acceptance:**

- [ ] A clean clone passes `pnpm install && pnpm test && pnpm build`.
- [ ] CI runs on every pull request and posts a preview URL.
- [ ] The staging URL serves the app shell.

### M1 Rooms and realtime

**Goal:** people can create a room, join by link and chat, and reconnect without losing their seat.

1. Add `POST /api/rooms`, which returns a code, and a join screen at `/r/:code` that asks only for a name and picks an avatar.
2. Upgrade the WebSocket and forward it to `RoomDO(code)` using the Hibernation API (`ctx.acceptWebSocket`, `webSocketMessage`, `webSocketClose`).
3. Implement `hello` and `welcome`, guest tokens, presence, host role and host handover.
4. Add chat with zod validation, a rate limit of 5 messages per 5 seconds, and a blocklist pre-filter. Full moderation arrives in M6.
5. Persist players and chat in SQLite, send a snapshot on reconnect, and expire rooms after 7 days.
6. Write integration tests with `@cloudflare/vitest-pool-workers`.

**Acceptance:**

- [ ] Three test clients join, chat and see presence changes.
- [ ] A client that drops and reconnects with its token gets the same `playerId` and a full snapshot.
- [ ] Room state survives the object being evicted and woken.
- [ ] A socket without a valid `hello` closes after 5 seconds.
- [ ] Two real phones on staging can join by link and chat.

### M2 Engine and protocol

**Goal:** the game engine runs any `GameDefinition` with timers, persistence, views and test harnesses.

1. Build `packages/protocol` (schemas and versioning) and `packages/engine` (interfaces, room wrapper, timer queue, seeded RNG, event log, snapshots, replay, view builder).
2. Build the leak-test harness and the bot harness in `tools/bots`. Bots send random legal intents.
3. Build **Thirty-One** as the engine test game: players take turns saying 1–3 consecutive numbers counting up, and whoever must say 31 loses. Add a 15-second turn timer and a plain UI.

**Acceptance:**

- [ ] 1,000 random Thirty-One games with 2–8 bots all end.
- [ ] Replaying any game’s events reproduces an identical state hash.
- [ ] Timers fire correctly after the object is evicted, and firing the same alarm twice has no effect.
- [ ] The leak harness runs in CI.

### M3 Draw pad

**Goal:** a draw pad that feels like ink on any device and streams to other players in real time.

1. Capture pointer events, including coalesced events. Use real pressure for pens; for mouse and touch, let perfect-freehand simulate pressure from speed (`simulatePressure`).
2. Render with `getStroke` and the README’s `getSvgPathFromStroke` helper into a `Path2D`, at the fixed 4:3 logical size.
3. Add tools: pen in 3 sizes, 8 colour-blind-safe colours, eraser, undo and redo (two-finger tap undoes), and clear. Ignore touch while a pen is active.
4. Encode and decode strokes, stream live chunks, render remote strokes, and replay at adjustable speed.
5. Export PNG on the client and SVG on both client and server.
6. Build a `/dev/canvas` demo page.

**Acceptance:**

- [ ] Property test: encoding then decoding any stroke returns the same stroke.
- [ ] Local ink renders in under 16 ms a frame with Playwright’s 4× CPU throttling.
- [ ] A second client on staging sees remote strokes within 150 ms at p95 from the UK.
- [ ] A page at the 2,000-stroke limit still renders and replays smoothly.

### M4 Vertical slice: Telephone Sketch

**Goal:** one complete game, from lobby to results, built to the spec in Game specs.

1. Implement Telephone Sketch rules, view, timers (including No Rush), timeouts and reveal.
2. Build minimal screens: lobby, write, draw, caption, waiting, reveal album with stroke replay, results.
3. Add bot simulations for 4–20 players and the leak test.
4. **HUMAN:** playtest with two real groups, then decide whether to continue to M5.

**Acceptance:**

- [ ] 500 bot games with 4–20 players end with complete albums.
- [ ] The leak test passes.
- [ ] A real group of 5 finishes a game on staging with no errors.
- [ ] Playtest feedback is recorded in `PROGRESS.md` and the person has approved moving on.

## Milestones M5–M8: to the closed beta

M5–M8 turn the slice into a safe, polished six-game beta that can run with 200 UK groups.

### M5 Design system and app shell

**Goal:** the “modern parlour” look and every core screen, accessible from the start.

1. **Tokens:** paper, ink, accent and per-game colours; a light “paper” theme and a dark “lamplight” theme; spacing and type scales.
2. **Type:** a humanist serif for titles and the telegram voice, a legible sans-serif for UI and chat, and a dyslexia-friendly option with wider spacing.
3. **Components:** LeaderCard (phase, turn, tap-to-peek secret, timer), TimerRing, GuessBar, ChatSheet, ChoiceChips, RevealCard, VoteStamp, ShareCard, PlayerChip (avatar, name and pattern), Hallway.
4. **Screens:** Home, Game shelf with a “Tonight’s table” filter by headcount, Lobby (link, QR code, room code, players, host settings), the three in-game layouts (draw pad, parlour table, grid), Reveal, Vote, Results.
5. **Layouts:**
   - phone portrait: canvas in the top 60%, chat as a bottom sheet collapsed to a one-line guess bar, no keyboard during drawing turns;
   - tablet and desktop: canvas on the left, leader card and chat on the right.
6. **How to play:** every game opens on a Purpose / Start / Play / End card, followed by a short practice turn.
7. **Motion and sound:** paper fold, ink blot and turn bell, all respecting reduced-motion and mute settings. Haptics are light and optional.
8. **HUMAN:** sign off the visual direction and commission textures, avatars, sounds and illustrations.

**Acceptance:**

- [ ] axe-core reports no serious or critical issues on any screen.
- [ ] A keyboard-only user can complete Telephone Sketch as a writer and captioner.
- [ ] Screenshots at 360×740, 768×1024 and 1440×900 pass visual review in both themes.
- [ ] Every user-facing string comes from i18n files.

### M6 Safety layer

**Goal:** nothing reaches a reveal unmoderated, and hosts and players have the controls they need. Policy details are in Safety, privacy and compliance.

1. Build the moderation Worker: rasterise strokes to PNG via SVG and resvg-wasm, then call `omni-moderation-latest` for text and images. Spike resvg in Workers first and log the result.
2. Gate the reveal: an item is held until it has a verdict, and an item with no verdict after 10 seconds is shown as “held for review”.
3. Moderate chat as the policy section describes, with separate standard and family thresholds in config.
4. Add reports: a one-tap report on any message, drawing or written card, stored in D1 with a content snapshot, plus an admin review page behind Cloudflare Access.
5. Add host controls: remove player, lock room, chat off (drawing-only), end game.
6. Build family mode: curated packs only, quick-chat presets instead of free chat, stricter thresholds.
7. Add retention jobs and a data inventory at `docs/data-inventory.md`.
8. **HUMAN:** provide the OpenAI API key; complete the risk assessments, DPIA and privacy notice using the data inventory; name an owner for reports.

**Acceptance:**

- [ ] Fixture tests: a flagged drawing is hidden from everyone except its author, and a blocked phrase never reaches other players in family mode.
- [ ] An invariant test across all games: no item without a passing verdict appears in any reveal view.
- [ ] A report appears on the admin page within 5 seconds.
- [ ] Rooms and reports are deleted on schedule in a time-travel test.

### M7 Beta games

**Goal:** the other five beta games, each built to its spec: Dumb Motions Drawn, Spirits, Telegrams, Teapot and Paper Soccer.

1. Build each game in its own folder with rules, view, How to play card, practice turn, content pack and tests.
2. Build the dictionary pipeline for Spirits:
   - combine ENABLE (public domain) with SCOWL’s en-GB lists (permissive licence; keep its copyright notice);
   - lowercase, letters a–z only, 2–15 letters, minus an offensive-word blocklist;
   - store the sorted list in R2 and load it into room memory on first use; check prefixes with binary search.
3. Write content packs as JSON with a review status on every item: trades for Dumb Motions, homonyms for Teapot, phrase prompts for Telephone Sketch.
4. **HUMAN:** review every content pack and playtest each game.

**Acceptance, per game:**

- [ ] Every test case listed in its spec passes.
- [ ] The leak test passes.
- [ ] 500 bot games end with valid results.
- [ ] The person has signed off the playtest and the content pack.

### M8 Beta hardening

**Goal:** the beta is measurable, robust under load and safe to hand to groups the team doesn’t know.

1. **Share cards:** spoiler-free PNG generated on the client, the Web Share API, and a deep link back to the game.
2. **Analytics:** send success-metric events to Workers Analytics Engine (see Quality bar).
3. **Errors:** error tracking on client and Worker, with alerts.
4. **Load:** test 500 concurrent rooms of 8 bots each, and run a 24-hour soak with hibernating rooms.
5. **Security:** review tokens, rate limits and input validation; fuzz the protocol with fast-check.
6. **Accessibility:** run a full audit against WCAG 2.2 AA.
7. **Release controls:** a feature flag per game, invite codes for creating rooms, and a tested production deploy and rollback.
8. **HUMAN:** decide go or no-go for the beta, supply the invite list, and publish the privacy notice.

**Acceptance:**

- [ ] View latency stays under 200 ms at p95 under load.
- [ ] No errors and no lost rooms in the 24-hour soak.
- [ ] Rolling back production takes under 5 minutes in a rehearsal.
- [ ] Every success metric in Quality bar appears on a dashboard.

## Milestone M9: public launch, then the backlog

M9 adds the last four launch games, async play, accounts, Table mode, native wrappers and the Parlour Pass. Several of its decisions belong to a person, so expect more stops here.

### M9 Public launch

1. **Launch games:** Exquisite Corpse, Green Glass Door and The Seasons, Surrealist Q&A (with Conditionals and Stuff and Nonsense modes) and Dots and Boxes. Add the Teapot variants (Teekesselchen; How? Where? When?) and a Boston Telegrams mode.
2. **Async play:**
   - long timers per game, set in config;
   - a “Your games” inbox backed by D1 memberships;
   - Web Push using VAPID keys and a WebCrypto-based library that runs in Workers (log the choice);
   - on iPhone, web push needs the app added to the Home Screen, so prompt after a player’s first async game;
   - email reminders as a fallback (**HUMAN:** choose an email provider).
3. **Optional accounts:** email magic link or passkeys (**HUMAN:** choose), a self-declared age band, family mode forced for under-13s, account deletion and data export.
4. **Table mode:** a shared-screen route at `/r/:code/table` showing the board and reveals while phones act as controllers. Add pass-and-play on one device for Paper Soccer and Dots and Boxes.
5. **Native wrappers:** Capacitor builds for iOS and Android, native push through APNs and FCM, and universal or app links for invites. **HUMAN:** developer accounts, store listings and app review.
6. **Parlour Pass:**
   - an entitlements table in D1, where the host’s pass unlocks premium games for the whole room;
   - Stripe Checkout on the web;
   - **HUMAN:** decide pricing and how to handle in-app purchase rules on iOS and Android before the agent builds native payments.
7. **Butler, behind a flag:**
   - a provider-agnostic `llm` adapter, with every output moderated;
   - jobs: drafting prompt packs offline for human review, host lines for Green Glass Door, and tie-break commentary;
   - it never decides a human vote and never chats freely with minors.
8. **Bots:**
   - Paper Soccer: alpha-beta search over whole turns, including bounce chains, at three levels;
   - Dots and Boxes: easy (never give away a third side) and medium (chain counting).
9. **HUMAN:** accessibility audit by a person, legal review complete, trademark check on the name “Inkwell”, launch go or no-go.

**Acceptance:**

- [ ] All 10 games pass their spec tests, leak tests and 500-game bot runs.
- [ ] An async Paper Soccer game between two phones completes over 3 days, with push on both.
- [ ] A load test at 5× the beta’s peak rooms meets the latency budgets.
- [ ] The iOS and Android builds pass store review.

### Backlog (after launch)

Do not start these until a person reprioritises them.

- **Quick 2-player and writing games:** Sim, Ultimate Tic-Tac-Toe, Jotto, Bulls and Cows, Bequests, Biography, Hinky Pinky, Gardening.
- **App-run deduction:** Famous Characters, It, What Is My Thought Like?, The Impossible Cat (as a timed chat relay).
- **Engines and languages:** Hex, Bridg-it, Racetrack, Sprouts (needs a planar-curve engine), Balda, the Shiritori family, Categories, Fictionary, Squiggle Game, Mafia, Raja Mantri Chor Sipahi, Kitendawili riddle packs made with Swahili speakers.
- **Play alongside a call:** The Hat, Krokodil, Just a Minute, Cross-questions and Silly Answers.
- **Platforms:** a Discord Activity using the same web build, a classroom mode, more languages.

## Game specs: drawing games

Each spec lists what the rules code must do. Times are defaults in `defaultConfig`, given as live / async. Every written or drawn item is moderated on submit and held until its verdict (see M6).

### Telephone Sketch

*4–20 players · draw, type · live or async · origin: the folk game Eat Poop You Cat, inventor unknown*

- **Purpose:** watch phrases mutate through alternating drawings and captions. Nobody wins; the album is the payoff.
- **Setup:** one book per player, owned by their seat. Steps = min(players − 1, `maxSteps` = 10).
- **Routing:** at step k, seat i works on book (i − k) mod N. Each player touches each book at most once.
- **Phases:** `play` (write → draw → caption → draw …) → `reveal` → `vote` (optional favourite page) → `results`.
- **Intents:** `submitText {text}` (phrase or caption, 1–80 characters), strokes through the canvas stream, `submitDrawing {}`, `advanceReveal {}` (host), `vote {pageId}`.
- **View rules:** during play, a player sees only the previous page of the book in front of them. During reveal, everyone sees the pages revealed so far.
- **Timers:** write 60 s / 24 h; draw 90 s / 24 h; caption 40 s / 24 h. With **No Rush** on (live only), a step’s timer starts once half the players have submitted.
- **Timeouts and leaving:** routing is fixed at setup. A late drawing submits whatever strokes exist, or a “the artist wandered off” card if blank. A blank phrase or caption becomes a pack prompt marked “filled in by the Butler”. A player who leaves is treated as timing out.
- **Reveal and end:** go book by book, page by page; the host taps Next (or it advances every 6 s). Drawings replay at 3× speed. After the last book, tally favourite votes and show the share card: a thumbnail strip with the final caption hidden.
- **Tests:**
  - for N = 4–20, no player receives two pages of the same book;
  - the leak test: no other book’s content appears in a player’s views before reveal;
  - every timeout path fills a page;
  - pages are revealed in order.

### Dumb Motions Drawn

*3–12 players · draw, type, tap · live · origin: Mary White, The Book of a Hundred Games (1896), mime game redrawn*

- **Purpose:** the drawer draws a trade; guessers name it fastest. The highest score wins.
- **Setup:** each player is the drawer once (`turnsEach` 1–2), in seat order.
- **Turn:**
  1. **Choose (15 s):** the drawer picks one of 3 trades from the pack. On timeout, the first is picked.
  2. **Draw (80 s):** guessers see the first and last letters and blanks for the rest, as in White’s original. At 50% and 75% of the time, one more letter is revealed.
  3. **Guess:** each guesser gets one guess per hint stage, so at most 3 per turn. A near miss (edit distance 1 on words of 6+ letters) shows “close!” privately and does not use up the guess.
- **Matching:** lowercase, strip accents, punctuation and a leading “a”, “an” or “the”, then compare against the trade and its listed synonyms.
- **Chat:** a correct guess shows as “✓ guessed” to others. Players who have guessed chat only with each other until the turn ends.
- **Scoring:** guesser 50 + 50 × (time left ÷ draw time), rounded; drawer 25 for each correct guesser.
- **End of a turn:** everyone has guessed or time is up. Reveal the word and replay the drawing.
- **End of the game:** after the last turn; the highest total wins.
- **Tests:**
  - the leak test: the trade never appears in a guesser’s view beyond the revealed letters;
  - the drawer cannot guess;
  - the one-guess-per-stage limit holds;
  - scoring matches the formula.

### Exquisite Corpse

*3–8 players · draw, type, tap · live or async · origin: Paris Surrealists, 1920s*

- **Purpose:** draw head, body and legs of creatures without seeing the rest, then name the best one.
- **Setup:** creatures = players. Each creature has 3 sections (head, body, legs), each a full 4:3 page.
- **Routing:** at section s (0–2), seat i draws section s of creature (i + s) mod N. Every player draws three sections of three different creatures.
- **The fold:** the drawer of sections 1 and 2 sees only the bottom 5% strip (45 units) of the section above. The server clips those strokes to the strip and sends only the clipped segments, never whole strokes.
- **Timers:** 60 s / 24 h per section; naming 45 s / 24 h; voting 30 s / 24 h.
- **Reveal:** unfold each creature top to bottom with stroke replay.
- **Naming and vote:** each player may submit one name per creature. Then everyone votes for the best name, but not their own.
- **End:** the most-voted name wins. Each creature’s share card shows the creature and its winning name.
- **Tests:**
  - clipping never sends a point outside the strip;
  - with N = 3, each player draws all three sections once, on three different creatures;
  - the leak test passes.

## Game specs: word and writing games

These games use the parlour table (the draw pad area shows the shared word or cards) and the guess bar. Players can still doodle in the margin while they wait.

### Spirits

*2–8 players · type, tap · live · origin: Mary White, The Book of a Hundred Games (1896)*

- **Purpose:** add letters to a growing word without being the one to finish a real word. The last player with lives left wins.
- **State:** `fragment`, living players in seat order, `lives` (3 each), `spirits`, `lastAdder`, `current`.
- **Intents:** `addLetter {letter}` (a–z, appended to the end), `challenge {}`, `answerChallenge {word}`.
- **Completing a word:** after each letter, if the fragment has 4+ letters and is in the dictionary, the adder loses a life.
- **Challenges:** instead of adding a letter, the current player may challenge the last adder. The challenged player has 30 s to type a dictionary word that starts with the fragment and is longer than it. If they do, the challenger loses a life; otherwise the challenged player does.
- **Turns:** the first word starts with a seeded random player. After any lost life, the fragment clears and the loser starts the next word, or the next living player if the loser is now a spirit. Turn timer 30 s; a timeout loses a life.
- **Spirits:** a player at 0 lives becomes a spirit. Spirits cannot add letters, and their chat appears in ghostly ink.
- **Haunting** (host toggle, on by default): a living player who replies to a spirit’s message (the reply action, or an @mention of a spirit) loses a life. Each player sees a one-time warning first.
- **End:** one living player remains. Results show the order players became spirits.
- **Tests:**
  - completion is detected at 4+ letters only;
  - both challenge outcomes, and a challenge timeout;
  - the haunting rule with the toggle on and off;
  - a 2-player game ends correctly;
  - every answer word is checked against the dictionary.

### Telegrams

*2–12 players · type, tap · live or async · origin: Mary White, The Book of a Hundred Games (1896)*

- **Purpose:** turn ten random initials into the best ten-word telegram. The most votes wins.
- **Setup:** 3 rounds (configurable). Each round, draw 10 letters weighted by English initial-letter frequency. Allow at most one of J, K, Q, V, X, Y, Z, and no letter more than twice.
- **Write phase (5 min / 24 h):** the client checks initials as the player types; the server checks again on submit.
- **Validation:** split on whitespace; ignore “STOP” tokens; a hyphenated compound counts as one word; leading quotes and punctuation are ignored. The result must be exactly 10 words, and word k must start with letter k. Send specific errors (“word 4 should start with T”).
- **Reveal:** anonymous cards in seeded random order, styled as a period telegram form.
- **Vote:** one vote each (two with 6+ players), never for your own card; the server checks ownership. With 2 players, each rates the other’s telegram 1–5 instead, and the higher rating wins the round.
- **Timeouts:** in live play, an invalid or missing telegram at timeout scores nothing that round.
- **Scoring and end:** 1 point per vote received. After the last round, the highest total wins; ties are shared.
- **Boston Telegrams mode (M9):** each player gets one letter for every word, then writes a ten-word reply to the card passed from their right.
- **Tests:**
  - validator cases: STOP, hyphens, punctuation, wrong count, wrong initial;
  - no one can vote for their own card;
  - author identities never appear in views before results (leak test);
  - the 2-player rating path.

### Surrealist Q&A

*3–10 players · type, tap · live or async · origin: Paris Surrealists, the “Definitions” game*

- **Purpose:** pair questions and answers written blind, then vote for the best accidental poem.
- **Write phase (3 min / 24 h):** each player writes one question (ending in “?”) and one answer, each up to 100 characters, on separate cards. Helper starters: “What is…?”, “Why…?”, “It is…”, “Because…”.
- **Pairing:** a seeded random derangement, so no one’s question meets their own answer.
- **Reveal:** one pair at a time, showing the question then the answer.
- **Vote:** one vote for the best pair, never a pair you wrote half of. With 3 players, each player can vote for only one pair; that is expected.
- **Scoring and end:** both authors of a voted pair score 1 point per vote. 3 rounds; the highest total wins.
- **Modes:**
  - **Conditionals:** “If…” or “When…” clauses paired with consequences.
  - **Stuff and Nonsense:** 8 slots in order (article, adjective, noun, past-tense verb, adverb, number, adjective, plural noun) are dealt round the table; with fewer than 8 players some take two. The sentence is revealed word by word, and players vote when there is more than one sentence.
- **Tests:**
  - the derangement holds for N = 3–10;
  - authors stay anonymous until results;
  - question and answer validation;
  - slot dealing for every player count.

## Game specs: deduction and grid games

In the deduction games the app plays the Victorian leader who knows the secret. In the grid games it enforces every rule, so legal moves can be highlighted.

### Teapot

*4–10 players · type, tap · live · origin: Mary White, The Book of a Hundred Games (1896); survives as the German Teekesselchen*

- **Purpose:** the guesser finds a hidden word with several meanings from clues that say “teapot” in its place. The lowest clue count wins.
- **Rounds:** until every player has been the guesser once.
- **Secret phase (20 s):** the guesser sees the Hallway. The others see 3 candidates from the homonym pack (each entry: word, senses, accepted forms) and tap one. The majority wins; a tie is broken by seeded random choice.
- **Clue phase:** clue-givers take turns in seat order, skipping the guesser, with 45 s each.
- **Clue validation:** a clue must contain “teapot” as a whole word and must not contain the secret word, any accepted form, or a 4+ letter stem of it. Rejections are private and give the reason.
- **Guessing:** after each clue, the guesser may make one guess (15 s), matched against the accepted forms after normalising.
- **Next guesser:** on a correct guess, the giver of the last clue becomes the next guesser, as in White’s rule. If they have already guessed, use the next seat that hasn’t.
- **Failure:** after two full rounds of clues without a correct guess, reveal the word.
- **Scoring and end:** the guesser’s score is the number of clues used; a failure scores the clue total + 2. Lowest total wins.
- **Variants (M9):**
  - **Teekesselchen:** two players each take one sense and alternate “My teapot…” clues.
  - **How? Where? When?:** the guesser asks a chosen player one of the three questions, and answers follow the same validation.
- **Tests:**
  - the leak test: neither the word nor the candidate list reaches the guesser before the reveal;
  - each clue-validation rule;
  - next-guesser selection;
  - the game ends after everyone has guessed.

### Green Glass Door and The Seasons

*3–12 players · type, tap · live · origin: Anglo-American camp game; The Seasons from Mary White (1896)*

- **Purpose:** work out a secret rule from which items the app lets through. The earliest to prove they know it scores most.
- **Rule library:** each rule is a pure predicate `(item, player, ctx) => boolean` with a name, an explanation, examples and a generator for test items. Launch rules:
  - **doubleLetters** (Green Glass Door): the item contains a doubled letter.
  - **seasonInitial** (The Seasons): each player is dealt a season, and their item must start with its first letter.
  - **alphabetSeat** (Commercial Traveller): the item starts with the letter matching the player’s seat (seat 1 = A).
  - **nameInitial:** the item starts with the player’s own initial.
- **Play phase (10 min):** players submit items of up to 40 characters through the guess bar. The app stamps each “may come through” or “turned away” for everyone to see. In The Seasons, prompts rotate: “What will you take / wear / do?”
- **Door test:** any player can take a test of 6 items generated for their own context (3 pass, 3 fail, shuffled). Six correct makes them an insider. A failed test means a 60 s cooldown.
- **Scoring:** the first insider scores N points, the next N − 1, and so on; players who never get in score 0.
- **End:** everyone is an insider, or time runs out. Reveal the rule with examples, then show results.
- **Tests:**
  - each predicate matches its examples;
  - generated door tests always contain exactly 3 passes and 3 fails;
  - the leak test: the rule’s name and explanation never appear in views before the reveal.

### Paper Soccer

*2 players · tap · live or async · origin: Polish school-notebook game (piłkarzyki na kartce)*

- **Purpose:** steer the ball into your opponent’s goal, or leave them with no legal move.
- **Board:** lattice points x 0–8, y 0–10 (an 8 × 10 pitch); the ball starts at (4, 5).
- **Goals:** two squares wide. Top goal points are (3, −1), (4, −1), (5, −1); bottom goal points are (3, 11), (4, 11), (5, 11). Player 1 attacks the top goal.
- **Walls:** every edge along the pitch border counts as already used, except the two edges between the posts on each goal line, which stay open (log this house rule in `DECISIONS.md`).
- **Moves:** draw one line from the ball to one of its 8 neighbours. The edge must be unused, and the end point must be on the pitch or a goal point. A goal point can only be entered from the goal line between the posts. Lines may cross.
- **Bounce:** if the end point was already touched before this move (a wall point or a visited point), the same player moves again. A turn is a chain of moves ending on a fresh point.
- **Winning:** reaching a goal point wins for whoever attacks that goal, so an own goal loses. A player with no legal move loses.
- **Timers:**
  - live: 60 s per turn; on timeout, the engine plays seeded random legal moves until the turn ends;
  - async: 48 h per turn, a reminder at 24 h, forfeit after 7 days unless the host extends.
- **UI:** squared paper; legal end points highlighted; tap to move. An 8-way on-screen pad and keyboard numpad give accessible play.
- **Tests:**
  - wall edges are used from the start;
  - bounces on visited and wall points;
  - the stuck player loses;
  - own goals;
  - crossing lines are allowed;
  - random play always ends.

### Dots and Boxes

*2–4 players · tap · live or async · origin: Édouard Lucas, La Pipopipette (1889)*

- **Purpose:** claim the most boxes by drawing the fourth side.
- **Board:** 5 × 5 dots by default for 2 players and 6 × 6 for 3–4; configurable from 3 × 3 to 7 × 7.
- **Intent:** `drawLine {edgeId}`, legal if the edge is unused.
- **Rules:** a line completing one or two boxes scores them and gives another turn; otherwise play passes on.
- **End:** all edges are drawn. Most boxes wins; ties are shared.
- **Timers:** 20 s / 48 h per line. A live timeout plays a seeded random safe line, or any line if none is safe.
- **UI:** each player has a colour and a pattern for their boxes. An optional beginner hint marks lines that would give away a box.
- **Tests:**
  - completing two boxes with one line;
  - extra turns;
  - scores always add up to the total number of boxes;
  - the game ends when the grid is full.

## Safety, privacy and compliance

The design keeps Inkwell low-risk: rooms are private and invite-only, there are no strangers, no direct messages, no uploads and no public profiles. Moderation runs before every reveal. This section is product policy for the agent to implement, not legal advice; a UK online-safety and data-protection lawyer reviews it at M6.

### Moderation pipeline

1. A player submits a chat message, a written card or a finished drawing.
2. The room runs the blocklist pre-filter, stores the item as `pending` and emits a `moderate` effect.
3. The moderation Worker renders drawings to SVG, rasterises them to PNG, and sends text or images to `omni-moderation-latest` at `POST /v1/moderations`. OpenAI says this endpoint is free to use.
4. The room records the verdict and calls the game’s `onVerdict`.
5. **Pass:** the item can be revealed. **Flag:** it is hidden from everyone except its author, and the host sees “an item was held”.
6. A reveal cannot show any item without a passing verdict. An item still without one after 10 seconds shows as “held for review” in every mode.

**Known gap:** for images, the moderation model only scores self-harm, sexual, violence and violence/graphic; the other categories are text-only. Crude doodles will get through sometimes, so private rooms, host controls and reports carry the rest.

### Chat rules

- **Standard mode:** pre-filter, then broadcast at once, with moderation running alongside. A flagged message is replaced with “message removed” for everyone.
- **Family mode:** moderate before broadcast, and replace free chat with quick-chat presets. Guesses are still typed and moderated.
- **Limits:** 5 messages per 5 seconds per player, and 200 characters per message.

### Controls

- **Host:** remove a player, lock the room, turn chat off (drawing-only), end the game.
- **Everyone:** one-tap report on any message, drawing or card, with a clear “what happens next” message. Reports go to D1 with a content snapshot.
- **Children:** high-privacy defaults, no geolocation, no nudges to loosen settings, no behavioural ads. Accounts (M9) with an under-13 age band always use family mode.

### Data and retention

| Data | Where | Kept for |
| --- | --- | --- |
| Guest room state, strokes, chat | RoomDO SQLite | 7 days after last activity, then `deleteAll()` |
| Share images, albums | R2 | Guests: 7 days. Account holders: until they delete them |
| Reports and content snapshots | D1 | 30 days, with player IDs pseudonymised |
| Accounts (M9) | D1 | Until deleted; deletion completes within 30 days of a request |
| Logs | Workers Logs | Platform default; never names or message text |
| Analytics events | Analytics Engine | Aggregated; no personal identifiers |

### Compliance artefacts

The agent writes `docs/data-inventory.md` (each data item, purpose, storage, retention, processors) and a data-flow note. A person owns the rest.

- [ ] **HUMAN:** Online Safety Act illegal-content risk assessment and children’s risk assessment, both before beta.
- [ ] **HUMAN:** Data Protection Impact Assessment against the ICO Children’s Code’s 15 standards.
- [ ] **HUMAN:** privacy notice, terms and a report-handling procedure with a named owner.
- [ ] **HUMAN:** a COPPA review before any US marketing aimed at children.
- [ ] **HUMAN:** a fresh review before adding public lobbies, voice or strangers.

## Quality bar

Every pull request must keep tests green and stay inside the performance budgets. The success metrics are instrumented from M8.

### Testing

- **Rules:** unit tests for every case in each game spec, plus fast-check property tests for termination, determinism, score totals and legal-move closure.
- **Leak tests:** one per game, run in CI.
- **Room integration:** `@cloudflare/vitest-pool-workers` tests for join, reconnect, hibernation, timers and moderation hand-off.
- **Bot simulations:** 500 games per game on every CI run; 10,000 nightly.
- **End to end:** Playwright with 3–4 browser contexts playing a full game, in phone and desktop viewports.
- **Visual regression:** snapshots of key screens in both themes.
- **Load:** `tools/bots` at 500 concurrent rooms for beta and 5× beta peak for launch.

### Performance budgets

| Measure | Budget |
| --- | --- |
| JavaScript on the join path | ≤ 200 KB gzipped |
| App interactive after tapping an invite link (4G) | < 3 s |
| Link tap to first stroke or letter, median | < 30 s, including typing a name |
| Local ink latency | < 16 ms a frame |
| Remote stroke visible, p95 in the UK | < 150 ms |
| Guess acknowledged | < 200 ms |
| One drawing page | ≤ 300 KB encoded |
| Crash-free sessions | ≥ 99.5% |

### Accessibility

- Meet WCAG 2.2 AA, with axe checks in CI.
- Use screen-reader live regions for phase changes, chat and timers (announced at 30 s and 10 s).
- Make every non-drawing action keyboard-operable. Grid games use the 8-way pad or arrow keys.
- Let hosts give any player 1.5× or 2× time.
- Never rely on colour alone: players have colour plus pattern plus name.
- Allow drawers to add alt text, and let blind or low-vision players take writer and guesser roles.
- Support reduced motion, the dyslexia-friendly font and 44 pt minimum touch targets.

### Success metrics (instrument in M8)

| Metric | Target |
| --- | --- |
| Invitees who open a link and join a game | ≥ 85% |
| Games completed once started | ≥ 80% |
| Sessions with “Play again” in the same room | ≥ 50% |
| Share cards per session | ≥ 0.3 |
| New rooms created by people first invited as guests | ≥ 20% |
| Room creators returning in week 4 | ≥ 25% |
| Async turns taken within 24 hours | ≥ 70% |
| Reports per 1,000 messages | < 1 |
| Median time to handle a report | < 24 hours |
| Unmoderated items shown in a reveal | 0 |

### Observability and releases

- Structured logs with no personal data; error tracking on client and Worker; alerts on error rate and room exceptions.
- **Pull request:** lint, typecheck, unit and integration tests, an end-to-end smoke test, a bundle-size check and a preview deploy.
- **Main branch:** deploys to staging automatically.
- **Production:** deploys need a person’s approval, roll out gradually using Worker versions, and have a rehearsed rollback.
- **Protocol versioning:** clients older than the server’s minimum version are asked to refresh.
- **Schema changes:** Durable Object migrations go through Wrangler, and stored snapshots carry a version with upgrade functions.

## Human checkpoints

The agent stops at each of these, prepares what is listed and waits. Nothing here should be guessed or worked around.

| When | The agent prepares | A person decides or provides |
| --- | --- | --- |
| M0 | Repo, CI and `wrangler.jsonc` | Cloudflare account (Workers Paid), domain, GitHub repository, billing |
| End of M4 | Playable Telephone Sketch on staging, a feedback form | Playtest with two groups; go or no-go for M5 |
| M5 | Tokens, components and screens in both themes | Visual direction sign-off; commissioned textures, avatars, sounds and illustrations |
| M6 | Data inventory, moderation thresholds, report flow | OpenAI API key; risk assessments, DPIA and privacy notice; a named report owner |
| M7, each game | Playable game, content pack with review status | Content review; playtest sign-off; confirmation of word-list licences |
| M8 | Load, security and accessibility reports; feature flags; invite codes | Beta go or no-go; invite list; error-tracking account |
| M9 | Async play, accounts, wrappers, payments abstraction, Butler adapter | Email provider; account method; Apple and Google accounts; pricing and in-app purchase approach; LLM provider and key; trademark check; launch go or no-go |
| Any time | A `DECISIONS.md` entry with options and a recommendation | Anything that costs money, needs legal judgement or resolves an ambiguous rule |

## Reference docs

The agent reads the official page before using each technology. The pages under “Checked for this plan” were opened while writing it; the rest come from the earlier product research or are the projects’ own sites.

**Checked for this plan**

- [Cloudflare: WebSocket Hibernation API for Durable Objects](https://developers.cloudflare.com/durable-objects/best-practices/websockets/)
- [Cloudflare: Durable Object alarms](https://developers.cloudflare.com/durable-objects/api/alarms/)
- [Cloudflare: SQLite storage API for Durable Objects](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/)
- [OpenAI: moderation guide](https://developers.openai.com/api/docs/guides/moderation)
- [perfect-freehand README](https://github.com/steveruizok/perfect-freehand)

**From the product research**

- [Quick, Draw! dataset (CC BY 4.0) for a future doodle recogniser](https://github.com/googlecreativelab/quickdraw-dataset/blob/master/README.md)
- [SCOWL copyright and licence notice](https://github.com/myint/scspell/blob/master/SCOWL-LICENSE.txt)
- [ICO: introduction to the Children’s Code](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/childrens-information/childrens-code-guidance-and-resources/introduction-to-the-childrens-code/)
- [Paper Soccer online, for rules and feel](https://paper.soccer/)
- [Discord Embedded App SDK, for the backlog Activity](https://github.com/discord/embedded-app-sdk)

**Read before use (not opened for this plan)**

- [Cloudflare: Vitest integration for Workers](https://developers.cloudflare.com/workers/testing/vitest-integration/)
- [Vite PWA plugin](https://vite-pwa-org.netlify.app/)
- [Capacitor docs](https://capacitorjs.com/docs)
- [resvg-js, including the WASM build](https://github.com/yisibl/resvg-js)

**Game rules source:** [Game night: classics from Mary White’s Book of a Hundred Games](https://claude.ai/artifact/GSvCkjsEg3U4cFtVmGSEFa).
