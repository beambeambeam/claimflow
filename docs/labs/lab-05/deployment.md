# Lab 5 deployment

How ClaimFlow is built, configured, and run, locally and on GCP. The handout is [`lab-5-cloud-deployment.md`](../../project-specifications/lab-5-cloud-deployment.md); the design is [SDS](../../system-sds.md) §8, §9, and §9.1.

It covers the image, the local stack, and CI (#53), the GCP resources, and the release procedure (#54).

## Stack and changes from the reference

The Student Guide's reference kit is a Node.js app with Prisma, built as two images (`client`, `server`). ClaimFlow keeps the reference GCP services and changes the app side:

| Concern | Reference kit | ClaimFlow | Why |
| --- | --- | --- | --- |
| App | Node.js + Prisma | Go (Gin) API, React web app built with Vite+ | The term project's stack |
| Image | `client` (nginx) + `server` | One image: the API serves the web build (SD-15) | One origin for the session cookie, no CORS, one deploy |
| Migrations | `prisma migrate deploy` | `api migrate up`, goose migrations embedded in the binary | Same binary, same image |
| Seed | `npm run prisma:seed` | `api seed`: 7 demo users and sample claims, safe to run again | `TestSeedIsIdempotent` |
| Config | `.env` read by the app | varlock validates every variable against `.env.schema` before the API starts | An invalid value stops the API at startup |
| Database | Cloud SQL for PostgreSQL 16 | Cloud SQL for PostgreSQL 17 | Matches `postgres:17` locally and in tests |
| Staging branch | `staging` | `lab-5` for Lab 5, `sprint-N` during sprints | Repo convention (CONTRIBUTING.md) |

## Environment variables

The API reads its settings only from the environment. [`apps/api/.env.schema`](../../../apps/api/.env.schema) declares each one, and [`apps/api/.env.example`](../../../apps/api/.env.example) lists them with placeholder values. No real value is in Git.

| Variable | Purpose | Secret | Local value | On GCP |
| --- | --- | --- | --- | --- |
| `DATABASE_URL` | PostgreSQL connection string | **Yes** | `apps/api/.env`, or set by `docker-compose.yml` for the local `db` | Secret Manager (`claimflow-database-url`) |
| `SEED_USER_PASSWORD` | Password of the 7 seeded demo users; read only by `api seed` | **Yes** | Root `.env` (compose) or `apps/api/.env` | Secret Manager (`claimflow-seed-password`) |
| `PORT` | Listen port | No | `8080` (default) | Cloud Run sets it |
| `GIN_MODE` | `debug`, `release`, or `test` | No | `debug` for `bun run dev`, `release` otherwise | Default `release` |
| `COOKIE_SECURE` | `Secure` and the `__Host-` prefix on the session cookie | No | `false` (plain HTTP) | Default `true` (HTTPS) |
| `BCRYPT_COST` | bcrypt cost, at least 10 (NFR-01) | No | `12` (default) | Default `12` |
| `LOG_LEVEL` | `debug`, `info`, `warn`, or `error` | No | `info` (default) | Default `info` |
| `APP_VERSION` | Version that `/api/v1/health` returns | No | `dev`, or the SHA passed from the shell to `docker compose` | The full commit SHA, set at image build |
| `WEB_DIR` | Folder of the web build that the API serves outside `/api` | No | Unset: the Vite dev server serves the web app | `/app/web`, set in the image |

The web app has one variable, `API_URL`, which only the dev server's proxy reads ([`apps/web/.env.example`](../../../apps/web/.env.example)). The bundle holds no secrets.

The root [`.env.example`](../../../.env.example) holds what `docker compose` reads: `SEED_USER_PASSWORD` and the host ports `DB_PORT` and `APP_PORT`. `APP_VERSION` comes from the shell instead, because a value in `.env` would override the version built into the image. Compose passes every variable in `.env` to the `migrate` and `app` containers, so any other API variable (for example `LOG_LEVEL`) can be added there. `DATABASE_URL` and `COOKIE_SECURE` are fixed in `docker-compose.yml`.

## Run the whole stack locally (C-03)

Needs Docker with Compose. From a fresh clone:

```sh
cp .env.example .env          # then set SEED_USER_PASSWORD to a local value
APP_VERSION=$(git rev-parse HEAD) docker compose up --build -d  # db, then migrate (migrate up + seed), then app
curl -s localhost:8080/api/v1/health   # {"status":"ok","version":"<the commit SHA>"}
curl -s localhost:8080/api/v1/ready    # 200 once the database answers
```

Open <http://localhost:8080> and sign in as a seeded user, for example `req.anan`, with the password from `.env`.

| Service | Image | What it does |
| --- | --- | --- |
| `db` | `postgres:17` | Data in the named volume `db`, so it survives restarts and rebuilds |
| `migrate` | `claimflow:local` | One shot: `api migrate up`, then `api seed`. `app` starts only when it succeeds |
| `app` | `claimflow:local` | The API on port 8080, serving the web build |

Data survives `docker compose restart app` and `docker compose up --build`, because only the `db` volume holds it. `docker compose down -v` deletes it.

## Build, test, migrate, seed

From the repository root unless noted. bun runs the scripts; the API scripts run through varlock.

| Task | Command |
| --- | --- |
| Install | `bun install` |
| Build the image | `docker build --build-arg APP_VERSION=$(git rev-parse HEAD) -t claimflow .` |
| Build without Docker | `bun run build` (web `dist/` and the API binary) |
| Web tests | `bun run --cwd apps/web test:coverage` |
| API tests | `bun run --cwd apps/api test:coverage` (needs Docker for PostgreSQL; 100% coverage required) |
| Lint and format | `bun run check` |
| Database only, for the dev servers | `bun run db:up` |
| Migrate | `bun run --cwd apps/api migrate up` |
| Seed | `bun run --cwd apps/api seed` (needs `SEED_USER_PASSWORD`) |
| Dev servers | `bun run dev` (API on 8080, web on 3000 with the `/api` proxy) |

In the image the same commands are `api migrate up` and `api seed`, run through `varlock run`.

## CI

The `CI` workflow ([`.github/workflows/ci.yml`](../../../.github/workflows/ci.yml)) runs on every pull request and on pushes to `main`:

| Job | What it checks |
| --- | --- |
| `code_quality` | Format and lint |
| `test` | Web tests with 100% coverage |
| `api` | Generated code is current, modules are tidy, golangci-lint, Go tests with 100% coverage, govulncheck |
| `build` | `bun run build` |
| `image` | Builds the root image with `APP_VERSION` set to the commit SHA |

All five are required checks in the `main`, `sprint`, and `lab` rulesets (SDS §9.1), so a pull request with a failing check cannot merge. The `lab` ruleset protects `lab-5`.

## GCP resources

Project `cpe334-claimflow`, region `asia-southeast1`. [`deploy/setup.sh`](../../../deploy/setup.sh) creates every resource once and deploys the first release (Student Guide Episode 5). The deploy workflow (#54) uses the same names.

| Resource | Name | Settings |
| --- | --- | --- |
| Artifact Registry | `claimflow` | Docker images, tagged with the full commit SHA |
| Cloud SQL | `claimflow-pg`, database `claimflow`, user `claimflow` | PostgreSQL 17, `db-f1-micro` (Enterprise edition), 10 GB SSD, storage auto-increase off, no automated backups |
| Secret Manager | `claimflow-database-url` | `DATABASE_URL` through the Cloud SQL unix socket, with a generated password |
| Secret Manager | `claimflow-seed-password` | `SEED_USER_PASSWORD`, generated |
| Cloud Storage | `cpe334-claimflow-receipts` | The Receipt Files (F-11, ADR-0002). `asia-southeast1`, uniform bucket-level access, public access prevention, versioning off, soft delete off. CORS for both service URLs (`status.url` and `claimflow-<project number>.asia-southeast1.run.app`): `PUT` and `GET`, headers `Content-Type` and `x-goog-content-length-range` |
| Service account | `claimflow-runtime` | Runs the service and the job. Cloud SQL Client on the project, Secret Accessor on the two secrets only, Storage Object User on the bucket only, and Service Account Token Creator on itself, so it signs the Receipt File URLs through IAM with no key |
| Cloud Run job | `claimflow-migrate` | `api migrate up`, then `api seed`, before every service update. Env `GCS_BUCKET` |
| Cloud Run service | `claimflow` | Public, port 8080, 0 to 2 instances, 512 MiB. Only `DATABASE_URL` is mounted; env `GCS_BUCKET` names the bucket, and no storage secret exists |

Passwords are generated by the script and exist only in Secret Manager. Nobody types or prints them.

### First setup (Episode 5)

In Cloud Shell, on a clean clone at the latest `main` commit: the script refuses any other commit, because only an accepted release deploys (R-07). Cloud SQL is billed for every hour it exists, so check that the budget alert exists first.

```sh
git clone https://github.com/beambeambeam/claimflow.git && cd claimflow
export PROJECT_ID=cpe334-claimflow
gcloud config set project "$PROJECT_ID"
DRY_RUN=1 bash deploy/setup.sh   # prints the plan and creates nothing
bash deploy/setup.sh             # 10 to 20 minutes; safe to run again after a failure
```

Then check the service:

```sh
URL=$(gcloud run services describe claimflow --region asia-southeast1 --format='value(status.url)')
curl -s "$URL/api/v1/health"   # {"status":"ok","version":"<the commit SHA>"}
curl -s "$URL/api/v1/ready"    # 200 once the service reaches Cloud SQL
```

The script builds the image with Docker in Cloud Shell, the same BuildKit build as CI and `docker compose`, instead of Cloud Build. The root `Dockerfile` uses BuildKit cache mounts. It deploys by digest, so the running image is the one built from that commit.

Last, open `$URL` in a browser and sign in as a demo user, for example `req.anan` (Episode 5 is done when the public URL opens and you can sign in, R-03). Read the password privately with `gcloud secrets versions access latest --secret=claimflow-seed-password`. Never show it on screen, in a screenshot, or in a chat.

### Receipt Files bucket (F-11)

`deploy/setup.sh` creates the bucket and its two IAM bindings in step 9, before the image and the service, applies the bucket settings on every run, and sets the bucket CORS for both service URLs in step 13. `deploy/release.sh` passes `GCS_BUCKET` on every release. The first `main` commit that brings F-11 needs the bucket before its revision can pass `/api/v1/ready`:

1. Merge the release PR. The Deploy demo run fails its startup probe, because `/api/v1/ready` lists the bucket and the bucket does not exist yet. Traffic stays on the previous revision.
2. In Cloud Shell, at that `main` commit, run `gcloud config set project <project-id>`, `DRY_RUN=1 PROJECT_ID=<project-id> bash deploy/setup.sh` (without `PROJECT_ID` the dry run prints `example-project`), then `bash deploy/setup.sh`. Step 9 creates the bucket, step 12 deploys the commit, and step 13 sets CORS for both service URLs. A second run creates nothing new and leaves the bucket settings, IAM, and CORS as they are; it still builds the image and deploys a new revision.
3. Re-run Deploy demo on `main`, so the run summary records the release.

If `docker push` in step 10 fails in Cloud Shell (seen on the `v0.1.2.0` release: `connection refused` from Docker while `curl` reached the registry, also after a restart), step 9 has already created the bucket and its IAM. The failed Deploy demo run has pushed the image of the same commit, so re-run it, then either run `deploy/setup.sh` from a machine with `gcloud` and Docker (as was done for F11-TEST-23 on `v0.1.2.0`), or apply the CORS of step 13 by hand. The JSON below is the one step 13 builds (`ORIGINS` and `CORS` in `deploy/setup.sh`); if step 13 changes, use its version:

```sh
URL=$(gcloud run services describe claimflow --region asia-southeast1 --format='value(status.url)')
PN=$(gcloud projects describe <project-id> --format='value(projectNumber)')
cat > ~/cors.json <<EOF
[{"origin": ["$URL", "https://claimflow-$PN.asia-southeast1.run.app"], "method": ["PUT", "GET"], "responseHeader": ["Content-Type", "x-goog-content-length-range"], "maxAgeSeconds": 3600}]
EOF
gcloud storage buckets update gs://<project-id>-receipts --cors-file=$HOME/cors.json
```

The sweep (F-11 §1.10) is run by hand, not on a schedule. It runs as the migrate job with other arguments, so it has the job's image, database, and bucket:

```sh
gcloud run jobs execute claimflow-migrate --region asia-southeast1 --wait \
  --args="-c,varlock run -- /app/api sweep"
gcloud logging read 'resource.type=cloud_run_job AND resource.labels.job_name=claimflow-migrate' \
  --limit 20 --format='value(textPayload)'
```

## Release procedure

Only `main` deploys, and every merge into `main` deploys (R-07). semantic-release tags a version only when the merge brings a `feat`, `fix`, `perf`, or breaking (`!`) commit (`CONTRIBUTING.md`, Release signals). A feature goes through a reviewed PR into the staging branch (`lab-5`); a release PR then merges staging into `main` with a merge commit.

### Automatic deploy

[`.github/workflows/deploy.yml`](../../../.github/workflows/deploy.yml) ("Deploy demo") starts when the `CI` workflow succeeds on a push to `main`. It runs in the GitHub environment `demo`, which allows only `main` and holds four variables: `GCP_PROJECT_ID`, `GCP_REGION`, `WIF_PROVIDER`, and `WIF_SERVICE_ACCOUNT`. There is no secret in GitHub.

1. Signs in to Google Cloud with Workload Identity Federation as `claimflow-deployer`. The provider accepts only this repository, `refs/heads/main`, `deploy.yml`, and `environment:demo`.
2. Skips the run when its commit is no longer the head of `main`, so an older commit whose CI finished late never replaces a newer one. Otherwise builds the root image with `APP_VERSION` set to the commit SHA and pushes it as `claimflow:<SHA>`.
3. [`deploy/release.sh`](../../../deploy/release.sh) resolves the tag to its digest, runs the `claimflow-migrate` job (migrate, then seed) with that image, and stops the release if the job fails. It then updates the `claimflow` service to the digest with `COOKIE_SECURE=true`, `GIN_MODE=release`, `GCS_BUCKET`, and a startup probe on `/api/v1/ready`, so a revision that cannot reach the database or the bucket never becomes ready and traffic stays on the previous one. Last, it sends all traffic to the new revision.
4. [`deploy/smoke.sh`](../../../deploy/smoke.sh) checks the public URL, read-only: `/api/v1/health` reports the SHA, `/api/v1/ready` is 200, `/` serves the web build, and an unknown `/api` route is a JSON 404. A failed check fails the run.
5. The run summary records the commit, the image digest, the revision, and the URL.

| Role | Granted on | Allows |
| --- | --- | --- |
| Cloud Run Developer | Project | Update the service and the migrate job. #52 planned Cloud Run Admin; Developer is enough and grants less |
| Artifact Registry Writer | Repository `claimflow` | Push images |
| Service Account User | `claimflow-runtime` | Run the service and the job as the runtime account |

### Find the running commit

- `curl -s https://claimflow-5bcxewbqkq-as.a.run.app/api/v1/health` returns `version`, the commit SHA.
- The Deploy demo run summary lists the commit, the digest, and the revision; Cloud Run → `claimflow` → Revisions shows the same digest.
- The image in Artifact Registry carries the SHA as its tag. Images are tagged with the SHA only, not the version.
- From a version to its commit: `git rev-list -n 1 vG.X.Y.Z` prints the SHA of a semantic-release tag (the GitHub release page shows it too). That SHA is the image tag and the `version` that `/api/v1/health` returns.

### Roll back, then roll forward

1. GitHub → Actions → **Deploy demo** → **Run workflow** on `main`, with `image_tag` set to the full SHA of an earlier release (an image tag in Artifact Registry).
2. The run skips the build and the migration (migrations are additive, so the older image works on the newer schema), points the service at that image, and smoke-tests it against that SHA.
3. To roll forward, run it again with the newer SHA, or merge the fix into `main`.

Data stays in Cloud SQL through every rollback and redeploy (R-04).
