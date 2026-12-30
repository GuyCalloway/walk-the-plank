# PROGRESS.md

Milestone checklist, what is done, what is next, and open questions for a person. Newest activity first within each milestone.

## Status at a glance

| Milestone      | Status                                                                    |
| -------------- | ------------------------------------------------------------------------- |
| M0 Foundations | In progress — scaffolding done locally, blocked on HUMAN checkpoint below |
| M1–M9          | Not started                                                               |

## M0 Foundations

**Goal:** a clean monorepo that builds, tests and deploys a hello-world app to staging.

Done so far:

- [x] Monorepo scaffolded: `apps/web` (Vite + React shell), `apps/worker` (Cloudflare Worker serving the web app's static assets plus `/api/health`), `apps/moderation` (empty, for M6), `packages/*` and `tools/*` folders created per `PLAN.md`'s repo layout.
- [x] Strict TypeScript (`tsconfig.base.json`, extended per package), Biome (`biome.json`) for lint and format, Vitest per package, `@cloudflare/vitest-plugin` wired up for the worker (see `DECISIONS.md` — the plan's named `@cloudflare/vitest-pool-workers` is deprecated and was replaced).
- [x] `wrangler.jsonc` with `dev`, `staging` and `production` environments, static assets binding, `nodejs_compat`, and a compatibility date of `2026-12-01`.
- [x] GitHub Actions workflow (`.github/workflows/ci.yml`): lint, typecheck, test and build on every pull request; a preview-deploy job that is a no-op until Cloudflare secrets exist.
- [x] `AGENTS.md`, `PROGRESS.md` (this file), `DECISIONS.md`, `THIRD_PARTY_NOTICES.md` written.
- [x] `pnpm install && pnpm lint && pnpm typecheck && pnpm test && pnpm build` all pass locally. Dependency versions were bumped from memorised (stale) ones to what the npm registry actually serves today — see `DECISIONS.md`.
- [x] Smoke-tested locally: `wrangler dev` serves the built web app shell at `/` (contains "Inkwell") and `/api/health` returns `{"ok":true}`.
- [ ] CI running on a real pull request, posting a preview URL — blocked until the repo exists on GitHub (see HUMAN checkpoint below).
- [ ] A staging URL serves the app shell — blocked on a Cloudflare account and deploy (see HUMAN checkpoint below).

**Not yet done, deliberately:** git repository initialised locally but nothing committed yet — holding off on the first commit until the GitHub-repository question below is answered, so the first push goes to the right place.

### HUMAN checkpoint — M0

Per `PLAN.md`, M0 ends with:

> **HUMAN:** provide the Cloudflare account (Workers Paid plan), domain and GitHub repository.

**What I need from you:**

1. **GitHub repository.** Should I create a new repository under your account/org and push this code, or do you already have one you want me to push to? I need its name/URL (and, if private, confirmation I should push now vs. you creating it first).
2. **Cloudflare account.** A Workers Paid plan account (Durable Objects with SQLite storage need the paid plan). Once you have it, I'll need:
   - the account ID,
   - an API token with Workers Scripts, Workers KV, D1 and R2 edit permissions (for later milestones), added as `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` repo secrets — I won't ask you to paste the token value into chat; add it directly as a GitHub Actions secret, or tell me and I'll explain how via `gh secret set`.
3. **Domain.** What domain should staging/production serve from (e.g. `inkwell.app`)? Do you already own it, or does it need registering?

**My recommendation:** create the GitHub repo first (even empty), so I can push this scaffold and let CI run on a real pull request next. The Cloudflare account and domain can follow once the repo and CI are working, since M0's first two acceptance checks don't need them.

## Open questions log

- 2026-12-30 (resolved): version pins for `wrangler`, `@cloudflare/workers-types`, the Cloudflare Vitest package, React, Vite and Vitest were first chosen from memory and were about a year stale. Bumped to current registry versions and swapped the deprecated `@cloudflare/vitest-pool-workers` for its replacement, `@cloudflare/vitest-plugin`. Details and reasoning in `DECISIONS.md`. `pnpm install && pnpm lint && pnpm typecheck && pnpm test && pnpm build` are all green with the new versions.
