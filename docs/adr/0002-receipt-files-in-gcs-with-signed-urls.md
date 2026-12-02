# Receipt Files live in Cloud Storage, and browsers move the bytes with signed URLs

Receipt Files are stored in a Google Cloud Storage (GCS) bucket in the same region as Cloud Run, through the native `cloud.google.com/go/storage` client. The browser uploads and downloads with short-lived V4 signed URLs that the API signs only after its own checks. The API never carries file bytes, so Cloud Run is not loaded with file traffic or bound by its request size limit.

On Cloud Run the client finds the runtime service account and signs through the IAM `signBlob` call, so there is no key and no secret. Locally, fake-gcs-server stands in for GCS. When `STORAGE_EMULATOR_HOST` is set, the API signs with a fixed dummy signer, because fake-gcs-server does not check signatures. That is the only difference between local and production.

This replaces the first version of this ADR (2026-11-28), which chose AWS S3 through `aws-sdk-go-v2` with RustFS locally. Production held no Receipt File yet, so nothing had to move.

**Considered Options**

- AWS S3 through `aws-sdk-go-v2`, the first choice. Rejected: a second cloud next to Cloud Run, and a long-lived IAM access key in Secret Manager.
- GCS through its S3-compatible XML API with HMAC keys, which would keep the S3 client. Rejected: an HMAC key is a stored secret again, and the XML API has S3 compatibility gaps.
- RustFS as the local store with GCS in production. Rejected: RustFS speaks only the S3 API, so the native GCS client cannot talk to it.
- Upload through the API with Go CDK (the #61 plan). Rejected: every byte passes through Cloud Run.

**Consequences**

- The bucket needs CORS rules for the web origin, locally and in production. They allow `PUT` and `GET` and the signed upload headers.
- The upload URL signs `Content-Type` and `x-goog-content-length-range: 0,<size>`, so GCS rejects a body larger than the declared size. The browser sends the `uploadHeaders` of the create response as given.
- An upload takes two calls: the browser PUTs to the signed URL, then asks the API to complete it. The API checks the stored object's size and first bytes before the Receipt File can be linked.
- The signed PUT stays valid for its 5 minutes after Complete, so the uploader can replace the bytes after the check. The risk is low, because a download always sends the declared `Content-Type` and `Content-Disposition`, whatever the object holds.
- Objects can be orphaned, so a sweep deletes unlinked Receipt Files and objects with no database row.
- The bucket has soft delete off, so a deleted Receipt File is gone at once and not billed for the 7-day default.
- The runtime service account needs `roles/storage.objectUser` on the bucket only, and `roles/iam.serviceAccountTokenCreator` on itself to sign. `objectUser` cannot read bucket metadata, so readiness lists at most one object instead.
- fake-gcs-server does not check signatures or the length range. Only the deployed bucket proves them.
- The production image contains no storage server. Only `GCS_BUCKET` points it at the bucket.
