package main

import (
	"bytes"
	"net/http"
	"net/http/httptest"
	"slices"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/beambeambeam/claimflow/apps/api/internal/api"
	"github.com/beambeambeam/claimflow/apps/api/internal/pgtest"
	"github.com/beambeambeam/claimflow/apps/api/internal/storage/storagetest"
)

// claimFiles returns the ids of the Receipt Files on the claim's line items, by line, in upload order.
func claimFiles(t *testing.T, router http.Handler, token, id string) [][]string {
	t.Helper()

	claim := expectDraftResponse(t, draftRequest(t, router, token, http.MethodGet, "/api/v1/claims/"+id, "", ""), http.StatusOK)

	lines := make([][]string, 0, len(claim.Items))
	for _, item := range claim.Items {
		ids := make([]string, 0, len(item.ReceiptFiles))
		for _, file := range item.ReceiptFiles {
			ids = append(ids, file.Id)
		}
		lines = append(lines, ids)
	}

	return lines
}

// expectClaimFiles asserts the Receipt Files of the claim's line items.
func expectClaimFiles(t *testing.T, router http.Handler, token, id string, want ...[]string) {
	t.Helper()

	got := claimFiles(t, router, token, id)
	if !slices.EqualFunc(got, want, slices.Equal) {
		t.Fatalf("claim %s files = %v, want %v", id, got, want)
	}
}

// expectUnattached asserts that the Receipt File row exists and no line item holds it.
func expectUnattached(t *testing.T, pool *pgxpool.Pool, id string) {
	t.Helper()

	if n := rowCount(t, pool, "SELECT count(*) FROM receipt_files WHERE line_item_id IS NULL AND id = '"+id+"'"); n != 1 {
		t.Fatalf("unattached rows of %s = %d, want 1", id, n)
	}
}

// withAmount is itemWithFiles with another amount.
func withAmount(amount string, ids ...string) string {
	return strings.Replace(itemWithFiles(ids...), `"100.00"`, `"`+amount+`"`, 1)
}

// putClaim sends PUT /claims/{id} with the If-Match of version.
func putClaim(t *testing.T, router http.Handler, token, id string, version int, items string) *httptest.ResponseRecorder {
	t.Helper()

	return draftRequest(t, router, token, http.MethodPut, "/api/v1/claims/"+id, ifMatch(version), claimBodyWith(items))
}

