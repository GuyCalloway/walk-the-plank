# DECISIONS.md

One entry per decision this plan leaves open. Newest first.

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
