-- name: NextClaimSequence :one
-- NextClaimSequence takes the next number of claim_no_seq. The sequence never resets and never gives a number twice,
-- so a rolled-back claim leaves a gap in the numbers.
SELECT nextval('claim_no_seq')::bigint AS seq;

-- name: GetClaimMember :one
-- GetClaimMember returns a member's reviewer, which BR-15 requires and BR-17 copies onto a claim at first submission.
SELECT id, reviewer_id
FROM "user"
WHERE id = sqlc.arg(id);

-- name: InsertClaim :exec
INSERT INTO claims (id, claim_no, requester_id, assigned_reviewer_id, title, purpose, status, total_satang,
                    first_submitted_at, submitted_at, created_at, updated_at)
VALUES (sqlc.arg(id), sqlc.arg(claim_no), sqlc.arg(requester_id), sqlc.narg(assigned_reviewer_id), sqlc.arg(title),
        sqlc.arg(purpose), sqlc.arg(status), sqlc.arg(total_satang), sqlc.narg(first_submitted_at),
        sqlc.narg(submitted_at), sqlc.arg(now), sqlc.arg(now));

-- name: InsertDraftClaim :exec
INSERT INTO claims (id, claim_no, requester_id, title, purpose, status, total_satang, created_at, updated_at)
VALUES (sqlc.arg(id), sqlc.arg(claim_no), sqlc.arg(requester_id), sqlc.arg(title), sqlc.arg(purpose),
        'DRAFT', sqlc.arg(total_satang), sqlc.arg(now), sqlc.arg(now));

-- name: InsertLineItem :exec
INSERT INTO line_items (id, claim_id, line_no, category, description, expense_date, amount_satang, receipt_ref)
VALUES (sqlc.arg(id), sqlc.arg(claim_id), sqlc.arg(line_no), sqlc.arg(category), sqlc.arg(description),
        sqlc.arg(expense_date), sqlc.arg(amount_satang), sqlc.arg(receipt_ref));

-- name: InsertClaimHistory :exec
INSERT INTO claim_history (claim_id, actor_id, action, from_status, to_status, comment, created_at)
VALUES (sqlc.arg(claim_id), sqlc.arg(actor_id), sqlc.arg(action), sqlc.narg(from_status), sqlc.arg(to_status),
        sqlc.narg(comment), sqlc.arg(now));

-- name: GetClaim :one
-- GetClaim returns a claim with its requester and, when it has one, its assigned reviewer.
SELECT c.id, c.claim_no, c.status, c.title, c.purpose, c.total_satang, c.return_count, c.version,
       c.first_submitted_at, c.submitted_at, c.decided_at, c.created_at, c.updated_at,
       r.id AS requester_id, r.name AS requester_name, r.position AS requester_position, r.reviewer_id AS owner_reviewer_id,
       a.id AS reviewer_id, a.name AS reviewer_name, a.position AS reviewer_position
FROM claims c
JOIN "user" r ON r.id = c.requester_id
LEFT JOIN "user" a ON a.id = c.assigned_reviewer_id
WHERE c.id = sqlc.arg(id);

-- name: ListClaimLineItems :many
SELECT line_no, category, description, expense_date, amount_satang, receipt_ref
FROM line_items
WHERE claim_id = sqlc.arg(claim_id)
ORDER BY line_no;

-- name: ListClaimHistory :many
SELECT h.id, h.action, h.from_status, h.to_status, h.comment, h.created_at,
       u.id AS actor_id, u.name AS actor_name, u.position AS actor_position
FROM claim_history h
JOIN "user" u ON u.id = h.actor_id
WHERE h.claim_id = sqlc.arg(claim_id)
ORDER BY h.id;

-- name: ListRequesterClaims :many
-- ListRequesterClaims returns one page of a requester's claims in every status, newest first (F-03 §1.4).
SELECT c.id, c.claim_no, c.status, c.title, c.total_satang, c.submitted_at, c.created_at,
       r.id AS requester_id, r.name AS requester_name, r.position AS requester_position
FROM claims c
JOIN "user" r ON r.id = c.requester_id
WHERE c.requester_id = sqlc.arg(requester_id)
ORDER BY c.created_at DESC, c.id DESC
LIMIT sqlc.arg(page_limit) OFFSET sqlc.arg(page_offset);

-- name: CountRequesterClaims :one
SELECT count(*)::int AS total
FROM claims
WHERE requester_id = sqlc.arg(requester_id);

-- name: ListReviewClaims :many
-- ListReviewClaims returns one page of the SUBMITTED claims assigned to a reviewer, oldest submission first (F-04 §3).
SELECT c.id, c.claim_no, c.status, c.title, c.total_satang, c.submitted_at, c.created_at,
       r.id AS requester_id, r.name AS requester_name, r.position AS requester_position
