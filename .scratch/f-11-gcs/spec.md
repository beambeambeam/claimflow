# F-11 Receipt Files on Cloud Storage – Spec

Changes the storage of F-11 Receipt Files (contract `docs/sprints/sprint-3/F-11-receipt-files.md`, now v0.4). Decisions: `docs/adr/0002-receipt-files-in-gcs-with-signed-urls.md`. Vocabulary: `GLOSSARY.md` (**Receipt File**). No domain term changes.

## Problem Statement

F-11 stores Receipt Files in an AWS S3 bucket, with RustFS locally. The app runs on Cloud Run, so production would need a second cloud only for files. Reaching that bucket from Cloud Run needs a long-lived IAM access key kept in Secret Manager, which the team must create, store, and rotate. Production holds no Receipt File yet, so the choice can still change at no data cost.

## Solution

Receipt Files move to a Google Cloud Storage (GCS) bucket in `asia-southeast1`, next to Cloud Run. The API uses the native `cloud.google.com/go/storage` client and issues V4 signed URLs. On Cloud Run the runtime service account signs them through the IAM `signBlob` call, so there is no storage key and no storage secret. Production sets only `GCS_BUCKET`.

Locally, fake-gcs-server replaces RustFS in the compose stack, and Go tests use its in-process `fakestorage` package. When `STORAGE_EMULATOR_HOST` is set, the API signs with a fixed dummy signer, because fake-gcs-server does not check signatures. That is the only difference between local and production.

The upload URL also signs `x-goog-content-length-range: 0,<size>`, so the bucket rejects a body larger than the declared size. The create response already returns `uploadHeaders`, and the web already sends them as given, so the web code does not change.

Everything a user sees stays the same: the two-call upload, the 302 download with the declared type and name, the 5-minute expiry, and the two-way sweep.

## User Stories

1. As an operator, I want Receipt Files in the same cloud as Cloud Run, so that I manage one account, one bill, and one set of permissions.
2. As an operator, I want no storage key at all, so that there is nothing to create, store in Secret Manager, rotate, or leak.
3. As an operator, I want the runtime service account to sign upload and download URLs itself, so that the deployed app works with no extra credential.
4. As an operator, I want the runtime service account to reach only the receipt bucket, so that a bug cannot touch other storage in the project.
5. As an operator, I want `deploy/setup.sh` to create the bucket, its CORS, and the IAM bindings, so that one script still sets up the whole project.
6. As an operator, I want a second run of `deploy/setup.sh` to change nothing, so that I can re-run it safely.
7. As an operator, I want `DRY_RUN=1 deploy/setup.sh` to print the bucket and IAM steps without running them, so that I can review them first.
8. As an operator, I want the bucket private, with uniform bucket-level access and public access prevention, so that no object is ever public by mistake.
9. As an operator, I want the bucket in `asia-southeast1`, so that files sit near the app and its users.
10. As an operator, I want the deploy to pass only `GCS_BUCKET` for storage, so that the service and the migrate job have the same simple config.
11. As an operator, I want `/ready` to fail when the bucket is missing or not reachable, so that a broken deploy fails its smoke test.
12. As an operator, I want readiness to work with object-level rights only, so that the service account needs no bucket admin role.
13. As an operator, I want to roll back by redeploying the previous image, so that a bad release is easy to undo.
14. As a developer, I want `bun run deps:up` to start fake-gcs-server and create the bucket, so that the local stack works from a fresh clone with no cloud account.
15. As a developer, I want the browser on my machine to upload to and download from fake-gcs-server, so that I can test Receipt Files end to end locally.
16. As a developer, I want the same code path to sign URLs locally and in production, with only the signer swapped, so that local runs catch real bugs.
17. As a developer, I want no storage key in any `.env` file, so that there is no secret to copy or to commit by mistake.
18. As a developer, I want Go tests to use an in-process fake GCS server, so that they need no Docker container for storage and stay fast.
19. As a developer, I want the storage package to stay the only place that imports the cloud client, with a lint rule that enforces it, so that a later change of store touches one package.
20. As a developer, I want the old AWS SDK and S3 test server removed from the module, so that the dependency list and the vulnerability scan stay small.
21. As a developer, I want the switch to keep 100% Go test coverage, so that the coverage gate keeps working.
22. As a developer, I want an early, explicit check that fake-gcs-server answers CORS and accepts a browser `PUT` to a signed URL, so that the team stops before building on a local store that cannot work.
23. As a requester, I want to attach Receipt Files exactly as before, so that the storage change does not affect me.
24. As a requester, I want the upload to show progress and to be cancellable as before, so that nothing I rely on breaks.
25. As a requester, I want a file larger than I declared to be rejected by the bucket itself, so that a broken or tampered upload cannot store more than the limit.
26. As a reviewer or Finance Officer, I want to open a Receipt File in a new tab with its type and name as before, so that the storage change does not affect me.
27. As a requester, I want my Receipt Files on Drafts and Returned claims to behave as before, so that add, remove, and delete still work.
28. As an operator, I want the sweep to keep deleting unlinked Receipt Files and objects with no row, so that the bucket does not grow with orphans.
29. As a grader, I want the ADR to record why the team left S3 and which options it rejected, so that the change is a documented decision, not drift.
30. As a grader, I want the contract, SDS, plan, and traceability matrix to show the storage change and which tests are re-run, so that the evidence chain stays complete.
31. As a grader, I want the deployed app checked by hand with a recorded commit ID, so that the production claim is backed by evidence.

## Implementation Decisions