// F11-TEST-16 (F11-AC-14): save-draft and edit attach and detach files on DRAFT and RETURNED claims; submit and
// resubmit keep them; each attach failure on an edit is a 422 BR-18 that saves nothing.
func TestF11TEST16DraftAndReturnedEditsAttachFiles(t *testing.T) {
	pool := pgtest.New(t)
	router := seededClaimRouter(t, pool)
	token := loginAs(t, router, "req.anan")

	first := readyReceipt(t, router, token, "first.png", "image/png", pngBytes)
	second := readyReceipt(t, router, token, "second.pdf", "application/pdf", pdfBytes)
	third := readyReceipt(t, router, token, "third.png", "image/png", pngBytes)

	draft := expectDraftResponse(t, draftRequest(t, router, token, http.MethodPost, draftsPath, "", claimBodyWith(itemWithFiles(first, second))), http.StatusCreated)
	expectClaimFiles(t, router, token, draft.Id, []string{first, second})

	edited := expectDraftResponse(t, putClaim(t, router, token, draft.Id, draft.Version, itemWithFiles(second, third)+", "+itemWithFiles()), http.StatusOK)
	expectClaimFiles(t, router, token, draft.Id, []string{second, third}, []string{})
	expectUnattached(t, pool, first)

	if n := rowCount(t, pool, "SELECT count(*) FROM receipt_files rf JOIN line_items li ON li.id = rf.line_item_id WHERE li.claim_id = '"+draft.Id+"'"); n != 2 {
		t.Fatalf("files on the new line-item rows = %d, want 2", n)
	}

	submitted := decodeClaim(t, decide(t, router, token, draft.Id, "submit", ifMatch(edited.Version), ""))
	if submitted.Data.Status != "SUBMITTED" {
		t.Fatalf("status after submit = %s, want SUBMITTED", submitted.Data.Status)
	}
	expectClaimFiles(t, router, token, draft.Id, []string{second, third}, []string{})

	returned := returnedByMalee(t, router, pool)
	fourth := readyReceipt(t, router, token, "fourth.png", "image/png", pngBytes)
	items := itemWithFiles(fourth) + ", " + itemJSON("MEALS", "2026-11-03", "10.00")
	if recorder := putClaim(t, router, token, returned, 1, items); recorder.Code != http.StatusOK {
		t.Fatalf("edit returned status = %d, want 200; body = %s", recorder.Code, recorder.Body)
	}
	expectClaimFiles(t, router, token, returned, []string{fourth}, []string{})

	if resubmitted := decodeClaim(t, decide(t, router, token, returned, "submit", ifMatch(2), "")); resubmitted.Data.Status != "SUBMITTED" {
		t.Fatalf("status after resubmit = %s, want SUBMITTED", resubmitted.Data.Status)
	}
	expectClaimFiles(t, router, token, returned, []string{fourth}, []string{})

	others := readyReceipt(t, router, loginAs(t, router, "req.ploy"), "r.png", "image/png", pngBytes)
	uploading := createReceipt(t, router, token, "r.png", "image/png", len(pngBytes)).Id
	spare := make([]string, 0, 6)
	for range 6 {
		spare = append(spare, readyReceipt(t, router, token, "r.png", "image/png", pngBytes))
	}

	target := expectDraftResponse(t, draftRequest(t, router, token, http.MethodPost, draftsPath, "", claimBodyWith(itemWithFiles(first))), http.StatusCreated)

	const field = "items[0].receiptFileIds"
	failures := map[string]struct {
		ids     []string
		message string
	}{
		"unknown":          {[]string{"019a5e2c-7b3d-7c41-9f2e-4b8d1a6c3e70"}, "Receipt file not found."},
		"another member's": {[]string{others}, "Receipt file not found."},
		"uploading":        {[]string{uploading}, "Receipt file has not finished uploading."},
		"on another claim": {[]string{second}, "Receipt file is already attached to another line item."},
		"twice":            {[]string{spare[0], spare[0]}, "Receipt file is already attached to another line item."},
		"six":              {spare, "A line item can have at most 5 receipt files."},
	}
	for name, failure := range failures {
		t.Run(name, func(t *testing.T) {
			before := readState(t, pool, target.Id)

			expectReceiptFieldError(t, putClaim(t, router, token, target.Id, target.Version, itemWithFiles(failure.ids...)),
				http.StatusUnprocessableEntity, "VALIDATION_FAILED", field, failure.message)

			if after := readState(t, pool, target.Id); after != before {
				t.Fatalf("claim = %+v, want %+v", after, before)
			}
			expectClaimFiles(t, router, token, target.Id, []string{first})
		})
	}
}

// fileClaim has req.anan submit a claim of amount with one new Receipt File, and returns the claim id, its version,
// and the file id.
func fileClaim(t *testing.T, router http.Handler, amount string) (id string, version int, file string) {
	t.Helper()

	file = readyReceipt(t, router, loginAs(t, router, "req.anan"), "r.png", "image/png", pngBytes)
	id, version = submittedOf(t, router, "req.anan", claimBodyWith(withAmount(amount, file)))

	return id, version, file
}

