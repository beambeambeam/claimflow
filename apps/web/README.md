# web

The ClaimFlow web app: a React single-page app for requesters, reviewers, and Finance Officers. It calls the Go API in `apps/api` on the same origin under `/api`. In production the API serves this app's build, so there is one image and one URL.

## Stack

- [React](https://react.dev) 19 and [TanStack Router](https://tanstack.com/router) with file-based routes in `src/routes`
- [TanStack Query](https://tanstack.com/query) for server data and [TanStack Form](https://tanstack.com/form) with [Zod](https://zod.dev) for forms
- [Astryx](https://www.npmjs.com/package/@astryxdesign/core) components with the Neutral theme
- Vite+ (`vp`, the `vite-plus` package) for the dev server, build, and tests; [Varlock](https://varlock.dev) for the env
- [Vitest](https://vitest.dev) with Testing Library and MSW for unit tests; [Playwright](https://playwright.dev) for end-to-end tests

## Scripts

Run these in `apps/web`. Root scripts call them for you.

| Script | Description |
| --- | --- |
| `bun run dev` | Start the dev server on http://localhost:3000 |
| `bun run generate` | Regenerate the API client (`openapi-ts`) and the route tree (`tsr generate`) |
| `bun run build` | Build the app into `dist/` |
| `bun run test` | Run the unit tests |
| `bun run test:coverage` | Run the unit tests and require 100% coverage |
| `bun run e2e` | Run the Playwright specs against a running stack |
| `bun run preview` | Serve the production build locally |

## Environment

Varlock loads `.env` against `.env.schema`. Copy `.env.example` to `.env` only to change a value.

| Variable | Default | Description |
| --- | --- | --- |
| `API_URL` | `http://localhost:8080` | API that the dev server proxies `/api` requests to |

Only values with the `VITE_` prefix reach the client bundle. There are none now.

## Run with the API

From the repository root, start the database and the API, then the dev servers (see the root `README.md`):

```sh
bun run deps:up
bun run --cwd apps/api migrate up
bun run --cwd apps/api seed
bun run dev
```

Open http://localhost:3000. The dev server proxies `/api` to `API_URL`, so the browser calls one origin and needs no CORS setup.

## Routes

| Path | Page | Who sees it |
| --- | --- | --- |
| `/` | Landing page | Everyone |
| `/login` | Login. Takes `?redirect=` to return to the requested page | Everyone |
| `/claims` | My Claims | Users with `claim:list` |
| `/claims/new` | New Claim | Users with `claim:create` |
| `/claims/$claimId` | Claim Detail with line items, Receipt Files, history, and the allowed actions | Anyone who can see the claim |
| `/claims/$claimId/edit` | Edit Claim, for a `Draft` or `Returned` claim | The owner |
| `/reviews` | Review Queue | Users with `review:list` |
| `/finance` | Finance Queue | Users with `finance:list` |
| `/all-claims` | All Claims, with filters and search | Every user with a session |
| `/reports` | Summary | Users with `report:read` |

Every page except `/` and `/login` is under the `_auth` layout (`src/routes/_auth.tsx`). It sends an anonymous user to `/login` with the requested path. After login, a requester lands on `/claims`, and a reviewer or Finance Officer on `/reviews`. The header shows a link only when the user's route permissions allow it. The API checks every request on its own.

## Code layout

Route files stay thin. They load data and render a page from a feature folder.

| Folder | Contents |
| --- | --- |
| `src/routes/` | File-based routes. `src/routeTree.gen.ts` is generated |
| `src/features/auth/` | Login, logout, session, header, landing paths, permissions |
| `src/features/claims/` | My Claims, All Claims, Claim Detail, the claim form, Receipt Files |
| `src/features/reviews/` | Review Queue and the decision panel |
| `src/features/finance/` | Finance Queue and the final decision panel |
| `src/features/reports/` | Summary |
| `src/features/home/` | Landing page |
| `src/components/` | Shared UI: status badge, money, dates, page header, decision dialog |
| `src/lib/` | Shared non-UI code. `src/lib/api/` is the generated API client |

## API client

`bun run generate` writes the API client to `src/lib/api` from `apps/api/openapi.yaml` with [Hey API](https://heyapi.dev): a fetch client, Zod schemas that validate responses, and TanStack Query options. Do not edit it by hand. Routes load data with `context.queryClient.ensureQueryData(...)`, and components read it with `useSuspenseQuery(...)`.

`@hey-api/openapi-ts` is pinned to a `next` build because the latest release does not run with TypeScript 7 ([hey-api#4235](https://github.com/hey-api/hey-api/issues/4235)). Move to the next stable release when it ships.

## Unit tests

Vitest runs `src/**/__test__/**/*.test.{ts,tsx}` in jsdom. Coverage must be 100% for branches, functions, lines, and statements. Route files, the generated client, and `src/main.tsx` are excluded (`vite.config.ts`).

## End-to-end tests

`e2e/` holds 11 Playwright specs, one per feature (`f01-auth.spec.ts` to `f11-receipt-files.spec.ts`). They run against a running local stack and do not start servers. Seed the database, start `bun run dev`, then:

```sh
bunx playwright install chromium
SEED_USER_PASSWORD=<the seed password> bun run e2e
```

`SEED_USER_PASSWORD` must be the value that `api seed` used; the specs stop without it. Set `E2E_BASE_URL` when the app is not on http://localhost:3000. The specs run one at a time in Chromium.

## Production build

`bun run build` writes `dist/`. The root `Dockerfile` copies it to `/app/web` in the image and sets `WEB_DIR=/app/web`. The API serves those files outside `/api`, and `index.html` for any client route.

## Styling

This app uses [Astryx](https://www.npmjs.com/package/@astryxdesign/core) components with the Neutral theme, and no authored CSS. See `AGENTS.md` for the rules and `bunx astryx help` for the CLI.