FROM claims c
JOIN "user" r ON r.id = c.requester_id
WHERE c.assigned_reviewer_id = sqlc.arg(reviewer_id) AND c.status = 'SUBMITTED'
ORDER BY c.submitted_at, c.id
LIMIT sqlc.arg(page_limit) OFFSET sqlc.arg(page_offset);

-- name: CountReviewClaims :one
SELECT count(*)::int AS total
FROM claims
WHERE assigned_reviewer_id = sqlc.arg(reviewer_id) AND status = 'SUBMITTED';

-- name: ListFinanceClaims :many
-- ListFinanceClaims returns one page of the PENDING_FINANCE claims, oldest submission first (F-08 §1.9).
SELECT c.id, c.claim_no, c.status, c.title, c.total_satang, c.submitted_at, c.created_at,
       r.id AS requester_id, r.name AS requester_name, r.position AS requester_position
FROM claims c
JOIN "user" r ON r.id = c.requester_id
WHERE c.status = 'PENDING_FINANCE'
ORDER BY c.submitted_at, c.id
LIMIT sqlc.arg(page_limit) OFFSET sqlc.arg(page_offset);

-- name: CountFinanceClaims :one
SELECT count(*)::int AS total
FROM claims
WHERE status = 'PENDING_FINANCE';

-- name: DecideClaim :execrows
-- DecideClaim moves a claim to its decided status and adds one to the version, but only while the version is still the
-- one the caller read (BR-13). It returns the rows changed: 0 means the claim changed since.
UPDATE claims
SET status = sqlc.arg(status), version = version + 1, decided_at = sqlc.arg(now), updated_at = sqlc.arg(now)
WHERE id = sqlc.arg(id) AND version = sqlc.arg(version);

-- name: ReturnClaim :execrows
-- ReturnClaim sends a claim back to its requester: it adds one to the return count and to the version, but only while the
-- version is still the one the caller read (BR-13). A return is a step in the review, so decided_at stays NULL. It
-- returns the rows changed: 0 means the claim changed since.
UPDATE claims
SET status = 'RETURNED', return_count = return_count + 1, version = version + 1, updated_at = sqlc.arg(now)
WHERE id = sqlc.arg(id) AND version = sqlc.arg(version);

-- name: WithdrawClaim :execrows
-- WithdrawClaim moves a claim to WITHDRAWN and adds one to the version, but only while the version is still the one the
-- caller read (BR-13). A withdrawal is not a decision, so decided_at stays NULL. It returns the rows changed: 0 means the
-- claim changed since.
UPDATE claims
SET status = 'WITHDRAWN', version = version + 1, updated_at = sqlc.arg(now)
WHERE id = sqlc.arg(id) AND version = sqlc.arg(version);

-- name: InsertSeedClaim :execrows
-- InsertSeedClaim adds a demo claim unless its claim number exists. A draft has no reviewer or submission times.
INSERT INTO claims (id, claim_no, requester_id, assigned_reviewer_id, title, purpose, status, total_satang, version,
                    return_count, first_submitted_at, submitted_at, decided_at, created_at, updated_at)
SELECT sqlc.arg(id), sqlc.arg(claim_no), u.id,
       CASE WHEN sqlc.arg(status)::claim_status <> 'DRAFT' THEN u.reviewer_id END,
       sqlc.arg(title), sqlc.arg(purpose), sqlc.arg(status)::claim_status,
       sqlc.arg(total_satang), sqlc.arg(version), sqlc.arg(return_count),
       CASE WHEN sqlc.arg(status)::claim_status <> 'DRAFT' THEN sqlc.arg(created_at)::timestamptz END,
       CASE WHEN sqlc.arg(status)::claim_status <> 'DRAFT' THEN sqlc.arg(created_at)::timestamptz END,
       sqlc.narg(decided_at)::timestamptz, sqlc.arg(created_at)::timestamptz,
       coalesce(sqlc.narg(decided_at)::timestamptz, sqlc.arg(created_at)::timestamptz)
FROM "user" u
WHERE u.username = sqlc.arg(requester)
ON CONFLICT (claim_no) DO NOTHING;

-- name: ListUserIDsByUsername :many
-- ListUserIDsByUsername returns the id of each existing user among usernames. The load dataset reads the base seed users with it.
SELECT username, id FROM "user" WHERE username = ANY(sqlc.arg(usernames)::text[]);

-- name: InsertLoadClaim :execrows
-- InsertLoadClaim adds a load-test claim (F-10 §1.8) unless its claim number exists. Unlike InsertSeedClaim it takes every
-- time of the claim, so they match its history. The reviewer is the requester's own, as in the base seed.
INSERT INTO claims (id, claim_no, requester_id, assigned_reviewer_id, title, purpose, status, total_satang, version,
                    return_count, first_submitted_at, submitted_at, decided_at, created_at, updated_at)
