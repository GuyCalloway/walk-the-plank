# PROGRESS.md

Milestone checklist, what is done, what is next, and open questions for a person. Newest activity first within each milestone.

## Status at a glance

| Milestone      | Status                                                                                                  |
| -------------- | ------------------------------------------------------------------------------------------------------- |
| M0 Foundations | In progress — repo on GitHub, CI green on main and on a real PR; blocked on Cloudflare account + domain |
| M1–M9          | Not started                                                                                             |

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

Once both exist, the remaining M0 acceptance checks (a real preview URL on PRs, a staging URL serving the app shell) can be finished, and M1 can start.

## Open questions log

- 2026-12-30 (resolved): version pins for `wrangler`, `@cloudflare/workers-types`, the Cloudflare Vitest package, React, Vite and Vitest were first chosen from memory and were about a year stale. Bumped to current registry versions and swapped the deprecated `@cloudflare/vitest-pool-workers` for its replacement, `@cloudflare/vitest-plugin`. Details and reasoning in `DECISIONS.md`. `pnpm install && pnpm lint && pnpm typecheck && pnpm test && pnpm build` are all green with the new versions.
