# F-11 Receipt Files – Engineering Contract

- **Feature:** F-11 Receipt Files (`docs/features.md`)
- **Sprint:** 3 · **Issues:** F-11/01 (this contract), F-11/02, F-11/03, F-11/04, F-11/05 · supersedes #61 (F-EXTRA-01)
- **Requirements:** FR-02, FR-07, FR-15, FR-16, FR-17, BR-03, BR-08, BR-10, BR-11, BR-18, NFR-02, NFR-04, NFR-06, NFR-08, NFR-10
- **Responsibilities verified here:** SR-01 (new endpoints), SR-02 (no storage key: the runtime service account signs), SR-04 (links in the claim transaction), SR-07 (fake-gcs-server in the compose stack)
- **Depends on:** F-02 (claim create and submit), F-03 (Claim Detail), F-05 (drafts and the claim editor), F-06 (`RETURNED` editing)
- **Design baseline:** `docs/system-sds.md` v0.22 §1.1 storage path; §1.4.1 `internal/storage`, `receipt.go`, `sweep.go`; §2.2 `receipt_files`; §2.5 `deps:up`, `sweep`; §3.4; §4.2 413, 415; §4.3 `/receipt-files`; §5.1 `receipt:create`; §5.2; §5.3; §7.2 Receipt Files; §8; §9; SD-17, SD-18 · ADR-0002
- **Version:** 0.7 · **Last updated:** 2026-12-06

---

## 1. Feature SDS

### 1.1 Behavior

- A requester attaches Receipt Files to any line item while the claim is new (F-11/02), a `Draft`, or `Returned` (F-11/03). A Receipt File is a JPEG, PNG, WebP, or PDF of 1 byte to 10 MB. A line item holds at most 5 (BR-18).
- The receipt reference stays required on every line item. Receipt Files are optional, so a claim with none is still valid (FR-02).
- Picking a file starts its upload at once. The browser sends the bytes straight to the GCS bucket with a signed `PUT`, then asks the API to complete the file. The API never carries file bytes (ADR-0002).
- Anyone who can see a claim opens its Receipt Files from Claim Detail (FR-16). An unattached Receipt File is visible only to its uploader.
- Once the claim is `SUBMITTED`, `PENDING_FINANCE`, `APPROVED`, `REJECTED`, or `WITHDRAWN`, its Receipt Files are fixed (BR-08, BR-18). A reviewer decides on exactly what the requester sent.
- Deleting a Draft deletes its Receipt Files (BR-10).
- An operator runs `bun run sweep` by hand to remove Receipt Files that were never attached, and stored objects without a record (FR-17).
- Locally the bucket is fake-gcs-server in the compose stack (F-11/04). In production it is a GCS bucket in `asia-southeast1` that `GCS_BUCKET` names (F-11/05).

### 1.2 Workflow

```mermaid
sequenceDiagram
    participant U as Requester
    participant W as Web (claim form)
    participant H as Handler
    participant C as claim.Service
    participant D as PostgreSQL
    participant S as GCS bucket
    U->>W: pick receipt.png for line 1
    W->>W: type and size check
    W->>H: POST /receipt-files {filename, contentType, size}
    H->>C: CreateReceiptFile(actor, in)
    C->>D: insert receipt_files (UPLOADING)
    H-->>W: 201 {id, uploadUrl, uploadHeaders, expiresAt}
    W->>S: PUT uploadUrl with uploadHeaders (XHR, progress)
    W->>H: POST /receipt-files/{id}/complete
    H->>C: CompleteReceiptFile(actor, id)
    C->>S: object attributes, then read bytes 0-511
    C->>D: state = READY
    H-->>W: 200 {data: ReceiptFile}
    U->>W: Submit
    W->>H: POST /claims {items: [{..., receiptFileIds: [id]}]}
    H->>C: Create(actor, in)
    C->>D: claim, line items, links, history in one transaction
    H-->>W: 201 {data: Claim}
```

The download path:

```mermaid
sequenceDiagram
    participant R as Reviewer
    participant W as Web (Claim Detail)
    participant H as Handler
    participant C as claim.Service
    participant S as GCS bucket
    R->>W: click receipt.png
    W->>H: GET /receipt-files/{id}/content (new tab)
    H->>C: ReceiptFileURL(actor, id)
    C->>C: Visible Claim check (403, 404)
    H-->>W: 302 Location signed GET
    W->>S: GET signed URL
    S-->>W: file, inline, stored type
```

### 1.3 Receipt File states

| State | Meaning | Next |
| --- | --- | --- |
| `UPLOADING` | Row created, signed `PUT` issued. The object may not exist yet. Cannot be attached. | `READY` on a passing complete; row and object deleted on a failing one; swept after 24 hours |
| `READY` | The object exists with the declared size and type, and its first bytes match the type. | Attached to one line item, deleted by the uploader, or swept after 24 hours while unattached |

A Receipt File is **editable** while it is unattached, or attached to a `DRAFT` or `RETURNED` claim. Only its uploader can complete, attach, detach, or delete it. Delete needs the file to be unattached. An attached file leaves its line item only through a claim edit, which checks the claim's `If-Match` (BR-13).

### 1.4 Fields

`ReceiptFileInput` (create):