SELECT sqlc.arg(id), sqlc.arg(claim_no), u.id, u.reviewer_id, sqlc.arg(title), sqlc.arg(purpose),
       sqlc.arg(status)::claim_status, sqlc.arg(total_satang), sqlc.arg(version), sqlc.arg(return_count),
       sqlc.arg(first_submitted_at)::timestamptz, sqlc.arg(submitted_at)::timestamptz, sqlc.narg(decided_at)::timestamptz,
       sqlc.arg(created_at)::timestamptz, sqlc.arg(updated_at)::timestamptz
FROM "user" u
WHERE u.username = sqlc.arg(requester)
ON CONFLICT (claim_no) DO NOTHING;

-- name: UpdateClaimContent :execrows
UPDATE claims
SET title = sqlc.arg(title), purpose = sqlc.arg(purpose), total_satang = sqlc.arg(total_satang),
    version = version + 1, updated_at = sqlc.arg(now)
WHERE id = sqlc.arg(id) AND version = sqlc.arg(version);

-- name: DeleteClaimLineItems :exec
DELETE FROM line_items WHERE claim_id = sqlc.arg(claim_id);

-- name: DeleteDraftClaim :execrows
DELETE FROM claims WHERE id = sqlc.arg(id) AND version = sqlc.arg(version) AND status = 'DRAFT';

-- name: SubmitDraftClaim :execrows
UPDATE claims
SET status = 'SUBMITTED', assigned_reviewer_id = sqlc.arg(reviewer_id), first_submitted_at = sqlc.arg(now),
    submitted_at = sqlc.arg(now), updated_at = sqlc.arg(now), version = version + 1
WHERE id = sqlc.arg(id) AND version = sqlc.arg(version);

-- name: ResubmitClaim :execrows
UPDATE claims
SET status = 'SUBMITTED', submitted_at = sqlc.arg(now), updated_at = sqlc.arg(now), version = version + 1
WHERE id = sqlc.arg(id) AND version = sqlc.arg(version);

-- name: SendClaimToFinance :execrows
-- SendClaimToFinance moves an approved high-value claim to PENDING_FINANCE and adds one to the version, but only while
-- the version is still the one the caller read (BR-09, BR-13). The claim waits for a final decision, so decided_at
-- stays NULL. It returns the rows changed: 0 means the claim changed since.
UPDATE claims
SET status = 'PENDING_FINANCE', version = version + 1, updated_at = sqlc.arg(now)
WHERE id = sqlc.arg(id) AND version = sqlc.arg(version);

-- name: ListAllClaims :many
-- ListAllClaims returns one page of the claims the actor can see, newest first (F-09 §1.4, §1.5). The visibility
-- clause is the SQL form of isVisible in policy.go: own claims, and claims that are not DRAFT and either assigned to
-- the actor or seen by a Finance Officer. Each filter is a parameter that is NULL when not set (F-09 §1.3). The date
-- bounds are half-open timestamps on first_submitted_at, or created_at for a claim that was never submitted. title is a
-- LIKE pattern with %, _, and \ already escaped.
SELECT c.id, c.claim_no, c.status, c.title, c.total_satang, c.submitted_at, c.created_at,
       r.id AS requester_id, r.name AS requester_name, r.position AS requester_position
