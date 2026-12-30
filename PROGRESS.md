# PROGRESS.md

Milestone checklist, what is done, what is next, and open questions for a person. Newest activity first within each milestone.

## Status at a glance

| Milestone              | Status                                                                                                                                                      |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| M0 Foundations         | In progress — repo on GitHub, CI green on main and on a real PR; deferred on Cloudflare account + domain, see below                                         |
| M1 Rooms and realtime  | Done locally — real `RoomDO` Durable Object working end to end under `wrangler dev`; only "two real phones on staging" deferred (no Cloudflare account yet) |
| M2 Engine and protocol | In progress — engine contracts done; Thirty-One (`packages/games/thirty-one`) built, tested, passes its 1,000-game bot suite and leak test                  |
| M3 Draw pad            | Not started                                                                                                                                                 |
| M4 Telephone Sketch    | Not started                                                                                                                                                 |
| M5–M9                  | Not started                                                                                                                                                 |

## M0 Foundations

**Goal:** a clean monorepo that builds, tests and deploys a hello-world app to staging.

Done so far:

- [x] Monorepo scaffolded: `apps/web` (Vite + React shell), `apps/worker` (Cloudflare Worker serving the web app's static assets plus `/api/health`), `apps/moderation` (empty, for M6), `packages/*` and `tools/*` folders created per `PLAN.md`'s repo layout.
- [x] Strict TypeScript (`tsconfig.base.json`, extended per package), Biome (`biome.json`) for lint and format, Vitest per package, `@cloudflare/vitest-plugin` wired up for the worker (see `DECISIONS.md` — the plan's named `@cloudflare/vitest-pool-workers` is deprecated and was replaced).
- [x] `wrangler.jsonc` with `dev`, `staging` and `production` environments, static assets binding, `nodejs_compat`, and a compatibility date of `2026-12-01`.
- [x] GitHub Actions workflow (`.github/workflows/ci.yml`): lint, typecheck, test and build on every pull request; a preview-deploy job that is a no-op until Cloudflare secrets exist.
- [x] `AGENTS.md`, `PROGRESS.md` (this file), `DECISIONS.md`, `THIRD_PARTY_NOTICES.md` written.
- [x] `pnpm install && pnpm lint && pnpm typecheck && pnpm test && pnpm build` all pass locally. Dependency versions were bumped from memorised (stale) ones to what the npm registry actually serves today — see `DECISIONS.md`.
- [x] Smoke-tested locally: `wrangler dev` serves the built web app shell at `/` (contained "Inkwell" at the time; renamed to "Walk the Plank" on 2026-12-30, see below) and `/api/health` returns `{"ok":true}`.
- [x] Renamed the product from the working title "Inkwell" to **Walk the Plank** (2026-12-30): both `package.json` scopes (`@walk-the-plank/web`, `@walk-the-plank/worker`), the worker's `wrangler.jsonc` service names, the page `<title>`/heading, and `AGENTS.md`/`THIRD_PARTY_NOTICES.md`. Deliberately left `PLAN.md` and `CONCEPT.md` untouched — `PLAN.md` says "only a person edits it," and both still refer to the product as "Inkwell" throughout. If you'd like those updated to the new name too, that's a change for you to make (or ask me to make explicitly), not something I'll do on my own.
- [x] Pushed to `https://github.com/GuyCalloway/walk-the-plank` (`main`). CI (`gh run` 52786849703) passed on the push: lint, typecheck, test, build all green.
- [x] CI running on a real pull request — opened and merged [PR #1](https://github.com/GuyCalloway/walk-the-plank/pull/1) (bumping `actions/checkout`, `actions/setup-node`, `pnpm/action-setup` to current major versions, since the first `main` run flagged them as targeting a deprecated Node 20 runtime). Both the checks job and the preview-deploy job ran and passed on the PR; the deploy job's actual `wrangler` upload step is correctly skipped (no Cloudflare secrets yet).
- [ ] CI posting an actual preview URL, and a staging URL serving the app shell — both need the Cloudflare account and domain, see HUMAN checkpoint below.

**Note:** "CI runs on every pull request" is proven in the sense that matters right now (the workflow triggers, builds, lints, type-checks and tests on a PR, and the preview-deploy job's conditional guard works correctly). It does not yet post a real preview URL, because there's no Cloudflare account or API token to deploy with.

### HUMAN checkpoint — M0

Per `PLAN.md`, M0 ends with:

> **HUMAN:** provide the Cloudflare account (Workers Paid plan), domain and GitHub repository.

**Resolved:** 2026-12-30 — repo is `https://github.com/GuyCalloway/walk-the-plank`. Scaffold pushed to `main`, and CI's PR path proven via PR #1.

**Still needed from you:**

1. **Cloudflare account.** A Workers Paid plan account (Durable Objects with SQLite storage need the paid plan). Once you have it, I'll need:
   - the account ID,
   - an API token with Workers Scripts, Workers KV, D1 and R2 edit permissions (for later milestones), added as `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` repo secrets — I won't ask you to paste the token value into chat; add it directly as a GitHub Actions secret (`gh secret set CLOUDFLARE_API_TOKEN --repo GuyCalloway/walk-the-plank`, or via the repo's Settings → Secrets and variables → Actions), or tell me and I'll run the `gh secret set` command for a value you paste at the prompt.
2. **Domain.** What domain should staging/production serve from (e.g. `walktheplank.app`)? Do you already own it, or does it need registering?

Once both exist, the remaining M0 acceptance checks (a real preview URL on PRs, a staging URL serving the app shell) can be finished.

**2026-12-30 — deferred by request:** you asked to move on to building a playable local MVP (M1–M4) and get the Cloudflare account/domain later. `wrangler dev` simulates Durable Objects, SQLite storage and WebSockets locally via Miniflare, so M1 onward can proceed without a real Cloudflare account; the HUMAN checkpoint above stays open until you're ready to deploy to staging/production.

## M1 Rooms and realtime (in progress)

**Goal:** players can create a room, join by code/link, chat, and see presence — surviving reconnects, host disappearance and the Durable Object being evicted and woken.

Scope for now, per your request: a playable **local** MVP (via `wrangler dev` + the local web dev server) covering Thirty-One and Telephone Sketch end-to-end, before touching real Cloudflare infrastructure.

Done so far:

- [x] `packages/protocol` (`@walk-the-plank/protocol`): zod schemas for every client→server message (`hello`, `chat`, `intent`, `ping`, `startGame`) and the server→client message union (`welcome`, `room`, `chat`, `timer`, `error`, `upgradeRequired`), plus `RoomSnapshot`/`PlayerSummary`/`ChatMessageOut` types. Extends PLAN.md's message sketch in two documented ways — see `DECISIONS.md`.
- [x] `packages/engine`'s `RoomEngine` (see M2 below — built together) implements the full lobby lifecycle: first joiner becomes host, token-based reconnect restores the same `playerId` and a full snapshot, host handover after a 60s grace period if the host disconnects (cancelled if they reconnect first), room expiry after 7 days of inactivity, chat with a blocklist pre-filter and a per-player rate limit (5 messages / 5s), and a unified SQL-backed timer queue (one alarm at a time, idempotent firing) covering all three.
- [x] 26 unit tests (`packages/engine/src/room-engine.test.ts`, `rng.test.ts`) using an in-memory `Persistence` fake — no Workers runtime needed. Covers join/host, reconnect, host handover (including the cancel-on-reconnect and fire-twice-is-a-no-op cases), chat broadcast/blocklist/rate-limit, host-only game start, intent routing, and — directly exercising the "survives eviction and wake" acceptance check — building a **second**, fresh `RoomEngine` over the same persistence and asserting its rebuilt state hashes identically to the live one.
- [x] `apps/worker/src/room-do.ts`: the real `RoomDO` Durable Object. Wires `RoomEngine` to `apps/worker/src/sql-persistence.ts` (a `Persistence` implementation over `ctx.storage.sql`, mirroring the in-memory fake's semantics) and to the WebSocket Hibernation API (`acceptWebSocket`, `webSocketMessage`, `webSocketClose`, `webSocketError`, `alarm()`). Per-socket player identity survives hibernation via `ws.serializeAttachment`/`deserializeAttachment`, not an in-memory map.
- [x] Durable Object binding + SQLite migration in `apps/worker/wrangler.jsonc` (`durable_objects.bindings`, `migrations[0].new_sqlite_classes`).
- [x] `apps/worker/src/index.ts`: `POST /api/rooms` (random 4-letter vowel-free code, retried up to 10 times via the DO's own `createRoom()` collision check) and `GET /api/rooms/:code/ws` (upgrade, forwarded to the room's DO with the code attached as a query param).
- [x] 6 integration tests (`apps/worker/src/room-do.test.ts`) against the real DO via `@cloudflare/vitest-plugin`: room creation; three clients join/chat/see presence; reconnect-with-token restores the same `playerId` and a full snapshot; room state survives `evictDurableObject`; a socket that never sends `hello` is closed after 5 real seconds. (Host-handover-via-alarm isn't separately re-tested at this level — already covered by `packages/engine`'s unit tests; see `DECISIONS.md` for why.)
- [x] Hand-verified against a real `wrangler dev` server (not just the test harness): created a room over HTTP, opened two real WebSocket connections from a plain Node script, joined both, saw presence update, sent a chat message, started a Thirty-One game, and played a move — all end to end.
- [ ] Two real phones joining by link on staging. Deferred along with the rest of Cloudflare deployment.

## M2 Engine and protocol (in progress)

**Goal:** a `GameDefinition` contract any game can implement, plus one real game (Thirty-One) proving it end to end.

Done so far:

- [x] `packages/engine`'s core types (`GameDefinition<S,I,V>`, `Ctx`, `Effect`, `Result`), a seeded RNG (`createSeededRng`/`seedFromString`, mulberry32 + FNV-1a), snapshot+replay persistence (`SNAPSHOT_EVERY = 50` events, `hashState` for the replay-reproduces-identical-state check), and a bot/leak-test harness (`simulateGame`, `assertNoLeak` in `packages/engine/src/testing.ts` — see `DECISIONS.md` for why this isn't the `tools/bots/` package PLAN.md names).
- [x] **Thirty-One** (`packages/games/thirty-one`): players say 1-3 consecutive numbers counting up; whoever is forced to say 31 loses. 13 tests: legal/illegal moves, win condition, a 15s turn timer with a forced-minimal-move timeout (a judgment call — PLAN.md specifies the timer but not a timeout rule for this game; see `DECISIONS.md`), player-leaves handling, **1,000 random bot games, all of which end**, and a (trivially passing, since this game has no secrets) leak-test run.
- [ ] A plain UI for Thirty-One in `apps/web`. Not started — waiting on the room/WebSocket client plumbing from M1's `RoomDO`.

## Open questions log

- 2026-12-30 (resolved): version pins for `wrangler`, `@cloudflare/workers-types`, the Cloudflare Vitest package, React, Vite and Vitest were first chosen from memory and were about a year stale. Bumped to current registry versions and swapped the deprecated `@cloudflare/vitest-pool-workers` for its replacement, `@cloudflare/vitest-plugin`. Details and reasoning in `DECISIONS.md`. `pnpm install && pnpm lint && pnpm typecheck && pnpm test && pnpm build` are all green with the new versions.