| Field | Rule |
| --- | --- |
| `filename` | Required, 1–255 characters after trimming. Shown in the UI and in the download's `Content-Disposition`. It is never part of the object key. |
| `contentType` | One of `image/jpeg`, `image/png`, `image/webp`, `application/pdf`. Anything else → 415, field `contentType`, rule BR-18. |
| `size` | Integer bytes, 1 to 10,485,760. 0 → 422 `VALIDATION_FAILED`, "File is empty."; more than 10,485,760 → 413 `FILE_TOO_LARGE`. Both use field `size` and rule BR-18. |

`ReceiptUpload` (create response):

| Field | Rule |
| --- | --- |
| `id` | The Receipt File ID, UUIDv7. The object key is `receipts/<id>`. |
| `uploadUrl` | V4 signed `PUT` for the key, expiring after 5 minutes. `Content-Type` and `x-goog-content-length-range: 0,<size>` are signed, so the bucket rejects a body larger than the declared `size`. Create already caps `size` at 10 MB, so the declared size is the stricter bound. Signed for `storage.googleapis.com` in production and for `GCS_PUBLIC_HOST` locally (§1.7). |
| `uploadHeaders` | The headers the browser must send with the `PUT`, as given: `Content-Type` with the declared type and `x-goog-content-length-range` with `0,<size>`. The browser sets `Content-Length` itself. |
| `expiresAt` | RFC 3339 time when `uploadUrl` stops working. |

`ReceiptFile` (complete response and line-item output): `id`, `filename`, `contentType`, `size`.

Line items:

- `LineItemInput` gains `receiptFileIds`: optional array of UUIDs, at most 5, unique. Omitted means none.
- `LineItem` gains `receiptFiles`: required array of `ReceiptFile`, in upload order (UUIDv7 order), possibly empty.

### 1.5 Attach rules

These run inside `Create` and `Edit` in the claim's transaction (NFR-06), after the existing line-item rules. Any failure is a 422 `VALIDATION_FAILED` with field `items[i].receiptFileIds` and rule BR-18, and nothing is saved.

| Check | Message |
| --- | --- |
| Every ID exists and was uploaded by the actor | "Receipt file not found." |
| Every file is `READY` | "Receipt file has not finished uploading." |
| No file is attached to another line item, of this or any other claim | "Receipt file is already attached to another line item." |
| The line item ends with at most 5 files | "A line item can have at most 5 receipt files." |

- An edit replaces the claim's line items, so the module moves each kept Receipt File to the new line-item row.
- An edit that omits an attached ID detaches it. The detached file becomes unattached, and the sweep deletes it after 24 hours. This is how Edit Claim removes an attached file (§2.3).
- Submit and resubmit (`POST /claims/{id}/submit`) take no body, as today. They submit the files the last save attached. Those files are `READY` and cannot change while attached, so submit re-checks nothing.
- Attaching or detaching writes no history entry. Withdraw, reject, approve, and the final decisions keep the files.

### 1.6 Complete check

1. Load the row. Unknown → 404. Not the uploader → 403. Already `READY` → 200 with the same body (idempotent).
2. Read the object's attributes. No object → delete the row, 409 `CONFLICT`, "The upload did not finish. Try again."
3. The stored size must equal `size` and the stored `Content-Type` must equal `contentType`. Otherwise go to 5.
4. Read bytes 0–511 of the object, then `http.DetectContentType`. PDF needs the `%PDF-` prefix; the three image types need their own signatures. A match → `READY`, 200.
5. On a mismatch, delete the object and the row, then 415 `UNSUPPORTED_MEDIA_TYPE`, field `contentType`, rule BR-18, "This file's content does not match its type."

### 1.7 Access

| Operation | Rule | Failure |
| --- | --- | --- |
| `POST /receipt-files` | Route permission `receipt:create` (requester, reviewer) | 403 for `finance` |
| `POST /receipt-files/{id}/complete` | Uploader | 403; 404 unknown |
| `DELETE /receipt-files/{id}` | Uploader, and the file is unattached (§1.3) | 403; 404 unknown; 409 `CONFLICT` "Remove the file from the claim and save first." when attached |
| `GET /receipt-files/{id}/content` | Attached: its claim is visible to the actor (SDS §5.2). Unattached: the uploader. | 403 with no data; 404 unknown |

The download answers 302 rather than streaming the file, so the API never carries file bytes. The V4 signed `GET` expires after 5 minutes, sets `response-content-type` to the stored type, and sets `response-content-disposition` to `inline; filename="<filename>"` (RFC 6266 encoding for non-ASCII names). The bucket stays private with uniform bucket-level access and public access prevention, so a file is served from the bucket's origin, never the app's.

Locally the API signs URLs for `GCS_PUBLIC_HOST`, not `STORAGE_EMULATOR_HOST`: a signed URL names its host, and inside compose the API reaches `gcs:4443` while the browser reaches `localhost:4443`. `GCS_PUBLIC_HOST` defaults to `STORAGE_EMULATOR_HOST`. In production both are unset, and URLs are signed for `storage.googleapis.com`.

### 1.8 Failure and boundary cases