FROM claims c
JOIN "user" r ON r.id = c.requester_id
WHERE (c.requester_id = sqlc.arg(actor_id)
       OR (c.status <> 'DRAFT' AND (c.assigned_reviewer_id = sqlc.arg(actor_id) OR sqlc.arg(actor_role)::text = 'finance')))
  AND (sqlc.narg(status)::claim_status IS NULL OR c.status = sqlc.narg(status)::claim_status)
  AND (sqlc.narg(category)::expense_category IS NULL OR EXISTS (
        SELECT 1 FROM line_items li WHERE li.claim_id = c.id AND li.category = sqlc.narg(category)::expense_category))
  AND (sqlc.narg(from_at)::timestamptz IS NULL OR coalesce(c.first_submitted_at, c.created_at) >= sqlc.narg(from_at)::timestamptz)
  AND (sqlc.narg(before_at)::timestamptz IS NULL OR coalesce(c.first_submitted_at, c.created_at) < sqlc.narg(before_at)::timestamptz)
  AND (sqlc.narg(title)::text IS NULL OR c.title ILIKE sqlc.narg(title)::text ESCAPE '\')
ORDER BY c.created_at DESC, c.id DESC
LIMIT sqlc.arg(page_limit) OFFSET sqlc.arg(page_offset);

-- name: CountAllClaims :one
-- CountAllClaims counts the claims of ListAllClaims on every page, with the same WHERE clause.
SELECT count(*)::int AS total
FROM claims c
WHERE (c.requester_id = sqlc.arg(actor_id)
       OR (c.status <> 'DRAFT' AND (c.assigned_reviewer_id = sqlc.arg(actor_id) OR sqlc.arg(actor_role)::text = 'finance')))
  AND (sqlc.narg(status)::claim_status IS NULL OR c.status = sqlc.narg(status)::claim_status)
  AND (sqlc.narg(category)::expense_category IS NULL OR EXISTS (
        SELECT 1 FROM line_items li WHERE li.claim_id = c.id AND li.category = sqlc.narg(category)::expense_category))
  AND (sqlc.narg(from_at)::timestamptz IS NULL OR coalesce(c.first_submitted_at, c.created_at) >= sqlc.narg(from_at)::timestamptz)
  AND (sqlc.narg(before_at)::timestamptz IS NULL OR coalesce(c.first_submitted_at, c.created_at) < sqlc.narg(before_at)::timestamptz)
  AND (sqlc.narg(title)::text IS NULL OR c.title ILIKE sqlc.narg(title)::text ESCAPE '\');

-- name: InsertReceiptFile :exec
INSERT INTO receipt_files (id, object_key, uploader_id, filename, content_type, size_bytes, created_at)
VALUES (sqlc.arg(id), sqlc.arg(object_key), sqlc.arg(uploader_id), sqlc.arg(filename), sqlc.arg(content_type),
        sqlc.arg(size_bytes), sqlc.arg(now));

-- name: GetReceiptFile :one
-- GetReceiptFile returns a Receipt File and, when it is attached, the claim of its line item.
SELECT rf.id, rf.object_key, rf.uploader_id, rf.filename, rf.content_type, rf.size_bytes, rf.state,
       rf.line_item_id, li.claim_id
FROM receipt_files rf
LEFT JOIN line_items li ON li.id = rf.line_item_id
WHERE rf.id = sqlc.arg(id);

-- name: MarkReceiptFileReady :exec
UPDATE receipt_files SET state = 'READY' WHERE id = sqlc.arg(id);

-- name: DeleteReceiptFile :exec
DELETE FROM receipt_files WHERE id = sqlc.arg(id);

-- name: DeleteUnattachedReceiptFile :execrows
-- DeleteUnattachedReceiptFile deletes the file only while no line item holds it, so a delete that races an attach
-- changes nothing.
DELETE FROM receipt_files WHERE id = sqlc.arg(id) AND line_item_id IS NULL;

-- name: LockReceiptFiles :many
-- LockReceiptFiles reads the Receipt Files that a claim save wants to attach and locks them until the transaction
-- ends, so two saves cannot attach one file twice (BR-18). It locks in ID order, so two saves that share files cannot
-- deadlock.
SELECT rf.id, rf.uploader_id, rf.state, li.claim_id
FROM receipt_files rf
LEFT JOIN line_items li ON li.id = rf.line_item_id
WHERE rf.id = ANY(sqlc.arg(ids)::uuid[])
ORDER BY rf.id
FOR UPDATE OF rf;

-- name: AttachReceiptFiles :exec
UPDATE receipt_files SET line_item_id = sqlc.arg(line_item_id) WHERE id = ANY(sqlc.arg(ids)::uuid[]);

-- name: ListClaimReceiptFiles :many
-- ListClaimReceiptFiles returns the Receipt Files of a claim's line items, by line, in upload order (UUIDv7).
SELECT li.line_no, rf.id, rf.filename, rf.content_type, rf.size_bytes
FROM receipt_files rf
JOIN line_items li ON li.id = rf.line_item_id
WHERE li.claim_id = sqlc.arg(claim_id)
ORDER BY li.line_no, rf.id;

-- name: DeleteClaimReceiptFiles :many
-- DeleteClaimReceiptFiles deletes the Receipt Files of a claim's line items and returns their object keys, so the
-- objects can be deleted after the commit (BR-10).
DELETE FROM receipt_files
WHERE line_item_id IN (SELECT id FROM line_items WHERE claim_id = sqlc.arg(claim_id))
RETURNING object_key;

-- name: ListUnattachedReceiptFilesBefore :many
-- ListUnattachedReceiptFilesBefore returns the Receipt Files no line item holds that were created before a time.
SELECT id, object_key FROM receipt_files
WHERE line_item_id IS NULL AND created_at < sqlc.arg(before)
ORDER BY id;

-- name: ListSweepReceiptFiles :many
-- ListSweepReceiptFiles returns every Receipt File with what the sweep needs, and the claim number of an attached one.
SELECT rf.id, rf.object_key, rf.state, rf.created_at, c.claim_no
FROM receipt_files rf
LEFT JOIN line_items li ON li.id = rf.line_item_id
LEFT JOIN claims c ON c.id = li.claim_id
ORDER BY rf.id;
