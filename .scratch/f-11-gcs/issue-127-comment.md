Renumbered to **F-11/05** and rewritten: Receipt File storage moves from AWS S3 to Google Cloud Storage (ADR-0002 rewritten, F-11 contract v0.4).

- One cloud: the bucket `cpe334-claimflow-receipts` lives next to Cloud Run in `asia-southeast1`.
- Keyless: the runtime service account signs the URLs through IAM, so there is no IAM user, no access key, and no storage secret. The deploy passes only `GCS_BUCKET`.
- The bucket and IAM bindings move into `deploy/setup.sh`. There is no separate aws-cli script.
- Production holds no Receipt File yet, so nothing has to move.

The new F-11/04 switches the code and the local stack to GCS first, so this ticket is now blocked by it.