| Case | Result |
| --- | --- |
| Create `size` 0 / 1 / 10,485,760 / 10,485,761 | 422 / 201 / 201 / 413 |
| Create `contentType` `image/heic`, `image/gif`, `text/plain` | 415 |
| Create as `fin.wanida` | 403 |
| Complete before the `PUT` | 409, row deleted |
| Complete of a `.png` whose bytes are a ZIP | 415, object and row deleted |
| Complete as another member | 403 |
| Create with an `UPLOADING` ID, another member's ID, an unknown ID, or an ID on another line item | 422 BR-18 on that line item, nothing saved |
| Create with 5 files on one line item / 6 files | 201 / 422 BR-18 |
| Create with no files | 201 |
| Delete an attached file of a `DRAFT` or `SUBMITTED` claim | 409 `CONFLICT`, file unchanged |
| Edit a `SUBMITTED` claim to drop a file | 409 `INVALID_TRANSITION` BR-10 |
| Edit a `RETURNED` claim that removes one file and adds another | 200, history unchanged by the files |
| Delete a Draft with 2 files | 204, both rows and objects gone |
| `rev.somchai` opens a file of `req.anan`'s claim assigned to `rev.malee` | 403 |
| `fin.wanida` opens a file of a `SUBMITTED` claim / of a Draft | 302 / 403 |
| `req.ploy` opens `req.anan`'s unattached file | 403 |
| Object delete fails after the row is deleted | 204; the next sweep deletes the object |
| Bucket unreachable | `/ready` 503; `/health` 200 |

### 1.9 Module boundary

- Receipt File rules live in `internal/claim/receipt.go` behind the `claim.Service` methods in SDS §3.1, because visibility and editability depend on the claim (SD-18).
- `claim` defines a small `Store` interface for what it needs from the bucket. The shared `internal/storage` package implements it with the native `cloud.google.com/go/storage` client. `claim` never imports the GCS client; the depguard rule `claim-not-gcs` (F-11/04, replacing `claim-not-s3`) denies `cloud.google.com/go/storage` in `internal/claim`. Signing an upload returns the URL and the headers to send, so `uploadHeaders` comes from `internal/storage`.
- `system` readiness calls the same adapter's `Ping` inside the existing readiness timeout. `Ping` lists at most one object under `receipts/`, because `roles/storage.objectUser` cannot read bucket metadata (`storage.buckets.get`).
- In production the client uses the runtime service account through Application Default Credentials. It signs V4 URLs through the IAM `signBlob` call as that account, so there is no key and no secret.
- When `STORAGE_EMULATOR_HOST` is set, the client talks to fake-gcs-server and signs with a fixed dummy signer, path-style over HTTP for `GCS_PUBLIC_HOST`. fake-gcs-server does not check signatures. This is the only difference between local and production.

### 1.10 Sweep (F-11/03)

- `bun run sweep` in `apps/api` runs the `sweep` subcommand of the one binary, next to `migrate` and `seed`, so it runs against the deployed database and bucket in the same way.
- It deletes, in order:
  1. Receipt Files unattached and older than 24 hours: row, then object.
  2. Objects under `receipts/` with no row, if the object is older than 24 hours (so an upload in flight is not removed).
  3. Unattached rows whose object is missing, if they are `READY`, or `UPLOADING` and older than 24 hours.
- It never deletes an attached row, because a submitted claim's files are fixed (§1.1). An attached row whose object is missing is counted and printed with its claim number for the operator.
- It prints the count of each kind and exits 0. A second run deletes nothing. It is not scheduled.

### 1.11 Infrastructure

**Local (F-11/02, storage switched in F-11/04):**

- Compose runs `gcs` (`fsouza/fake-gcs-server` at a pinned tag, named volume, filesystem backend, `-scheme http`, `-public-host localhost:4443`, port `127.0.0.1:4443`) and a one-shot `gcs-init` that creates the bucket if missing. `app` waits for `gcs-init` to finish.
- The browser reaches the bucket on `localhost:4443`, and `-public-host` makes fake-gcs-server accept signed URLs for that host. fake-gcs-server must answer the browser's CORS preflight and `PUT` from `http://localhost:3000` and `http://localhost:8080` (`PUT`, `GET`, the two signed headers). F-11/04 proves this before any other change.
- `bun run deps:up` starts `db`, `gcs`, and `gcs-init`. `db:up` is gone, with no alias. Submitted lab and sprint reports (`docs/labs/`, `docs/reports/`) keep `db:up` as recorded.
- fake-gcs-server needs no credentials, so the root `.env` has no storage keys.

**Production (F-11/05):**

- `deploy/setup.sh` (idempotent, `DRY_RUN=1` prints the plan only) creates or reuses, in this order:
  - **Step 9**, right after secret access (step 8): the bucket in `asia-southeast1`, the Cloud Run region, with uniform bucket-level access, public access prevention, versioning off, and soft delete off (`--soft-delete-duration=0`), so a deleted Receipt File is gone at once; `roles/storage.objectUser` for the runtime service account on this bucket only; and `roles/iam.serviceAccountTokenCreator` for the runtime service account on itself, so it can sign. The IAM Credentials API is already enabled in step 1.
  - The old steps 9 to 11 (image, migrate job, service) become steps 10 to 12, so the bucket and its bindings exist before readiness first checks them.
  - **Step 13**: CORS for the service URL, read with `gcloud run services describe`: methods `PUT` and `GET`, headers `Content-Type` and `x-goog-content-length-range`.