// F11-TEST-17 (F11-AC-15): an attached file cannot be deleted on any claim, and an edit of a frozen claim that drops its
// file is refused. Nothing changes.
func TestF11TEST17FrozenClaimsKeepTheirFiles(t *testing.T) {
	pool := pgtest.New(t)
	router := seededClaimRouter(t, pool)
	anan := loginAs(t, router, "req.anan")
	malee := loginAs(t, router, "rev.malee")

	type frozen struct {
		id      string
		version int
		file    string
	}
	claims := map[string]frozen{}

	id, version, file := fileClaim(t, router, "100.00")
	claims["SUBMITTED"] = frozen{id, version, file}

	id, version, file = fileClaim(t, router, "15000.00")
	claims["PENDING_FINANCE"] = frozen{id, decodeClaim(t, decide(t, router, malee, id, "approve", ifMatch(version), "")).Data.Version, file}

	id, version, file = fileClaim(t, router, "100.00")
	claims["APPROVED"] = frozen{id, decodeClaim(t, decide(t, router, malee, id, "approve", ifMatch(version), "")).Data.Version, file}

	id, version, file = fileClaim(t, router, "100.00")
	claims["REJECTED"] = frozen{id, decodeClaim(t, decide(t, router, malee, id, "reject", ifMatch(version), `{"comment": "Missing receipt"}`)).Data.Version, file}

	id, version, file = fileClaim(t, router, "100.00")
	claims["WITHDRAWN"] = frozen{id, decodeClaim(t, decide(t, router, anan, id, "withdraw", ifMatch(version), "")).Data.Version, file}

	draftFile := readyReceipt(t, router, anan, "r.png", "image/png", pngBytes)
	draft := expectDraftResponse(t, draftRequest(t, router, anan, http.MethodPost, draftsPath, "", claimBodyWith(itemWithFiles(draftFile))), http.StatusCreated)
	claims["DRAFT"] = frozen{draft.Id, draft.Version, draftFile}

	for status, claim := range claims {
		t.Run(status, func(t *testing.T) {
			before := readState(t, pool, claim.id)
			if before.Status != status {
				t.Fatalf("status = %s, want %s", before.Status, status)
			}

			decodeProblem(t, receiptRequest(t, router, anan, http.MethodDelete, "/"+claim.file, ""), http.StatusConflict, "CONFLICT")

			if status != "DRAFT" {
				// F-05's edit check answers first, with its rule BR-10 (F11-AC-15, contract v0.3).
				expectTransition(t, putClaim(t, router, anan, claim.id, claim.version, itemWithFiles()), "BR-10", "Only a draft or a returned claim can be edited.")
			}

			if after := readState(t, pool, claim.id); after != before {
				t.Fatalf("claim = %+v, want %+v", after, before)
			}
			expectClaimFiles(t, router, anan, claim.id, []string{claim.file})

			if !testBucket.Has(t, "receipts/"+claim.file) {
				t.Fatal("object was deleted")
			}
		})
	}
}

// F11-TEST-18 (F11-AC-16): deleting a Draft deletes its Receipt Files' rows and objects. When the object delete fails,
// the rows are still gone and the objects stay for the sweep.
func TestF11TEST18DeletingADraftDeletesItsFiles(t *testing.T) {
	pool := pgtest.New(t)
	router := seededClaimRouter(t, pool)
	token := loginAs(t, router, "req.anan")

	first := readyReceipt(t, router, token, "first.png", "image/png", pngBytes)
	second := readyReceipt(t, router, token, "second.pdf", "application/pdf", pdfBytes)
	draft := expectDraftResponse(t, draftRequest(t, router, token, http.MethodPost, draftsPath, "", claimBodyWith(itemWithFiles(first)+", "+itemWithFiles(second))), http.StatusCreated)

	if recorder := draftRequest(t, router, token, http.MethodDelete, "/api/v1/claims/"+draft.Id, ifMatch(draft.Version), ""); recorder.Code != http.StatusNoContent {
		t.Fatalf("delete status = %d, want 204; body = %s", recorder.Code, recorder.Body)
	}

	for _, id := range []string{first, second} {
		expectReceiptGone(t, pool, id)
		if testBucket.Has(t, "receipts/"+id) {
			t.Fatalf("object %s still exists", id)
		}
	}

	t.Run("object delete fails", func(t *testing.T) {
		bucket := storagetest.Start(t)
		down := newRouterAt(discardLogger(), testEnv(0), pool, bucket.Store(), func() time.Time { return claimsNow })
		token := loginAs(t, down, "req.anan")

		kept := readyReceipt(t, down, token, "kept.png", "image/png", pngBytes)
		draft := expectDraftResponse(t, draftRequest(t, down, token, http.MethodPost, draftsPath, "", claimBodyWith(itemWithFiles(kept))), http.StatusCreated)

		bucket.Close()

		if recorder := draftRequest(t, down, token, http.MethodDelete, "/api/v1/claims/"+draft.Id, ifMatch(draft.Version), ""); recorder.Code != http.StatusNoContent {
			t.Fatalf("delete status = %d, want 204; body = %s", recorder.Code, recorder.Body)
		}

		expectReceiptGone(t, pool, kept)
		if !bucket.Has(t, "receipts/"+kept) {
			t.Fatal("object is gone, want it left for the sweep")
		}
	})
}

