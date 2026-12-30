# AGENTS.md

Exact commands to install, run, test and deploy Walk the Plank. Keep this file in sync with reality: if a command here stops working, fix the command or the thing it runs, in the same change.

## Install

```sh
corepack enable
corepack prepare pnpm@9.15.9 --activate
pnpm install
```

Node 22+ is required (see `.nvmrc`).

## Run

```sh
pnpm dev:web      # Vite dev server for apps/web, http://localhost:5173
pnpm dev:worker   # wrangler dev for apps/worker, http://localhost:8787
```

The worker serves the web app's built static assets at `../web/dist`, so for the worker to serve real pages, build the web app first:

```sh
pnpm --filter @walk-the-plank/web build
pnpm dev:worker
```

## Lint, typecheck, test, build

```sh
pnpm lint         # Biome check
pnpm lint:fix     # Biome check --write
pnpm typecheck     # tsc -b --noEmit in every package
pnpm test         # Vitest in every package
pnpm build        # build every package
```

Run a single package's scripts with `pnpm --filter <name> <script>`, e.g. `pnpm --filter @walk-the-plank/worker test`.

## Deploy

Deploys need Cloudflare account credentials that are not yet configured (see `PROGRESS.md`, M0 HUMAN checkpoint). Once `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` are set as repository secrets and `wrangler login` or equivalent CI auth is in place:

```sh
pnpm --filter @walk-the-plank/web build
pnpm --filter @walk-the-plank/worker deploy:staging
pnpm --filter @walk-the-plank/worker deploy:production
```

Production deploys require a person's approval per the release process in `PLAN.md`.

## Secrets

Never commit secrets. Use `wrangler secret put <NAME> --env <env>` for the worker, and a gitignored `apps/worker/.dev.vars` file for local development (see `.dev.vars.example` once it exists).

## Repo layout

See `PLAN.md`, "Stack and repo layout", for the full monorepo map and the reasoning behind it.
