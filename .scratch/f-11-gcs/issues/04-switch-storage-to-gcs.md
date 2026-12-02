# F-11/04: Switch Receipt File storage to GCS

## Objective

Receipt Files move from S3 to a Google Cloud Storage bucket through the native `cloud.google.com/go/storage` client. Upload and download URLs are V4 signed URLs. On Cloud Run the runtime service account signs them, so there is no storage key. Locally, fake-gcs-server replaces RustFS, and Go tests use its in-process `fakestorage` package. Users see no change.

## Context

F-11 ticket 4, added after F-11/01 to F-11/03 shipped on S3 (#129). The F-11 engineering contract v0.4 and the rewritten ADR-0002 are the source of truth. Production holds no Receipt File, so there is no data to move and no period with two stores. The production bucket and its IAM are F-11/05 (#127).

## Diagrams

### Ticket dependencies

F-11 tickets only. This ticket is highlighted.

```mermaid
flowchart LR
    T1["F-11/01 Docs and contract"] --> T2["F-11/02 Attach and open on New Claim"]
    T2 --> T3["F-11/03 Drafts, Returned, and sweep"]
    T2 --> T4["F-11/04 Switch storage to GCS"]
    T3 --> T4
    T4 --> T5["F-11/05 Production GCS bucket"]
    classDef current fill:#fde68a,stroke:#b45309,stroke-width:2px
    class T4 current
```

## Scope

### In scope

- **PR 1, docs (`docs:`):** ADR-0002 rewritten and renamed, contract v0.4, SDS v0.22, `docs/features.md`, `docs/sprints/plan.md`, and `docs/traceability.md`.
- **PR 2, code:**
  - `internal/storage` on `cloud.google.com/go/storage`. Signing an upload returns the URL and the headers to send (`Content-Type`, `x-goog-content-length-range: 0,<size>`). Ping lists at most one object under `receipts/`. A fixed dummy signer, path-style URLs, and HTTP when `STORAGE_EMULATOR_HOST` is set.
  - The claim module returns the signed headers as `uploadHeaders`, so the API now adds `x-goog-content-length-range: 0,<size>` to them. The range uses the declared `size`: Create already caps it at 10 MB, so the declared size is the stricter bound.
  - `storagetest` on `fakestorage`. All receipt tests move to it.
  - `aws-sdk-go-v2` and `gofakes3` removed, then `bun run tidy`.
  - `.env.schema` and `.env.example`: `GCS_BUCKET`, `STORAGE_EMULATOR_HOST`, `GCS_PUBLIC_HOST`; all `S3_*` and `AWS_*` removed. The root `.env.example` loses the RustFS and `S3_PORT` lines.
  - Compose: `gcs` (fake-gcs-server, pinned tag, named volume, `-scheme http`, `-public-host localhost:4443`, `127.0.0.1:4443`) and a one-shot `gcs-init` that creates the bucket with one `curl` to the fake-gcs-server JSON API, the same pattern as `rustfs-init`. The bucket CORS allows `PUT`, `GET`, `Content-Type`, and `x-goog-content-length-range` from `http://localhost:3000` and `http://localhost:8080`. `app` waits for `gcs-init`. `rustfs` and `rustfs-init` removed. `deps:up` runs `db gcs gcs-init`.
  - `apps/api/.golangci.yml`: the depguard rule `claim-not-s3` becomes `claim-not-gcs` and denies `cloud.google.com/go/storage` in `internal/claim`.
  - Web: no code change. `uploadHeaders` is already in `openapi.yaml`, and `claim-form.tsx` already sends it as given. Only the test fixtures for `uploadHeaders` add `x-goog-content-length-range`.
  - `README.md` and `apps/api/README.md`: fake-gcs-server in place of RustFS, the three GCS variables in place of `S3_*` and `AWS_*`, keyless signing, and `fakestorage` for tests. They change here, not in PR 1, so they never describe GCS before the code does.

### Out of scope

- The production bucket, IAM, and deploy wiring (F-11/05).
- Data migration from S3, a dual store, or GCS HMAC keys.
- Sweep scheduling and any user-facing change.

## Implementation notes

- **First check, before any code change:** run fake-gcs-server as compose will, sign a `PUT` URL with the dummy signer, and from a browser on `http://localhost:3000` and `http://localhost:8080` send the CORS preflight and the `PUT` with both signed headers. If the preflight or the `PUT` fails, stop and report. Do not work around it.
- Branch from `sprint-3` as `docs/<short-kebab-name>` for PR 1 and `feat/<short-kebab-name>` for PR 2. Both PR into `sprint-3` with a squash merge. PR 2 starts after PR 1 merges.
- `internal/storage` stays the only package that imports the GCS client.
- fake-gcs-server checks neither signatures nor the length range. Tests check the issued URL, headers, and expiry, then write the object directly.

## Dependencies and risks

- Dependencies: F-11/02 (#125) and F-11/03 (#126), both merged in #129. Nothing open blocks this ticket.
- Risks: fake-gcs-server may not serve CORS for a browser `PUT` to a signed URL. The first check finds out before any other work. The dummy signer hides signing bugs locally; F-11/05 proves real signing on the deployed bucket.
- Rollback or follow-up plan: revert PR 2. Nothing in production stores Receipt Files yet.

## Acceptance criteria

From the F-11 contract v0.4, the ACs re-run in F-11/04. The contract text is the full criterion.

- [ ] The first check passes: fake-gcs-server answers the CORS preflight and accepts a browser `PUT` to a signed URL.
- [ ] F11-AC-01: `deps:up` and `docker compose up --build` start fake-gcs-server with the bucket ready, and `app` starts only after `gcs-init`.
- [ ] F11-AC-03: the create response's `uploadHeaders` holds `Content-Type` and `x-goog-content-length-range: 0,<declared size>`, and the URL signs both.
- [ ] F11-AC-08: download is a 302 to a signed GET with the declared type and name.
- [ ] F11-AC-12: on the seeded compose stack, a requester attaches a PNG and a PDF, submits, and the assigned reviewer opens both.
- [ ] F11-AC-13: only the three GCS variables, none sensitive; no `S3_*` or `AWS_*` left; no key in Git.
- [ ] The depguard rule `claim-not-gcs` is in place and `claim-not-s3` is gone.
- [ ] `go.mod` has no `aws-sdk-go-v2` or `gofakes3`. Go coverage is 100%, and `bun run vuln` passes.
- [ ] Product DoD (`docs/sprints/sprint-3/definition-of-done.md`) is met, with evidence linked in the PR.

## Validation

- `bun run format`, `bun run lint:fix`, `bun run test:coverage`, and `bun run vuln` in `apps/api`; `bun run check` at the root.
- F11-TEST-01 and F11-TEST-12 re-run by hand, F11-TEST-15 re-run on the compose stack, each recorded with the commit ID.
- F11-TEST-03 and F11-TEST-08 re-run and pass against `fakestorage`, with the rest of the F-11 Go tests.

## Related work

- Contract: `docs/sprints/sprint-3/F-11-receipt-files.md` v0.4
- ADR-0002: `docs/adr/0002-receipt-files-in-gcs-with-signed-urls.md`
- F-11/02 #125, F-11/03 #126, merged in #129
- F-11/05 #127
