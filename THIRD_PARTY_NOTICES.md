# THIRD_PARTY_NOTICES.md

Third-party code, data and services used by Walk the Plank, with licence and attribution notes. Update this file whenever a new dependency, dataset or word list is added.

## Runtime dependencies (M0)

| Package                                                              | Licence          | Notes              |
| -------------------------------------------------------------------- | ---------------- | ------------------ |
| React, React DOM                                                     | MIT              | UI library         |
| Vite                                                                 | MIT              | Build tool         |
| Wrangler, @cloudflare/workers-types, @cloudflare/vitest-pool-workers | MIT / Apache-2.0 | Cloudflare tooling |
| Biome                                                                | MIT              | Lint and format    |
| TypeScript                                                           | Apache-2.0       | —                  |
| Vitest                                                               | MIT              | Test runner        |

## Planned additions (not yet in the repo)

These are named in `PLAN.md` and will need an entry here once added:

- **perfect-freehand** (MIT) — draw pad stroke rendering, by Steve Ruiz.
- **zod** (MIT) — protocol schema validation.
- **i18next / react-i18next** (MIT) — internationalisation.
- **@resvg/resvg-wasm** (MIT) — SVG-to-PNG rasterisation for moderation.
- **fast-check** (MIT) — property-based testing.
- **Playwright** (Apache-2.0) — end-to-end testing.
- **ENABLE / ENABLE2K word list** — public domain. Confirm source and keep a copy of its notice.
- **SCOWL** — permissive (MIT/X11-style). Keep its licence notice, including WordNet and Ispell credits, per `https://github.com/myint/scspell/blob/master/SCOWL-LICENSE.txt`.
- **Quick, Draw! dataset** (CC BY 4.0) — if a doodle recogniser is built; requires attribution to Google Creative Lab.

Explicitly excluded per `PLAN.md`: the tldraw SDK (commercial licence required) and the Collins Scrabble Words list (non-commercial licence, would need separate clearance).

## Services

- **OpenAI `omni-moderation-latest`** — used via API, not redistributed. Needs an API key (M6 HUMAN checkpoint).