- The deploy passes `GCS_BUCKET` to the Cloud Run service and the migrate job. It sets no storage secret.
- The production image contains no storage server.

## 2. UI spec

### 2.1 Receipt File picker (New Claim and Edit Claim, each line-item row)

The picker lives in `features/claims`.

| Element | Behavior |
| --- | --- |
| **Add receipt file** | A file button and drop zone with `accept="image/jpeg,image/png,image/webp,application/pdf"`. On a phone the camera is offered. Hidden once the line item has 5 files. |
| Client checks | Before any request: a wrong type shows "File must be a JPEG, PNG, WebP, or PDF."; an empty or too-large file shows "File must be 10 MB or smaller and not empty."; a sixth file shows "A line item can have at most 5 receipt files." |
| File row | The filename, its size (`2.4 MB`), and a progress bar while uploading. **Cancel** aborts a running upload. **Remove** deletes a file uploaded in this form (`DELETE /receipt-files/{id}`). On an attached file it only drops the file from the form (§2.3). |
| Server error | A 413, 415, or 409 from create or complete shows its message under the file row, and the row offers **Remove**. |
| Submit | Only `READY` IDs go into `receiptFileIds`. **Submit** and **Save draft** are disabled while any file is uploading. |
| Rule error | After a 422, uploaded files stay on the form, and a BR-18 error shows under the line item's picker. |

The upload uses `XMLHttpRequest`, because `fetch` reports no upload progress. Type and size checks in the browser are for fast feedback only; the server checks again.

### 2.2 Claim Detail

| Element | Behavior |
| --- | --- |
| Line item | Under each line item, a list of its Receipt Files: an icon for image or PDF, the filename, and the size. Nothing shows when it has none. |
| Open | Each filename is a link to `/api/v1/receipt-files/{id}/content` with `target="_blank"` and `rel="noopener"`. |

### 2.3 Edit Claim (F-11/03)

The picker of §2.1 shows the line item's attached files as finished rows. **Remove** on an attached file drops it from the form only. **Save changes** detaches it under the claim's `If-Match` (BR-13), and the sweep deletes it after 24 hours. Leaving without saving keeps the file attached. **Remove** on a file added in this edit deletes it at once. Adding files works as on New Claim.

## 3. API spec

| Method | Path | Request | Success | Errors | Auth |
| --- | --- | --- | --- | --- | --- |
| POST | `/receipt-files` | `ReceiptFileInput` | 201 `{ "data": ReceiptUpload }` | 400, 401, 403, 413, 415, 422 | session; `receipt:create` |
| POST | `/receipt-files/{id}/complete` | – | 200 `{ "data": ReceiptFile }` | 401, 403, 404, 409, 415 | session; uploader |
| DELETE | `/receipt-files/{id}` | – | 204 | 401, 403, 404, 409 | session; uploader |
| GET | `/receipt-files/{id}/content` | – | 302, `Location` signed `GET` | 401, 403, 404 | session; policy |
| POST, PUT | `/claims`, `/claims/{id}` | `items[].receiptFileIds` | as before; `items[].receiptFiles` in the claim | adds 422 BR-18 | as before |
| GET | `/claims/{id}` | – | `items[].receiptFiles` | as before | as before |
| GET | `/ready` | – | 200 when the database and the bucket answer | 503 | none |

Operation IDs `createReceiptFile`, `completeReceiptFile`, `deleteReceiptFile`, `getReceiptFileContent`, tag `receipt-files`. New schemas: `ReceiptFileInput`, `ReceiptUpload`, `ReceiptFile`, and their envelopes. `ProblemCode` gains `FILE_TOO_LARGE` and `UNSUPPORTED_MEDIA_TYPE`.

`apps/api/routes.go` maps `createReceiptFile` to `receipt:create` in `operationPermissions`. The other three are session-only at the route; the claim module checks the rest.

## 4. Data spec

- **Migration (F-11/02):** `receipt_files` as SDS §2.2, with the enum `receipt_file_state` (`UPLOADING`, `READY`), the CHECKs, and the indexes.
- **Queries (sqlc, `internal/claim/queries.sql`):** insert, get by ID, mark ready, delete, list by line items of a claim, attach to a line item, detach the line items of a claim, list unattached older than a time, list all keys for the sweep.
- **Config (`apps/api/.env.schema`, `.env.example`):** `GCS_BUCKET` (required), `STORAGE_EMULATOR_HOST` (local only, read by the GCS client), and `GCS_PUBLIC_HOST` (local only, defaults to `STORAGE_EMULATOR_HOST`). None is sensitive. Production sets only `GCS_BUCKET` (F-11/04 replaces the `S3_*` and `AWS_*` variables of F-11/02).
- **Seed:** creates no Receipt Files.

## 5. Acceptance criteria

