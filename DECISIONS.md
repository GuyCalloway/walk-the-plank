# DECISIONS.md

One entry per decision this plan leaves open. Newest first.

## 2026-12-30 — `RoomDO` built; hello-timeout and host-handover each pick a different timer mechanism

- **Choice:** `apps/worker/src/room-do.ts` (the real Durable Object) enforces the "no hello within 5s closes the socket" rule with a plain `setTimeout`, not a Durable Object alarm — the one alarm slot per DO is reserved for `RoomEngine`'s own unified timer queue (host handover, room expiry, per-game timers), which the DO's `alarm()` handler reads from SQL and dispatches via `persistence.loadTimers().filter(t => t.at <= now)`.
- **Options considered:** merging the hello-timeout into the same SQL-backed timer queue (fully alarm-driven, survives hibernation) vs. a separate in-memory `setTimeout` (simple, but lost if the object hibernates before it fires).
- **Reason:** a DO can only have one alarm scheduled at a time, and the hello-timeout is a short-lived, connection-scoped concern that doesn't need to survive hibernation in practice (a hibernating object isn't actively failing to receive a hello from a socket that's still open and idle in the same way). Documented as a known gap in `room-do.ts`'s own comment — revisit if it matters once this runs under real traffic rather than local dev. The DO-integration test suite (`apps/worker/src/room-do.test.ts`) therefore covers the 4 testable M1 acceptance checks directly (join/chat/presence, reconnect-with-token, eviction/wake via `evictDurableObject`, the 5s hello timeout as a real-time wait), but does not independently re-test host-handover-via-alarm at the DO level — that logic is already fully covered by `packages/engine`'s unit tests; the DO's own alarm-dispatch _wiring_ (not the handover logic itself) is only lightly exercised, since `EXPIRE_AFTER_MS`/`HOST_HANDOVER_MS` aren't easily shrunk for a fast test.
- **Also:** `apps/worker/src/index.ts` hand-declares `export interface Env` (rather than generating it with `wrangler types`) and merges it into the ambient `Cloudflare.Env` namespace via `declare global { namespace Cloudflare { interface Env extends WorkerEnv {} } }` (with `WorkerEnv` as a non-colliding alias for the local `Env`, since `interface Env extends Env` inside the augmentation otherwise resolves to itself). This is needed because `cloudflare:test`'s exported `env` (used in `room-do.test.ts`) is typed against `Cloudflare.Env`, which only picks up bindings declared this way.

## 2026-12-30 — `packages/engine` and `packages/protocol` built together, ahead of M1's own Durable Object