// F11-TEST-19 (F11-AC-17): only the requester opens a Draft's file.
func TestF11TEST19DraftFilesOpenOnlyForTheRequester(t *testing.T) {
	pool := pgtest.New(t)
	router := seededClaimRouter(t, pool)
	anan := loginAs(t, router, "req.anan")

	file := readyReceipt(t, router, anan, "r.png", "image/png", pngBytes)
	expectDraftResponse(t, draftRequest(t, router, anan, http.MethodPost, draftsPath, "", claimBodyWith(itemWithFiles(file))), http.StatusCreated)

	if recorder := contentLocation(t, router, anan, file); recorder.Code != http.StatusFound {
		t.Fatalf("req.anan status = %d, want 302; body = %s", recorder.Code, recorder.Body)
	}

	for _, username := range []string{"rev.malee", "fin.wanida"} {
		recorder := contentLocation(t, router, loginAs(t, router, username), file)
		decodeProblem(t, recorder, http.StatusForbidden, "FORBIDDEN")

		if strings.Contains(recorder.Body.String(), "r.png") || recorder.Header().Get("Location") != "" {
			t.Fatalf("%s 403 carries file data: %s", username, recorder.Body)
		}
	}
}

// F11-TEST-20 (F11-AC-18): file edits write no history entry, and every decision keeps the files.
func TestF11TEST20FilesWriteNoHistoryAndSurviveDecisions(t *testing.T) {
	pool := pgtest.New(t)
	router := seededClaimRouter(t, pool)
	anan := loginAs(t, router, "req.anan")
	malee := loginAs(t, router, "rev.malee")

	returned := returnedByMalee(t, router, pool)
	history := readState(t, pool, returned).History

	first := readyReceipt(t, router, anan, "first.png", "image/png", pngBytes)
	second := readyReceipt(t, router, anan, "second.png", "image/png", pngBytes)
	added := expectDraftResponse(t, putClaim(t, router, anan, returned, 1, itemWithFiles(first, second)), http.StatusOK)
	removed := expectDraftResponse(t, putClaim(t, router, anan, returned, added.Version, itemWithFiles(second)), http.StatusOK)

	if got := readState(t, pool, returned).History; got != history {
		t.Fatalf("history entries = %d, want %d", got, history)
	}

	decodeClaim(t, decide(t, router, anan, returned, "withdraw", ifMatch(removed.Version), ""))
	expectClaimFiles(t, router, anan, returned, []string{second})

	id, version, file := fileClaim(t, router, "100.00")
	decodeClaim(t, decide(t, router, malee, id, "approve", ifMatch(version), ""))
	expectClaimFiles(t, router, anan, id, []string{file})

	id, version, file = fileClaim(t, router, "100.00")
	decodeClaim(t, decide(t, router, malee, id, "reject", ifMatch(version), `{"comment": "Missing receipt"}`))
	expectClaimFiles(t, router, anan, id, []string{file})

	id, version, file = fileClaim(t, router, "15000.00")
	approved := decodeClaim(t, decide(t, router, malee, id, "approve", ifMatch(version), ""))
	final := decodeClaim(t, decide(t, router, loginAs(t, router, "fin.wanida"), id, "final-approve", ifMatch(approved.Data.Version), ""))
	if final.Data.Status != "APPROVED" {
		t.Fatalf("status after final approve = %s, want APPROVED", final.Data.Status)
	}
	expectClaimFiles(t, router, anan, id, []string{file})
}

// sweepOutput is what one sweep run prints.
func sweepOutput(files, objects, rows int, missing ...string) string {
	lines := []string{
		"Unattached files deleted: " + strconv.Itoa(files),
		"Objects with no row deleted: " + strconv.Itoa(objects),
		"Rows with no object deleted: " + strconv.Itoa(rows),
	}
	for _, line := range missing {
		lines = append(lines, "Attached file with no object: "+line)
	}

	return strings.Join(lines, "\n") + "\n"
}

// runSweep runs the sweep subcommand at now and returns what it printed.
func runSweep(t *testing.T, pool *pgxpool.Pool, bucket *storagetest.Server, now time.Time) string {
	t.Helper()

	config := bucket.Config()

	var out bytes.Buffer
	if err := sweep(t.Context(), pool.Config().ConnString(), &config, func() time.Time { return now }, &out); err != nil {
		t.Fatalf("sweep: %v", err)
	}

	return out.String()
}