| ID | Requirement | Ticket | Acceptance criterion |
| --- | --- | --- | --- |
| F11-AC-01 | NFR-10 | F-11/02; re-run in F-11/04 | `bun run deps:up` and `docker compose up --build` start fake-gcs-server with the bucket ready and its CORS answering, and `app` starts only after `gcs-init`. `db:up` no longer exists. |
| F11-AC-02 | NFR-10 | F-11/02 | `/ready` returns 503 when the bucket cannot be reached and 200 when both the database and the bucket answer. `/health` does not check the bucket. |
| F11-AC-03 | FR-15, BR-18, NFR-08 | F-11/02; re-run in F-11/04 | Create rejects a type outside the four with 415, an empty file with 422, and a file over 10 MB with 413, each with a field message. Otherwise it returns a signed `PUT` for `receipts/<uuidv7>` with `Content-Type` and `x-goog-content-length-range: 0,<size>` signed and returned in `uploadHeaders`, and a 5-minute expiry. `fin.wanida` gets 403. |
| F11-AC-04 | FR-15, BR-18 | F-11/02 | Complete marks the file `READY` only when the stored size, type, and first bytes match. A missing object gives 409, and a mismatch gives 415; both delete the object and the row. Only the uploader can complete. |
| F11-AC-05 | FR-02, FR-15, BR-18, NFR-06, NFR-08 | F-11/02 | `POST /claims` attaches `READY` Receipt Files per line item in the claim's transaction. Each §1.5 failure gives a 422 BR-18 field error on that line item, and nothing is saved. A line item with no files is valid, and the receipt reference is still required. |
| F11-AC-06 | FR-16 | F-11/02 | `GET /claims/{id}` returns `receiptFiles` on each line item. |
| F11-AC-07 | FR-15 | F-11/02 | The uploader deletes an unattached Receipt File: 204, and the row and object are gone. Another member gets 403; an unknown ID gets 404. |
| F11-AC-08 | FR-16 | F-11/02; re-run in F-11/04 | The download answers 302 to a signed `GET` that expires after 5 minutes, with the stored type and `inline` with the original filename. |
| F11-AC-09 | FR-16, NFR-02 | F-11/02 | Download access follows §1.7 for the requester, the assigned reviewer, an unrelated reviewer, and the Finance Officer, on attached and unattached files. A 403 has no file data. The route inventory covers the four operations. |
| F11-AC-10 | FR-15, NFR-08 | F-11/02 | New Claim has the §2.1 picker: client checks, progress, cancel, remove, only `READY` IDs in the body, submit disabled while uploading, and files kept after a 422. |
| F11-AC-11 | FR-16 | F-11/02 | Claim Detail lists each line item's Receipt Files, and each opens the download endpoint in a new tab. |
| F11-AC-12 | FR-15, FR-16 | F-11/02; re-run in F-11/04 | On the seeded compose stack, a requester attaches a PNG and a PDF, submits, and the assigned reviewer opens both through the real signed URLs and the bucket's CORS. |
| F11-AC-13 | NFR-04 | F-11/02; re-run in F-11/04 | `GCS_BUCKET`, `STORAGE_EMULATOR_HOST`, and `GCS_PUBLIC_HOST` are in `.env.schema` and `.env.example`, no `S3_*` or `AWS_*` variable is left, no storage variable is a key, and no real key is in Git. |
| F11-AC-14 | FR-15, BR-08, BR-18, NFR-06 | F-11/03 | Save-draft and edit attach and detach Receipt Files with the §1.5 rules, on `DRAFT` and `RETURNED` claims. Kept files move to the new line-item rows. Submit and resubmit take no body and keep the attached files. |
| F11-AC-15 | BR-03, BR-08, BR-18 | F-11/03 | Detaching a Receipt File of a `SUBMITTED`, `PENDING_FINANCE`, `APPROVED`, `REJECTED`, or `WITHDRAWN` claim through an edit gives 409 `INVALID_TRANSITION` BR-10. Deleting any attached Receipt File gives 409 `CONFLICT`. Nothing changes. |
| F11-AC-16 | BR-10 | F-11/03 | Deleting a Draft deletes its Receipt Files: the rows in the transaction and the objects after the commit. |
| F11-AC-17 | NFR-02 | F-11/03 | A Draft's Receipt Files can be opened only by its requester. |
| F11-AC-18 | BR-11, FR-07 | F-11/03 | Attaching or removing Receipt Files writes no history entry. Withdraw, reject, approve, and the final decisions keep the files. |
| F11-AC-19 | FR-15, NFR-08 | F-11/03 | Edit Claim shows the attached files and lets the requester add or remove them on a Draft or `Returned` claim (§2.3). |
| F11-AC-20 | FR-17 | F-11/03 | `sweep` deletes the three §1.10 kinds and prints their counts. It keeps and reports an attached row whose object is missing. A second run deletes nothing, and a file still uploading is kept. |
| F11-AC-21 | NFR-10 | F-11/05 | `deploy/setup.sh` creates the §1.11 bucket, its CORS, and the two IAM bindings, and applies the bucket settings on every run. A second run creates no resource and leaves the bucket settings, CORS, and IAM bindings as they were, and `DRY_RUN=1` changes nothing. |
| F11-AC-22 | NFR-04 | F-11/05 | No storage key exists: the deploy passes only `GCS_BUCKET` to the service and the migrate job, the runtime service account signs through IAM, and Secret Manager holds no storage secret. |
| F11-AC-23 | FR-15, FR-16, NFR-10 | F-11/05 | On the deployed URL, `/ready` is 200, a requester uploads a Receipt File, and the assigned reviewer opens it. A `PUT` to an upload URL with a body larger than the declared size is rejected by the bucket. Only production can check this, because fake-gcs-server does not enforce the length range. |

