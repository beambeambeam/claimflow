# api

Go API built with [Gin](https://gin-gonic.com). It logs JSON with `slog` and shuts down gracefully on `SIGINT` or `SIGTERM`.

## Configuration

[Varlock](https://varlock.dev/integrations/go/) validates these variables against `.env.schema` and passes them to the API. Run the API with `varlock run` (`bun run dev`, `bun run migrate`, `bun run seed`, and the Docker image do this). An invalid value stops it before the server starts. `config.go` reads the result with the generated `env` package and checks `BCRYPT_COST` again.

Copy `.env.example` to `.env` for local values. Never commit `.env`.

| Variable | Default | Description |
| --- | --- | --- |
| `PORT` | `8080` | Listen port (0–65535) |
| `GIN_MODE` | `release` | `debug`, `release`, or `test` (`bun run dev` sets `debug`) |
| `DATABASE_URL` | – (required) | PostgreSQL connection string |
| `COOKIE_SECURE` | `true` | Adds `Secure` and the `__Host-` prefix to the session cookie. Set `false` only for local HTTP |
| `BCRYPT_COST` | `12` | bcrypt cost for password hashes, 10–31 |
| `LOG_LEVEL` | `info` | `debug`, `info`, `warn`, or `error` |
| `APP_VERSION` | `dev` | Release tag or git SHA that `/health` returns |
| `WEB_DIR` | unset | Folder of the web build that the API serves outside `/api`, with `index.html` for client routes. The image sets `/app/web`; leave it unset in development, where the Vite server serves the web app |
| `GCS_BUCKET` | `claimflow-receipts` | GCS bucket of the Receipt Files |
| `STORAGE_EMULATOR_HOST` | unset | Local only. host:port of fake-gcs-server (`localhost:4443`), also read by the GCS client. Set, the API signs URLs with a fixed dummy signer; unset, it uses the runtime service account, with no key |
| `GCS_PUBLIC_HOST` | `STORAGE_EMULATOR_HOST` | Local only. Host that signed URLs name, the one the browser reaches. Compose sets it to `localhost:4443` while the API reaches `gcs:4443` |
| `SEED_USER_PASSWORD` | unset | Password for the seven demo users. Read only by `api seed`, which fails when it is unset. Never commit a value |

## Database

PostgreSQL 17 and fake-gcs-server run in Docker Compose. From the repo root:

```sh
bun run deps:up    # start PostgreSQL on localhost:5432 (user, password, and database: claimflow) and fake-gcs-server on localhost:4443
bun run --cwd apps/api migrate up
```

`bun run migrate <up|down|status>` runs `api migrate`. `up` applies every pending migration, `down` rolls back the latest one, and `status` lists them. The API never migrates at startup. Migrations are SQL files in `migrations/`, embedded in the binary and applied by [goose](https://pressly.github.io/goose/) under a PostgreSQL advisory lock. Add one with `bun run migrate:new <name> sql`.

`bun run seed` runs `api seed` after `migrate up`. It creates or updates the seven SDS §2.5 demo users (`fin.wanida`, `rev.prasert`, `rev.malee`, `rev.somchai`, `req.anan`, `req.ploy`, `req.niran`) and stores a bcrypt hash of `SEED_USER_PASSWORD` for each. Set `SEED_USER_PASSWORD` in `apps/api/.env` (local only, never committed) or in the environment. Without it, `seed` fails and writes nothing. It also adds ten sample claims with their line items: nine from F-04 §4 and one F-08 claim waiting for Finance. The six submitted claims have history, and so have the F-06 returned claim (`SUBMIT`, then `RETURN` with its reason) and the F-07 withdrawn claim (`SUBMIT`, then `WITHDRAW` with its comment). The F-05 draft has two items and no history. The F-08 claim (`CLM-2026-900010`, 15,000.00) is approved by its reviewer and waits in the Finance Queue. They have fixed claim numbers (`CLM-2026-900001` to `CLM-2026-900010`), so a second run updates the same users and adds no claim twice.

`bun run seed:load` runs `api seed-load` under `varlock run`. It adds the F-10 load dataset: 240 claims with the fixed numbers `CLM-LOAD-0001` to `CLM-LOAD-0240`, with line items and history. Run `seed` first, because the load claims belong to the base seed users. A second run adds no claim twice. Each timed run of the root `bun run perf` approves `--rounds` submitted load claims, so a second run against the same deployment needs a database reset and `seed:load` again.

`bun run db:down` stops the database and fake-gcs-server and keeps their volumes.

## Receipt Files

Receipt Files live in a GCS bucket, never in the database (ADR-0002). The browser uploads and downloads them through 5-minute V4 signed URLs, so the API never carries file bytes. In production the runtime service account signs them through IAM, so there is no storage key. `internal/storage` is the only package that imports `cloud.google.com/go/storage`. Locally, `deps:up` runs fake-gcs-server and the one-shot `gcs-init`, which creates the bucket. fake-gcs-server checks no signature and no length range, and its CORS is set by its `-cors-headers` flag, not by the bucket.

### Sweep

`bun run sweep` runs `api sweep` (F-11, FR-17) against `DATABASE_URL` and `GCS_BUCKET`. An operator runs it by hand; nothing schedules it. It deletes, in order:

1. Unattached Receipt Files older than 24 hours, row and object.
2. Objects in the bucket with no row, older than 24 hours.
3. Unattached rows whose object is missing, when they are `READY`, or `UPLOADING` and older than 24 hours.

It prints the count of each kind and lists every attached file whose object is missing, which it never deletes. A second run deletes nothing.

## Code generation

`bun run generate` (or the root `bun run generate`) regenerates every committed generated file:

| Source | Tool | Output |
| --- | --- | --- |
| `.env.schema` | varlock | `env/env.go` |
| `openapi.yaml` | [oapi-codegen](https://github.com/oapi-codegen/oapi-codegen) (Gin strict server) | `internal/api/api.gen.go` |
| `migrations/*.sql` + `internal/<feature>/*.sql` | [sqlc](https://sqlc.dev) (pgx/v5) | `internal/db/*.gen.go` |

CI runs the root `bun run generate` and fails when the result differs from the commit. Coverage excludes the generated packages.

## Errors

Every 4xx and 5xx response is an [RFC 9457](https://www.rfc-editor.org/rfc/rfc9457) `application/problem+json` body with `type` (`about:blank`), `title`, `status`, `code`, `instance`, and `requestId`. A 500 never contains the internal error; the log line with the same `requestId` does. Every response carries the request ID in `X-Request-Id`. The server always makes a new UUIDv7 and ignores an incoming header.

## Endpoints

The contract is `openapi.yaml`, which has every request, response, and error. Paths start at `/api/v1`. Every route except health, readiness, and login needs a session cookie.

| Group | Method | Path | Purpose |
| --- | --- | --- | --- |
| Health | `GET` | `/health` | Liveness: 200 `{"status":"ok","version":"<APP_VERSION>"}`. Does not use the database |
| Health | `GET` | `/ready` | Readiness: 200 `{"status":"ok"}` when the database answers and the receipt bucket is reachable, else 503 `UNAVAILABLE` |
| Auth | `POST` | `/auth/login` | Check the username and password, then start a session (F-01) |
| Auth | `POST` | `/auth/logout` | End the current session and clear the cookie (F-01) |
| Auth | `GET` | `/auth/me` | The user of the current session, with role and route permissions (F-01) |
| Claims | `GET` | `/claims?scope=mine\|review\|finance\|all` | List claims in a scope; `scope=all` takes filters and search (F-03, F-04, F-08, F-09) |
| Claims | `POST` | `/claims` | Create a claim and submit it, or save it as a draft (F-02, F-05) |
| Claims | `GET` | `/claims/{id}` | A visible claim with its line items, history, and allowed actions (F-03) |
| Claims | `PUT` | `/claims/{id}` | Edit a draft or returned claim (F-05) |
| Claims | `DELETE` | `/claims/{id}` | Delete a draft (F-05) |
| Claims | `POST` | `/claims/{id}/submit` | Submit a draft, or resubmit a returned claim (F-05, F-06) |
| Claims | `POST` | `/claims/{id}/withdraw` | Withdraw a submitted or returned claim (F-07) |
| Decisions | `POST` | `/claims/{id}/approve` | Approve a submitted claim; a high-value claim goes to Finance (F-04, F-08) |
| Decisions | `POST` | `/claims/{id}/reject` | Reject a submitted claim with a reason (F-04) |
| Decisions | `POST` | `/claims/{id}/return` | Return a submitted claim to its requester with a reason (F-06) |
| Decisions | `POST` | `/claims/{id}/final-approve` | Final approval of a claim pending finance (F-08) |
| Decisions | `POST` | `/claims/{id}/final-reject` | Final rejection of a claim pending finance (F-08) |
| Reports | `GET` | `/reports/summary` | The decision summary of the session user's scope (F-10) |
| Receipt files | `POST` | `/receipt-files` | Start an upload and get a signed upload URL (F-11) |
| Receipt files | `POST` | `/receipt-files/{id}/complete` | Check an uploaded file and mark it `READY` (F-11) |
| Receipt files | `DELETE` | `/receipt-files/{id}` | Delete an unattached Receipt File (F-11) |
| Receipt files | `GET` | `/receipt-files/{id}/content` | Redirect (302) to a 5-minute signed download URL (F-11) |

## Tests

Integration tests use `internal/pgtest` for the database and `internal/storage/storagetest`, an in-process GCS server (fake-gcs-server's [`fakestorage`](https://pkg.go.dev/github.com/fsouza/fake-gcs-server/fakestorage)), for the bucket.

`internal/pgtest` starts one PostgreSQL container per test package with [testcontainers-go](https://golang.testcontainers.org), migrates a template database once, and gives each test a fresh copy. Docker must run.

## Scripts

Run these in `apps/api`. Root scripts call them for you.

| Script | Description |
| --- | --- |
| `bun run dev` | Live reload with [air](https://github.com/air-verse/air), under `varlock run` |
| `bun run build` | Build `dist/api` |
| `bun run generate` | Regenerate env, server, and query code |
| `bun run migrate <up\|down\|status>` | Run migrations against `DATABASE_URL` |
| `bun run migrate:new <name> sql` | Add a migration file |
| `bun run seed` | Create or update the seven demo users and add the sample claims under `varlock run`; needs `SEED_USER_PASSWORD` |
| `bun run seed:load` | Add the 240 `CLM-LOAD-*` claims under `varlock run`; run `seed` first |
| `bun run sweep` | Run `api sweep` under `varlock run`: delete abandoned Receipt Files (see below) |
| `bun run test` | Run tests with the race detector |
| `bun run test:coverage` | Run tests and require 100% coverage ([go-test-coverage](https://github.com/vladopajic/go-test-coverage)) |
| `bun run lint` / `bun run lint:fix` | Lint with [golangci-lint](https://golangci-lint.run) |
| `bun run format` / `bun run format:check` | Format with gofumpt and goimports |
| `bun run check` | Format check, lint, and module tidy check |
| `bun run tidy` | Tidy `go.mod`, `tools.mod`, and `golangci-lint.mod` |
| `bun run vuln` | Scan for known vulnerabilities with govulncheck |

## Tooling

Dev tools are pinned with `go tool` in separate module files, so they never enter the app's `go.mod`:

- `golangci-lint.mod`: golangci-lint (isolated, as its docs recommend). `bin/golangci-lint` runs it for editors.
- `tools.mod`: air, gotestsum, go-test-coverage, govulncheck, oapi-codegen, sqlc, goose.

Update a tool with `go get -tool -modfile=<file> <module>@<version>`.

## Docker

The image is built from the repository root `Dockerfile`, and it holds the API and the web build that the API serves (SD-15). `docker compose up --build` at the root runs it with PostgreSQL; `docs/labs/lab-05/deployment.md` has the steps.

The image runs the API with `varlock run` on Alpine. The varlock binary needs `libstdc++`, so the image can't be distroless.