// F11-TEST-22 (F11-AC-20): the sweep deletes the three §1.10 kinds, keeps and reports an attached row whose object is
// missing, keeps what is young or still uploading, and deletes nothing on a second run.
func TestF11TEST22SweepDeletesAbandonedFiles(t *testing.T) {
	pool := pgtest.New(t)
	seedDemoUsers(t, pool)

	now := claimsNow
	old := now.Add(-25 * time.Hour)
	young := now.Add(-time.Hour)

	bucket := storagetest.StartAt(t, old)
	router := newRouterAt(discardLogger(), testEnv(0), pool, bucket.Store(), func() time.Time { return young })
	token := loginAs(t, router, "req.anan")

	// The 25 h objects: an unattached file's and one with no row.
	oldFile := readyReceipt(t, router, token, "old.png", "image/png", pngBytes)
	if _, err := pool.Exec(t.Context(), `UPDATE receipt_files SET created_at = $1 WHERE id = $2`, old, uuid.MustParse(oldFile)); err != nil {
		t.Fatalf("age the old file: %v", err)
	}
	oldOrphan := "receipts/" + uuid.NewString()
	bucket.Put(t, oldOrphan, "image/png", pngBytes)

	// Everything else is 1 h old.
	bucket.Advance(24 * time.Hour)
	youngFile := readyReceipt(t, router, token, "young.png", "image/png", pngBytes)
	youngOrphan := "receipts/" + uuid.NewString()
	bucket.Put(t, youngOrphan, "image/png", pngBytes)

	store := bucket.Store()
	noObject := readyReceipt(t, router, token, "lost.png", "image/png", pngBytes)
	if err := store.Delete(t.Context(), "receipts/"+noObject); err != nil {
		t.Fatalf("delete object: %v", err)
	}

	attached := readyReceipt(t, router, token, "attached.png", "image/png", pngBytes)
	submitted := expectDraftResponse(t, postClaim(t, router, token, claimBodyWith(itemWithFiles(attached))), http.StatusCreated)
	if err := store.Delete(t.Context(), "receipts/"+attached); err != nil {
		t.Fatalf("delete object: %v", err)
	}

	uploading := createReceipt(t, router, token, "uploading.png", "image/png", len(pngBytes)).Id

	report := submitted.ClaimNo + " " + attached
	if got, want := runSweep(t, pool, bucket, now), sweepOutput(1, 1, 1, report); got != want {
		t.Fatalf("first run printed %q, want %q", got, want)
	}

	expectReceiptGone(t, pool, oldFile)
	expectReceiptGone(t, pool, noObject)
	for _, key := range []string{"receipts/" + oldFile, oldOrphan} {
		if bucket.Has(t, key) {
			t.Fatalf("object %s still exists", key)
		}
	}

	for _, id := range []string{youngFile, attached, uploading} {
		if n := rowCount(t, pool, "SELECT count(*) FROM receipt_files WHERE id = '"+id+"'"); n != 1 {
			t.Fatalf("receipt file %s rows = %d, want 1", id, n)
		}
	}
	for _, key := range []string{"receipts/" + youngFile, youngOrphan} {
		if !bucket.Has(t, key) {
			t.Fatalf("object %s was deleted", key)
		}
	}

	if got, want := runSweep(t, pool, bucket, now), sweepOutput(0, 0, 0, report); got != want {
		t.Fatalf("second run printed %q, want %q", got, want)
	}

	expectClaimFiles(t, router, token, submitted.Id, []string{attached})
	if submitted.Status != api.ClaimStatusSubmitted {
		t.Fatalf("status = %s, want SUBMITTED", submitted.Status)
	}
}

// The sweep fails, and says so, when the database or the bucket does not answer.
func TestSweepFailsWhenADependencyIsDown(t *testing.T) {
	pool := pgtest.New(t)
	seedDemoUsers(t, pool)
	bucket := storagetest.Start(t)
	config := bucket.Config()
	now := func() time.Time { return claimsNow }

	if err := sweep(t.Context(), "postgres://%zz", &config, now, &bytes.Buffer{}); err == nil {
		t.Fatal("sweep with a bad database URL succeeded")
	}

	router := newRouterAt(discardLogger(), testEnv(0), pool, bucket.Store(), func() time.Time { return claimsNow.Add(-25 * time.Hour) })
	readyReceipt(t, router, loginAs(t, router, "req.anan"), "old.png", "image/png", pngBytes)
	bucket.Close()

	// The old file's object delete fails, then, with no old file left, the list fails.
	for range 2 {
		if err := sweep(t.Context(), pool.Config().ConnString(), &config, now, &bytes.Buffer{}); err == nil {
			t.Fatal("sweep with the bucket down succeeded")
		}
	}
}