## 6. Software Test Specification

Go tests use the real `internal/storage` adapter against an in-process fake-gcs-server (its `fakestorage` package) with a real PostgreSQL from `pgtest`. fake-gcs-server does not check signatures or the length range, so tests check the issued URL, headers, and expiry, then write the object directly in place of the browser's `PUT`. CI has no Playwright job (#96), so the browser `PUT` and CORS path is proven only by F11-TEST-15, run locally before release. The signature and the length range are proven only on the deployed bucket, by F11-TEST-25.

| Test | AC | Ticket | Level | Precondition / input | Action | Expected result |
| --- | --- | --- | --- | --- | --- | --- |
| F11-TEST-01 | F11-AC-01 | F-11/02; re-run in F-11/04 | Manual | Fresh clone, no volumes | `bun run deps:up`; `docker compose up --build`; list the bucket on fake-gcs-server; send a `PUT` preflight from `http://localhost:8080` | Both start; the bucket exists; the preflight allows `PUT` and the two signed headers; `app` starts after `gcs-init` |
| F11-TEST-02 | F11-AC-02 | F-11/02 | Integration | Router with `fakestorage`; then with the server stopped | `GET /ready`; `GET /health` | 200; then 503 for `/ready` and 200 for `/health` |
| F11-TEST-03 | F11-AC-03 | F-11/02; re-run in F-11/04 | Integration | Seed users | Create as `req.anan` with sizes 0, 1, 10,485,760, 10,485,761 and types `image/png`, `application/pdf`, `image/heic`, `text/plain`; as `fin.wanida` | 422, 201, 201, 413; 201, 201, 415, 415 with field messages; key `receipts/<id>`, signed `content-type` and `x-goog-content-length-range` (`0,<size>`) also in `uploadHeaders`, expiry 5 min; 403 |
| F11-TEST-04 | F11-AC-04 | F-11/02 | Integration | Created files; objects written directly | Complete with a matching PNG; with no object; with a wrong size; with ZIP bytes as `image/png`; as `req.ploy`; twice | 200 `READY`; 409; 415; 415, each with row and object gone; 403; second call 200 |
| F11-TEST-05 | F11-AC-05 | F-11/02 | Integration | `READY` files of `req.anan`, one `UPLOADING`, one of `req.ploy`, one attached | `POST /claims` with each bad ID; with 5 and 6 on one line item; with none; with a missing receipt reference | 422 BR-18 at `items[i].receiptFileIds` and no claim, line item, or link saved; 201 and 422; 201; 400 `BAD_REQUEST`, the F-02 schema check |
| F11-TEST-06 | F11-AC-06 | F-11/02 | Integration | Claim with 2 files on line 1 | `GET /claims/{id}` | `items[0].receiptFiles` has both in upload order; `items[1].receiptFiles` is `[]` |
| F11-TEST-07 | F11-AC-07 | F-11/02 | Integration | Unattached `READY` file of `req.anan` | `DELETE` as `req.ploy`; as `req.anan`; again | 403; 204 and the object is gone; 404 |
| F11-TEST-08 | F11-AC-08 | F-11/02; re-run in F-11/04 | Integration | Attached PDF named `ใบเสร็จ.pdf` | `GET /receipt-files/{id}/content` as `req.anan` | 302; `Location` has `X-Goog-Expires=300`, `response-content-type=application/pdf`, and an `inline` disposition with the encoded filename |
| F11-TEST-09 | F11-AC-09 | F-11/02 | Integration | `req.anan`'s `SUBMITTED` claim assigned to `rev.malee` with a file; an unattached file of `req.anan` | Download as `req.anan`, `rev.malee`, `rev.somchai`, `fin.wanida`, `req.ploy`; the unattached file as `req.ploy`; an unknown ID; no session on each operation | 302, 302, 403, 302, 403; 403; 404; 401 from the route inventory |
| F11-TEST-10 | F11-AC-10 | F-11/02 | Component | MSW for the API; a mocked `XMLHttpRequest` | Pick a `.gif`, a 0-byte file, and an 11 MB file; pick a PNG and advance progress; cancel one; remove one; submit; answer 422 | The three client messages and no request; progress bar; abort called; `DELETE` sent; body has only `READY` IDs; submit disabled while uploading; files kept after the 422 with the BR-18 message |
| F11-TEST-11 | F11-AC-11 | F-11/02 | Component | MSW claim with files on line 1 | Render Claim Detail | Filenames and sizes under line 1; links to the content endpoint with `target="_blank"`; nothing under line 2 |
| F11-TEST-12 | F11-AC-13 | F-11/02; re-run in F-11/04 | Manual | `apps/api` | Read `.env.schema` and `.env.example`; run the repository secret scan | The three `GCS_BUCKET`, `STORAGE_EMULATOR_HOST`, and `GCS_PUBLIC_HOST` variables, none `@sensitive`; no `S3_*` or `AWS_*` left; no real key found |
| F11-TEST-13 | F11-AC-03, F11-AC-04 | F-11/02 | Unit | Table of byte prefixes | Content sniffing for the four types | JPEG, PNG, WebP, and PDF match their own type only; ZIP, HTML, and empty input match none |
| F11-TEST-14 | F11-AC-09 | F-11/02 | Unit | `apps/api/internal/auth` | `roles` and the route inventory | `receipt:create` for `requester` and `reviewer` only; the four operations are in the inventory |
| F11-TEST-15 | F11-AC-12 | F-11/02; re-run in F-11/04 | E2E | Seeded compose stack with fake-gcs-server | `apps/web/e2e/f11-receipt-files.spec.ts`: `req.anan` attaches a PNG and a PDF, submits; `rev.malee` opens both | Both upload with progress; both open in a new tab with the right type |
| F11-TEST-16 | F11-AC-14 | F-11/03 | Integration | `req.anan`'s Draft and `RETURNED` claims with files | Save a draft with files; edit adding one and dropping one; submit; resubmit; each §1.5 failure on edit | Links follow the body, kept files on the new line-item rows; submit and resubmit keep them; 422 BR-18 and nothing saved on each failure |
| F11-TEST-17 | F11-AC-15 | F-11/03 | Integration | One claim with a file in each frozen status; a Draft with a file | `DELETE` each file; `PUT` each frozen claim without its file | `DELETE`: 409 `CONFLICT` on every claim; `PUT`: 409 `INVALID_TRANSITION` BR-10; files and links unchanged |
| F11-TEST-18 | F11-AC-16 | F-11/03 | Integration | Draft with 2 files; then the object delete forced to fail | `DELETE /claims/{id}` | 204; rows and objects gone; on the forced failure, rows gone and the objects left for the sweep |
| F11-TEST-19 | F11-AC-17 | F-11/03 | Integration | `req.anan`'s Draft with a file | Download as `req.anan`, `rev.malee`, `fin.wanida` | 302, 403, 403 |
| F11-TEST-20 | F11-AC-18 | F-11/03 | Integration | `RETURNED` claim with files | Edit adding and removing files; withdraw; on other claims approve, reject, final approve | History has no entry for the edit's files; files kept on every decided claim |
| F11-TEST-21 | F11-AC-19 | F-11/03 | Component | MSW Draft with 2 files | Render Edit Claim; remove one; add one and remove it; add another; save | Two finished rows; no `DELETE` for the attached file; `DELETE` at once for the added-and-removed file; body has the kept and the last new ID |
| F11-TEST-22 | F11-AC-20 | F-11/03 | Integration | Fixed clock; unattached files 25 h and 1 h old; an object with no row 25 h old and one 1 h old; an unattached `READY` row with no object; a `READY` row attached to a `SUBMITTED` claim with no object; an `UPLOADING` row 1 h old with no object | Run `sweep` twice | First run deletes the 25 h file, the 25 h object, and the unattached `READY` row, prints 1, 1, 1, and reports the attached row with its claim number; the attached row and the rest kept; second run prints 0, 0, 0 and reports the attached row again |
| F11-TEST-23 | F11-AC-21 | F-11/05 | Manual | GCP project, `gcloud` | `DRY_RUN=1 deploy/setup.sh`; run it twice; read the bucket's location, uniform access, public access prevention, versioning, soft delete, and CORS, the bucket's IAM policy, and the runtime service account's IAM policy | Dry run changes nothing; second run creates no resource; the settings, CORS, and IAM read after it are as §1.11 |
| F11-TEST-24 | F11-AC-22 | F-11/05 | Manual | Deploy workflow | Read the Cloud Run service and migrate job env; list the Secret Manager secrets; run the repository secret scan | Only `GCS_BUCKET` for storage; no storage secret; no key in Git |
| F11-TEST-25 | F11-AC-23 | F-11/05 | Manual | Deployed release | `/ready`; `req.anan` uploads a PNG and submits; `rev.malee` opens it; replay a fresh upload URL with its `uploadHeaders` and a body 1 byte larger than the declared size | 200; the file opens; the oversize `PUT` gets a 4xx from the bucket; commit ID recorded |