- **Choice:** wrote the full `GameDefinition`/`RoomEngine`/`Persistence` contract (`packages/engine`) and the wire protocol (`packages/protocol`) in the same push as M1, before `apps/worker`'s `RoomDO` exists.
- **Options considered:** strictly sequential milestones (finish M1's `RoomDO` first, against ad hoc message handling, then build the engine for M2) vs. building the shared contracts first since the DO is just an adapter over them.
- **Reason:** the user asked for a playable local MVP covering M1–M4 in one continuous push. `RoomEngine` depends only on an injectable `Persistence` interface, not on `ctx.storage.sql` or real WebSockets, so it is fully unit-testable under plain Vitest now; `apps/worker/src/room-do.ts` (not yet written) will be a thin adapter wiring real Durable Object storage and the Hibernation API into this already-tested engine.

## 2026-12-30 — `RoomEngine`'s moderation effect auto-passes until M6

- **Choice:** `Effect.kind === 'moderate'` is resolved synchronously as `{ verdict: 'pass' }` inside `RoomEngine.runEffects`, rather than left pending or calling a real moderation worker.
- **Options considered:** block the submitting action until a (nonexistent) moderation worker responds, vs. stub a `'pass'` verdict now and revisit at M6.
- **Reason:** M6 (moderation pipeline) hasn't been built yet, but M4 (Telephone Sketch) needs drawings/captions to resolve so the game isn't blocked. This stub must be removed/replaced when M6 adds the real moderation worker — a hardcoded blocklist pre-filter (`packages/engine/src/blocklist.ts`) still runs before this for chat text in the meantime, but it is explicitly not real moderation.

## 2026-12-30 — Protocol extensions beyond PLAN.md's literal message sketch

- **Choice:** `hello` gained optional `name`/`avatar` fields for first-time join, and a new `room { snapshot }` server message broadcasts lobby/room-level state (players, host, phase, recent chat) on every change.
- **Options considered:** sticking strictly to the message shapes PLAN.md spells out (which focus on in-game `view` messages) vs. extending them for the lobby concerns M1 needs immediately.
- **Reason:** `packages/protocol` is formally an M2 deliverable, built now because M1 needed a protocol right away. PLAN.md's "Protocol" section is explicitly non-exhaustive for lobby/room-level messages.

## 2026-12-30 — Bot/leak-test harness lives in `packages/engine/src/testing.ts`, not `tools/bots/`

- **Choice:** `simulateGame`/`assertNoLeak`/`makePlayers` are exported from `packages/engine`, not from a separate `tools/bots` package as PLAN.md's repo layout names.
- **Options considered:** building it where PLAN.md says (`tools/bots/`) vs. co-locating it with the engine it drives, for speed.
- **Reason:** speed of initial implementation; every `GameDefinition` test (e.g. `packages/games/thirty-one`) already imports from `@walk-the-plank/engine`, so this avoided an extra workspace package for the first game. Revisit if `tools/bots` needs to grow beyond what a single game's test file needs (e.g. a CLI, cross-game benchmarking).

## 2026-12-30 — Thirty-One's bot-simulation count kept at PLAN.md's number (1,000)

- **Choice:** `packages/games/thirty-one/src/rules.test.ts` runs the full 1,000 random games PLAN.md specifies for this game, directly in the regular (CI-run) test suite, rather than a slower opt-in "nightly" script.
- **Options considered:** scaling down to a smaller count for a faster default suite vs. keeping PLAN's number now that it's measured.
- **Reason:** 1,000 games for this simple a ruleset runs in well under a second (observed inside a test file matching the rest of the suite in \~200ms). Revisit per-game if a future game's bot suite is slow enough to justify a separate nightly job.

## 2026-12-30 — Thirty-One's timeout/leave behavior: forced minimal move, not PLAN-specified

- **Choice:** if the 15-second turn timer fires, or the player to move leaves, Thirty-One forces that player to say exactly one more number (the smallest legal move) rather than ending the round or skipping the turn.
- **Options considered:** auto-play the smallest legal amount (chosen) vs. skip the player's turn entirely vs. end the round with them as the automatic loser.
- **Reason:** PLAN.md calls for "a 15-second turn timer" for Thirty-One but doesn't specify timeout behavior (unlike some other games in CONCEPT.md that define an explicit timeout rule). A minimal forced move keeps the round moving without unilaterally deciding its outcome for a player who may just be slow, not quitting.

## 2026-12-30 — `packages/games/*` tsconfigs need `"DOM"` in `lib`, same as `packages/engine`

- **Choice:** added a shared `packages/games/tsconfig.base.json` (extending the root `tsconfig.base.json`) with `lib: ["ES2022", "DOM"]`, for every game package to extend.
- **Options considered:** per-package `lib` overrides (as first tried for `packages/games/thirty-one`) vs. one shared base for all game packages.
- **Reason:** `@walk-the-plank/protocol` and `@walk-the-plank/engine` have no build step — their `package.json#main`/`#types` point straight at `src/*.ts`, and there are no TS project references between workspace packages (removed earlier after a `TS6310` conflict with `noEmit`). Without references, `tsc -b` type-checks an imported package's source directly inside the importing package's own compiler options, so any package that imports `@walk-the-plank/engine` (which uses Web Crypto globals like `crypto`/`TextEncoder`) needs `"DOM"` in its own `lib` array too, not just engine's. A shared base avoids repeating this for every future game package.

## 2026-12-30 — `@cloudflare/vitest-pool-workers` replaced by `@cloudflare/vitest-plugin`

- **Choice:** `@cloudflare/vitest-plugin@1.13.2` instead of `@cloudflare/vitest-pool-workers`. The worker's `vitest.config.ts` now uses `cloudflareTest({ wrangler: { configPath: './wrangler.jsonc' } })` as a Vite plugin (per its shipped type declarations), not the old `defineWorkersConfig({ test: { poolOptions: { workers: { wrangler: ... } } } })` shape.
- **Options considered:** keeping `@cloudflare/vitest-pool-workers@0.23.0` vs. moving to its replacement immediately.
- **Reason:** `@cloudflare/vitest-pool-workers@0.23.0` installs with a deprecation warning and its own README says it "has been renamed to `@cloudflare/vitest-plugin`... will not receive future updates." Its `./config` entry point is gone in 0.23.0 (confirmed from the package's actual `exports` map), so the old `defineWorkersConfig` import pattern from PLAN.md's reference docs no longer resolves. Moved to the maintained package rather than pinning a dead one. PLAN.md's reference link (`developers.cloudflare.com/workers/testing/vitest-integration/`) should be re-read by a person or a later milestone to confirm this matches the current official docs, since it was inferred here from the package's shipped `.d.mts` file rather than the rendered docs page.

## 2026-12-30 — Biome must never reformat `PLAN.md` or `CONCEPT.md`

- **Choice:** added `!PLAN.md` and `!CONCEPT.md` to `biome.json`'s `files.includes` so `biome check`/`format` never touches them.
- **Options considered:** leaving them in scope (Biome's default markdown formatter realigns table columns and would do so again on every `lint:fix`) vs. excluding them by name.
- **Reason:** `PLAN.md` says "Only a person edits it." Running `biome check --fix --unsafe .` once already reformatted both files' markdown tables (whitespace only, no wording changed) before this was caught and reverted. Excluding them is the only way to guarantee a routine lint run never touches either file again.

## 2026-12-30 — Wrangler and Cloudflare types: bumped to current registry versions

- **Choice:** `wrangler@4.177.0`, `@cloudflare/workers-types@5.20261227.1`, `@cloudflare/vitest-plugin@1.13.2`, `typescript@7.1.2`, `vite@8.4.6`, `vitest@4.1.12`, `react@19.3.1`, `@biomejs/biome@2.6.12`.
- **Options considered:** versions first chosen from training-data memory (effectively a year stale, since today is 2026-12-30) vs. checking the npm registry.
- **Reason:** PLAN.md rule 4 says to check current docs/registry and pin exact versions. The first pass used memorised versions (`wrangler@3.99.0` etc.) that turned out to be a full major version behind; `wrangler dev`/`vitest run` for the worker warned that the locally bundled Workers runtime only supported compatibility dates up to `2024-12-30`, silently downgrading the configured `2026-12-01` date. Bumping to the versions `npm view <pkg> version` reports now fixed that warning and is the version set actually installed and tested in this repo.

## 2026-12-30 — Compatibility date for the worker

- **Choice:** `compatibility_date: "2026-12-01"` in `apps/worker/wrangler.jsonc`.
- **Options considered:** the plan's minimum of `2026-02-24` (required so `deleteAll()` also clears a Durable Object's alarm) vs. a later date.
- **Reason:** picked a recent date comfortably past the plan's minimum. Needs `nodejs_compat` compatibility flag review each time the date is bumped.

## 2026-12-30 — Package manager: pnpm via Corepack

- **Choice:** pnpm 9.15.9, activated through Corepack rather than a global install.
- **Options considered:** npm workspaces, yarn, global pnpm install.
- **Reason:** PLAN.md specifies pnpm monorepo. Corepack avoids a machine-level pnpm install and keeps the version pinned in `package.json#packageManager`.
