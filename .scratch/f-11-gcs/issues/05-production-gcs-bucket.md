# F-11/05: Production GCS bucket and deploy wiring

## Objective

The deployed app stores Receipt Files in the private GCS bucket `cpe334-claimflow-receipts` in `asia-southeast1`. `deploy/setup.sh` creates the bucket and grants the runtime service account access. The service account signs URLs itself, so there is no IAM user, no key, and no storage secret. The production image has no storage server.

## Context

F-11 ticket 5. This was #127 "F-11/04: Production S3 bucket and deploy wiring", renumbered and rewritten when Receipt File storage moved to GCS (ADR-0002, contract v0.4). F-11/04 switches the code and the local stack. Production runs on Cloud Run (Lab 5, `deploy/setup.sh`, the Deploy demo workflow).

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
    class T5 current
```

## Scope

### In scope

- `deploy/setup.sh` creates or reuses, with `DRY_RUN=1` support:
  - **New step 9**, right after step 8 (secret access):
    - the bucket `cpe334-claimflow-receipts` (`<project-id>-receipts`) in `asia-southeast1`, with uniform bucket-level access, public access prevention, versioning off, and soft delete off (`--soft-delete-duration=0`)
    - `roles/storage.objectUser` for the runtime service account on the bucket only
    - `roles/iam.serviceAccountTokenCreator` for the runtime service account on itself
  - **Steps 10 to 12**: the old steps 9 to 11 (image, migrate job, service), renumbered.
  - **New step 13**: CORS for the service URL (`PUT`, `GET`, `Content-Type`, `x-goog-content-length-range`).
- The deploy passes `GCS_BUCKET` to the service and the migrate job. `STORAGE_EMULATOR_HOST` and `GCS_PUBLIC_HOST` stay unset.
- The deployment doc gets the bucket name, the IAM bindings, and the manual `sweep` run.

### Out of scope

- An IAM user, an access key, HMAC keys, or any storage secret.
- Sweep scheduling and a storage server in the image.
- Anything the contract does not list in its AC.

## Implementation notes

- Branch from `sprint-3` as `feat/<short-kebab-name>`; PR into `sprint-3` with a squash merge.
- `iamcredentials.googleapis.com` is already enabled in step 1 of `deploy/setup.sh` for Workload Identity Federation. Only check that it stays there; add no new enable.
- Step 9 comes before the image, migrate job, and service, because readiness lists the bucket on the first deploy.
- CORS needs the Cloud Run URL, which exists only after step 12. In step 13, read it with `gcloud run services describe <service> --region asia-southeast1 --format='value(status.url)'` and set the bucket CORS for it.
- Soft delete is off, so a deleted Receipt File is gone at once and is not billed for the 7-day default.
- The smoke test already hits readiness, so a missing bucket or a missing role fails the deploy.

## Dependencies and risks

- Dependencies: Blocked by F-11/04 (switch storage to GCS). The code must speak GCS first.
- Risks: a wrong IAM binding shows up only on the deployed app; the manual check covers it.
- Rollback or follow-up plan: redeploy the previous image. The bucket and bindings can stay, because the old image ignores them.

## Acceptance criteria

From the F-11 contract v0.4, the ACs assigned to F-11/05. The contract text is the full criterion.

- [ ] F11-AC-21: `deploy/setup.sh` creates the bucket, its CORS, and the two IAM bindings. A second run changes nothing, and `DRY_RUN=1` changes nothing.
- [ ] F11-AC-22: no storage key exists. The deploy passes only `GCS_BUCKET`, the runtime service account signs through IAM, and Secret Manager holds no storage secret.
- [ ] F11-AC-23: on the deployed URL, `/ready` is 200, a requester uploads a Receipt File, and the assigned reviewer opens it. A `PUT` with a body larger than the declared size is rejected by the bucket. The commit ID is recorded. The oversize check runs only here, because fake-gcs-server does not enforce the length range.
- [ ] Product DoD (`docs/sprints/sprint-3/definition-of-done.md`) is met, with evidence linked in the PR.

## Validation

- `bun run check` at the root.
- `DRY_RUN=1 deploy/setup.sh`, then two real runs, with the output attached to the PR (F11-TEST-23).
- The service and migrate job env and the Secret Manager list read with `gcloud` (F11-TEST-24).
- The deploy workflow's smoke test passes, plus the manual check on the deployed URL (F11-TEST-25).

## Related work

- Contract: `docs/sprints/sprint-3/F-11-receipt-files.md` v0.4
- ADR-0002: `docs/adr/0002-receipt-files-in-gcs-with-signed-urls.md`
- F-11/04 (switch storage to GCS)
- Lab 5 deployment: `docs/labs/lab-05/deployment.md`, #54