## 7. Feature Definition of Done

The Sprint 3 Product DoD (`docs/sprints/sprint-3/definition-of-done.md`) applies to each F-11 implementation ticket. For F-11 the evidence is:

- [x] All automated F11-TEST rows of the ticket run: unit, integration, and component tests pass in CI on the merge commit; F11-TEST-15 passes on a local seeded stack with the tested commit recorded. Evidence: CI [run 47641955581](https://github.com/beambeambeam/claimflow/actions/runs/47641955581) on `b485543`, the #137 head, whose tree equals the release head `e5bbee3`; F11-TEST-15 passes on a local seeded stack on `e5bbee3` (compose: PostgreSQL 17, fake-gcs-server, the app image serving the web build; base seed and the F-10 load data; Chrome).
- [x] TDD evidence for the complete check (F11-TEST-04), the attach rules (F11-TEST-05, F11-TEST-16), and the sweep (F11-TEST-22): red and green commit IDs in the PR. Met except F11-TEST-16, which has no red commit (see #129). Evidence: F11-TEST-04 and F11-TEST-05 red `c81474c`, green `b1f41ed` (#129); F11-TEST-22 red `024932a`, green `aa13fa5` (#129). F11-TEST-16 has no red commit: attaching on edit already worked from the earlier F-11/02 commits, so the test passed when it was written at `024932a`, as #129 says.
- [x] `openapi.yaml` has the four operations and their schemas; both apps regenerate with no diff in CI. F01-TEST-12 is green with the new operations. Evidence: `generate` leaves no diff: CI [run 47641955581](https://github.com/beambeambeam/claimflow/actions/runs/47641955581) on `b485543`, the #137 head, whose tree equals the release head `e5bbee3` runs that check, and a clean clone of `e5bbee3` also gives no diff; F01-TEST-12 runs in its `api` job.
- [x] The Go API keeps 100% coverage with the storage adapter covered through `fakestorage`; `// coverage-ignore` only marks glue that cannot run in a test. Evidence: the `api` job of CI [run 47641955581](https://github.com/beambeambeam/claimflow/actions/runs/47641955581) on `b485543`, the #137 head, whose tree equals the release head `e5bbee3` enforces 100%. In `internal/storage` and `sweep.go` the marks sit only on the error returns of `storage.NewClient`, `SignedURL`, and `io.ReadAll`, which `fakestorage` cannot make fail, and on the two setup panics of the `storagetest` helper.
- [x] The manual rows of the ticket (F11-TEST-01 and F11-TEST-12 in F-11/02 and again in F-11/04, F11-TEST-23 to F11-TEST-25 in F-11/05) are recorded with the commit ID. Evidence: F11-TEST-01 and F11-TEST-12 pass on `68e8b77` (F-11/04); F11-TEST-24 and F11-TEST-25 pass on `v0.1.2.0` (`8ad0bc4`). Met except F11-TEST-23, which is partial: `deploy/setup.sh` stopped at the image push in Cloud Shell, so its steps 10 to 13 have not run twice (#127). Before the release: F11-TEST-23 to F11-TEST-25 need the GCP project and the deployed release: `deploy/setup.sh` runs only at the `origin/main` head, so they run after the Sprint 3 release merges (#127 stays open until then).
- [x] `docs/traceability.md` lists the actual test names and results for the F-11 rows. Evidence: `docs/traceability.md`, F-11 test results and Sprint 3 release checks.

## 8. Revision history

| Version | Date | Change | Author |
| --- | --- | --- | --- |
| 0.1 | 2026-11-28 | Initial contract (F-11/01), from the F-11 spec and ADR-0002 | beambeambeam |
| 0.2 | 2026-12-01 | Review of #123: submit takes no body, so files attach only on create and edit (§1.5, §1.8, §3, F11-AC-14, F11-TEST-16); the sweep deletes only unattached rows whose object is missing (§1.10, F11-AC-20, F11-TEST-22); the `size` bounds wording, and 422 for an empty file (§1.4, §1.8, §3, F11-AC-03, F11-TEST-03); field `contentType` on a content mismatch (§1.6); `DELETE` only for unattached files, and Edit Claim detaches on save (§1.3, §1.5, §1.7, §1.8, §2.1, §2.3, F11-AC-15, F11-TEST-17, F11-TEST-21); submitted lab and sprint reports keep `db:up` (§1.11) | beambeambeam |
| 0.3 | 2026-12-02 | Review of #129: editing a frozen claim gives 409 `INVALID_TRANSITION` with rule BR-10, the F-05 edit check that runs first (§1.8, F11-AC-15, F11-TEST-17); a missing receipt reference gives 400 `BAD_REQUEST`, the F-02 schema check (F11-TEST-05) | beambeambeam |
| 0.4 | 2026-12-02 | Receipt File storage moves from AWS S3 to GCS (ADR-0002 rewritten): native `cloud.google.com/go/storage` with V4 signed URLs, signed keyless by the runtime service account; fake-gcs-server replaces RustFS locally and `fakestorage` replaces `gofakes3` in tests (§1.1, §1.2, §1.7, §1.9, §1.11, §6, §7). The upload URL also signs `x-goog-content-length-range`, returned in `uploadHeaders` (§1.4, F11-AC-03, F11-TEST-03). Readiness lists one object instead of reading the bucket (§1.9). Config is `GCS_BUCKET`, `STORAGE_EMULATOR_HOST`, and `GCS_PUBLIC_HOST` (§4, F11-AC-13, F11-TEST-12). New ticket F-11/04 switches the storage and re-runs F11-AC-01, 03, 08, 12, and 13 (F11-TEST-01, 03, 08, 12, and 15); the production bucket becomes F-11/05 in `deploy/setup.sh` with no key and soft delete off (§1.11, F11-AC-21 to 23, F11-TEST-23 to 25) | beambeambeam |
| 0.5 | 2026-12-07 | Review of #137: `deploy/setup.sh` applies the bucket settings on every run, so a bucket made by hand gets them too. A second run rewrites the same settings and CORS, so F11-AC-21 and F11-TEST-23 now ask that it create no resource and leave every setting as it was, read with `gcloud` (§7) | Kiatisakk |
| 0.6 | 2026-12-06 | Sprint 3 release checks: Feature DoD ticked with its evidence; F11-TEST-23 to F11-TEST-25 wait for the release. Row 0.5 carries the date 2026-12-07 by mistake: it was written on 2026-12-06. The header date is corrected; the row is kept as written. No rule or AC changed | Kiatisakk |
| 0.7 | 2026-12-06 | Deployed release checks on `v0.1.2.0`: F11-TEST-24 and F11-TEST-25 pass; F11-TEST-23 is partial (§7). No rule or AC changed | Kiatisakk |