- **Client.** The native GCS client replaces the AWS SDK. The storage adapter keeps its role and its narrow interface to the claim module: ping, sign an upload, sign a download, read attributes, read the first bytes, list, and delete.
- **Signing returns headers.** Signing an upload returns the URL and the headers the browser must send: `Content-Type` and `x-goog-content-length-range: 0,<size>`. The receipt module returns those headers as `uploadHeaders`. The API contract field already exists and the web already sends it as given, so the web code does not change; only its test fixtures add the length-range header. The bucket CORS, local and production, must allow both request headers.
- **Size limit.** The range uses the declared `size` as its upper bound. Create already caps `size` at 10 MB, so the declared size is the stricter bound. Complete still checks the stored size against the declared size.
- **Keyless signing.** In production the client uses Application Default Credentials and signs through IAM `signBlob`. The runtime service account gets `roles/storage.objectUser` on the bucket only, and `roles/iam.serviceAccountTokenCreator` on itself. The IAM Credentials API is already enabled by `deploy/setup.sh`.
- **Local signing.** When `STORAGE_EMULATOR_HOST` is set, the adapter signs with a fixed dummy key, uses path-style URLs over HTTP, and names `GCS_PUBLIC_HOST` (default: the emulator host) in the URL.
- **Lint boundary.** The depguard rule `claim-not-s3` becomes `claim-not-gcs` and denies `cloud.google.com/go/storage` in the claim module.
- **Readiness.** Ping lists at most one object under the receipt prefix. Reading bucket metadata needs a role that `objectUser` does not grant.
- **Config.** `GCS_BUCKET` is required. `STORAGE_EMULATOR_HOST` and `GCS_PUBLIC_HOST` are local only. No storage variable is sensitive. All `S3_*` and `AWS_*` variables go.
- **Local stack.** Compose runs fake-gcs-server at a pinned tag with a named volume, the filesystem backend, HTTP, and `-public-host localhost:4443`, bound to `127.0.0.1:4443`. A one-shot `gcs-init` service creates the bucket with one `curl` to the fake-gcs-server JSON API, the same pattern as `rustfs-init`, and the app waits for it. RustFS and its init service go.
- **Production bucket.** A new step 9 in `deploy/setup.sh`, right after secret access, creates `cpe334-claimflow-receipts` (`<project-id>-receipts`) in `asia-southeast1` with uniform bucket-level access, public access prevention, versioning off, and soft delete off (`--soft-delete-duration=0`), and grants the runtime service account its two roles. The old steps 9 to 11 (image, migrate job, service) become 10 to 12. A new step 13 reads the service URL with `gcloud run services describe` and sets CORS for it (`PUT`, `GET`, `Content-Type`, `x-goog-content-length-range`). The IAM Credentials API is already enabled in step 1, so F-11/05 only checks it. The deploy passes `GCS_BUCKET` to the service and the migrate job.
- **Unchanged.** The two-call upload, the 302 download with `response-content-type` and `response-content-disposition`, the 5-minute expiry, the object key layout, the database schema, and the two-way sweep do not change.
- **Delivery.** F-11/04 ships in two PRs: the docs PR (ADR, contract v0.4, SDS, features, plan, traceability) first, then the code PR, which also updates `README.md` and `apps/api/README.md` so they never describe GCS before the code does. F-11/05 (the rewritten #127) does the production bucket and deploy after F-11/04.

## Testing Decisions

- A good test checks behaviour through the HTTP API, not the adapter's internals. Tests drive the router with a real PostgreSQL from `pgtest` and the real storage adapter against `fakestorage`.
- fake-gcs-server checks neither signatures nor the length range. Tests check the issued URL, signed headers, and expiry, then write the object directly in place of the browser `PUT`. Prior art: the current F-11 receipt tests, which do the same against the S3 fake.
- The first check of F-11/04, before any code change, proves that fake-gcs-server answers the CORS preflight from `http://localhost:3000` and `http://localhost:8080` and accepts a browser `PUT` to a signed URL with both signed headers. If it fails, stop and report.
- F-11/04 re-runs F11-AC-01, 03, 08, 12, and 13: F11-TEST-01 (compose and CORS), F11-TEST-03 (create), F11-TEST-08 (download), F11-TEST-12 (env and secret scan), and F11-TEST-15 (browser E2E on the compose stack).
- F11-TEST-03 checks that `uploadHeaders` carries `x-goog-content-length-range`. F11-TEST-08 checks a signed GET with `X-Goog-Expires=300`.
- Only the deployed bucket proves the signature and the range. F11-TEST-25 replays a fresh upload URL with a body 1 byte larger than declared and expects a 4xx from the bucket. This check is production-only, because fake-gcs-server does not enforce the length range.
- Go coverage stays at 100%, and `bun run vuln` passes after the AWS modules are removed.

## Out of Scope

- Moving data from S3. Production holds no Receipt File.
- Running S3 and GCS side by side, or a fallback to S3.
- GCS HMAC keys and the S3-compatible XML API.
- Scheduling the sweep. It stays a manual run.
- Any user-facing change to Receipt Files.
- A storage server in the production image.

## Further Notes

- GCS turns on a 7-day soft delete for new buckets by default. The bucket turns it off, so a deleted Receipt File is gone at once and not billed.
- Bucket names are global, so the name carries the project ID: `cpe334-claimflow-receipts`.
- CORS needs the Cloud Run URL, which `deploy/setup.sh` knows only after it deploys the service, so CORS is its last step (13). The bucket and bindings come first (step 9), because readiness lists the bucket.
- Whether fake-gcs-server serves CORS for a browser `PUT` is not yet proven. F-11/04 checks it first.
