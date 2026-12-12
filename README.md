# ClaimFlow

ClaimFlow is a department expense reimbursement system. A requester submits an expense claim with its line items and receipts. The assigned reviewer approves, rejects, or returns it, and a Finance Officer makes the final decision on a high-value claim. Every change of status is kept in the claim's history.

The final release is `v0.1.3.0` (commit `c3468eb`). It has these features (`docs/features.md`):

| ID   | Feature                       |
| ---- | ----------------------------- |
| F-01 | Authentication and session    |
| F-02 | Submit claim                  |
| F-03 | My claims                     |
| F-04 | Review decision               |
| F-05 | Drafts                        |
| F-06 | Return and resubmit           |
| F-07 | Withdraw                      |
| F-08 | Two-stage high-value approval |
| F-09 | Filter and search             |
| F-10 | Decision summaries            |
| F-11 | Receipt Files                 |

The landing page at `/` (#154) introduces the product and links to Log in. The other pages need a session.

The code is a Bun workspace monorepo. Apps live in `apps/*`.

| Path       | Description                              |
| ---------- | ---------------------------------------- |
| `apps/web` | Web app (React, TanStack Router, Astryx) |
| `apps/api` | API (Go, Gin)                            |

## Getting started

Requires [Bun](https://bun.sh), Node.js (version in `.node-version`), Go (version in `apps/api/go.mod`), and Docker.

```sh
bun install
cp apps/api/.env.example apps/api/.env
bun run deps:up
bun run --cwd apps/api migrate up
bun run dev
```

`deps:up` starts PostgreSQL and fake-gcs-server, the local GCS bucket for Receipt Files on `localhost:4443` (ADR-0002), and creates the receipt bucket. It needs no storage key.

The web app runs on http://localhost:3000 and the API on http://localhost:8080. The web dev server proxies `/api` requests to the API, so the browser calls the same origin and needs no CORS setup. To use another API, copy `apps/web/.env.example` to `apps/web/.env` and change `API_URL`.

## Demo data

A new database needs its tables and the demo data before the app has anything to show. Set `SEED_USER_PASSWORD` in `apps/api/.env` (local only, never committed) to a password of your choice, then run:

```sh
bun run deps:up                    # start PostgreSQL and fake-gcs-server
bun run --cwd apps/api migrate up  # create the tables
bun run --cwd apps/api seed        # add the demo users and sample claims
```

`seed` adds seven demo accounts, all with the password from `SEED_USER_PASSWORD`, and ten sample claims. It runs again without harm: users are updated in place, and a sample claim is found by its claim number (`CLM-2026-9000xx`) and added only once.

| Username                   | Role                       | Reviewer      |
| -------------------------- | -------------------------- | ------------- |
| `req.anan`, `req.ploy`     | Requester                  | `rev.malee`   |
| `req.niran`                | Requester                  | `rev.somchai` |
| `rev.malee`, `rev.somchai` | Reviewer                   | `rev.prasert` |
| `rev.prasert`              | Reviewer (Department Head) | `fin.wanida`  |
| `fin.wanida`               | Finance Officer            | –             |

The ten sample claims are `CLM-2026-900001` to `CLM-2026-900010`: two `Submitted`, one `Approved`, and one `Rejected` (with a reason) from `req.anan`, `req.ploy`, and `req.niran` to their reviewers, plus a `Submitted` claim each from `rev.malee` and `rev.prasert` (40,000.00) for the next reviewer up. Sprint 2 adds a `Draft` with two line items and a `Returned` claim from `req.anan`, and a `Withdrawn` claim from `req.ploy`. Sprint 3 adds `CLM-2026-900010` from `req.niran` (15,000.00): `rev.somchai` approved it, so it is `Pending finance` and waits in the Finance Queue (F-08).

For the NFR-07 timed run, add the 240 load claims (`CLM-LOAD-0001` to `CLM-LOAD-0240`) after `seed`, then run the timed requests against a base URL with the seed password in the environment, and keep the table in `docs/perf/`:

```sh
bun run --cwd apps/api seed:load
SEED_USER_PASSWORD=<the seed password> bun run perf -- --base-url <url> --rounds 20 > docs/perf/nfr-07-<tag>.md
```

Each round approves one submitted load claim, so reset the database and run `seed:load` again before a second run.

## Run the whole stack with Docker

Docker Compose builds one image with the API and the web build, then runs it with PostgreSQL and fake-gcs-server. It needs only Docker with Compose. From a fresh clone:

```sh
cp .env.example .env    # then set SEED_USER_PASSWORD to a local value
APP_VERSION=$(git rev-parse HEAD) docker compose up -d --build --wait
```

Set these in `.env` (see `.env.example`):

| Variable | Description |
| --- | --- |
| `SEED_USER_PASSWORD` | Required. Password of the seven demo users. Choose your own local value and never commit it |
| `DB_PORT` | Host port of PostgreSQL, `5432` by default. Change it when 5432 is taken on your machine |
| `APP_PORT` | Host port of the app, `8080` by default |

Pass `APP_VERSION` from the shell, as above, not in `.env`. `/api/v1/health` returns it as `version`. Without it the image reports `dev`.

`up` starts `db` and `gcs`, then runs two one-shot services. `gcs-init` creates the receipt bucket. `migrate` applies the migrations, then seeds the 7 demo users and 10 sample claims (`api migrate up`, then `api seed`). Both are safe to run again: a second `seed` adds no claim twice. `app` starts only after both succeed.

Open these URLs:

- http://localhost:8080/ – the landing page. Log in as a demo user, for example `req.anan`, with your `SEED_USER_PASSWORD`.
- http://localhost:8080/api/v1/health – `{"status":"ok","version":"<APP_VERSION>"}`.
- http://localhost:8080/api/v1/ready – `{"status":"ok"}` once the database and the bucket answer.

To add the 240 load claims (`CLM-LOAD-0001` to `CLM-LOAD-0240`), run `api seed-load` in the `app` image:

```sh
docker compose run --rm app seed-load
```

Stop the stack with `docker compose down`, which keeps the data. `docker compose down -v` also deletes the volumes and all data.

## Tests

Run these at the repository root:

| Command | What it runs |
| --- | --- |
| `bun run check` | Format check, lint, and type-check, then the API format, lint, and module tidy checks |
| `bun run test` | Web unit tests (Vitest) and API tests (`go test -race`) |
| `bun run test:coverage` | The same tests with coverage. Both apps require 100% coverage |

The API tests start PostgreSQL in Docker with testcontainers, so Docker must run. To run one app, use `bun run --cwd apps/web test:coverage` or `bun run --cwd apps/api test:coverage`. The API gate is go-test-coverage with `apps/api/.testcoverage.yml` (100% per file, per package, and in total; generated code excluded). CI runs the same gates on every pull request.

## End-to-end tests

The Playwright specs in `apps/web/e2e` run against a running stack. They do not start servers. Seed the database as above, start `bun run dev`, install the browser once, and run the specs with the seed password:

```sh
bunx playwright install chromium
SEED_USER_PASSWORD=<the seed password> bun run --cwd apps/web e2e
```

In PowerShell, set the variable first with `$env:SEED_USER_PASSWORD = "<the seed password>"`, then run `bun run --cwd apps/web e2e`.

Set `E2E_BASE_URL` when the web app is not on http://localhost:3000.

## Restart check (NFR-05, F04-TEST-19)

Claims, line items, and history must survive a restart of the API and the database. To check it:

1. Seed the database and run the app. As `req.anan`, submit a claim. As `rev.malee`, approve it.
2. Note what `req.anan` sees: My Claims and the claim with its items, total, and history (or save `GET /api/v1/claims` and each `GET /api/v1/claims/{id}`).
3. Stop the API, then stop the database with `docker compose stop db`. Start it again with `bun run deps:up`, which keeps the named volume, then start the API.
4. Log in as `req.anan` again and read the same pages. They must match step 2 exactly.

`bun run db:down` keeps the volume too. `docker compose down -v` deletes it and all data.

## Scripts

Run these at the repository root:

| Script | Description |
| --- | --- |
| `bun run dev` | Start every app dev server |
| `bun run deps:up` / `bun run db:down` | Start local PostgreSQL and fake-gcs-server (with the receipt bucket) / stop them |
| `bun run generate` | Regenerate env, API server, queries, and web client |
| `bun run build` | Build every app |
| `bun run test` / `bun run test:coverage` | Test every app |
| `bun run lint` / `bun run lint:fix` | Lint the whole repository |
| `bun run format` / `bun run format:check` | Format the whole repository |
| `bun run check` | Format, lint, and type-check |

Repository-wide lint, format, and pre-commit rules live in the root `vite.config.ts`; app-specific rules live in each app (for example `apps/web/check.config.ts`). Share dependency versions through `workspaces.catalog` in the root `package.json` and reference them with `"catalog:"`.

See [`CONTRIBUTING.md`](CONTRIBUTING.md) for the workflow.

## Releases

The `main` branch CI workflow creates a release after formatting, linting, tests, and the production build pass. semantic-release reads Conventional Commit messages, creates a `vG.X.Y.Z` Git tag, and publishes release notes in GitHub Releases. `G` is a fixed generation number set in `release.config.js`; commits only change `X.Y.Z`. There is no version commit, and nothing is published to npm. Versioning starts from the `v0.0.0.0` tag on the initial commit.

Use these commit prefixes to select the next version:

- `fix: resolve the Sprint 3 UAT findings in the claim form and Summary` created a patch release (`v0.1.2.0` → `v0.1.2.1`).
- `feat: add a landing page and carry its look across the app` created a minor release (`v0.1.2.1` → `v0.1.3.0`).
- `feat!: description` creates a major release (`v0.1.3.0` → `v0.2.0.0`).
- `chore: update dependencies` does not create a release.

The release job uses the workflow `GITHUB_TOKEN` with `contents: write` to push the tag and publish the GitHub Release. If a tag ruleset protects `v*` tags, add GitHub Actions to its bypass list.

## Deployment

The demo runs on Google Cloud Run at https://claimflow-5bcxewbqkq-as.a.run.app. `curl -s https://claimflow-5bcxewbqkq-as.a.run.app/api/v1/health` returns the deployed commit SHA as `version`. [`docs/labs/lab-05/deployment.md`](docs/labs/lab-05/deployment.md) has the resources and the full procedure.

Every push to `main` deploys:

1. The `CI` workflow passes, and semantic-release tags the version (see Releases).
2. The **Deploy demo** workflow (`.github/workflows/deploy.yml`) starts when CI succeeds on the push. It signs in to Google Cloud with Workload Identity Federation, with no key file. It builds the image with `APP_VERSION` set to the commit SHA and pushes it to Artifact Registry, tagged with the SHA.
3. `deploy/release.sh` resolves the tag to its digest. It runs the `claimflow-migrate` Cloud Run job (migrate, then seed) with that image and stops if the job fails. It then updates the `claimflow` service to the digest with a startup probe on `/api/v1/ready` and sends all traffic to the new revision.
4. `deploy/smoke.sh` checks the public URL: `/api/v1/health` reports the SHA, `/api/v1/ready` is 200, `/` serves the web build, and an unknown `/api` route is a JSON 404.

`deploy/setup.sh` is the one-time GCP setup. It creates the Cloud SQL database, the secrets, the Receipt Files bucket, the migrate job, and the service, then deploys the first image. Secrets (`DATABASE_URL`, `SEED_USER_PASSWORD`) live only in Secret Manager, never in Git or GitHub.

To roll back, run **Deploy demo** by hand on `main` with `image_tag` set to the full SHA of an earlier release. It skips the build and the migration and points the service at that image.
