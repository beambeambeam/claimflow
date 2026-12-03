package main

import (
	"bytes"
	"encoding/json"
	"mime"
	"net/http"
	"net/http/httptest"
	"net/url"
	"slices"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/beambeambeam/claimflow/apps/api/internal/api"
	"github.com/beambeambeam/claimflow/apps/api/internal/pgtest"
	"github.com/beambeambeam/claimflow/apps/api/internal/storage/storagetest"
)

// pngBytes and pdfBytes are the smallest bodies whose first bytes sniff as their type.
var (
	pngBytes = append([]byte("\x89PNG\r\n\x1a\n"), make([]byte, 24)...)
	pdfBytes = []byte("%PDF-1.4\n%receipt\n")
	zipBytes = append([]byte("PK\x03\x04"), make([]byte, 28)...)
)

// receiptRequest sends a receipt-files request with the session cookie.
func receiptRequest(t *testing.T, router http.Handler, token, method, path, body string) *httptest.ResponseRecorder {
	t.Helper()

	return draftRequest(t, router, token, method, "/api/v1/receipt-files"+path, "", body)
}

// receiptInput is a ReceiptFileInput body.
func receiptInput(filename, contentType string, size int) string {
	return `{"filename": "` + filename + `", "contentType": "` + contentType + `", "size": ` + strconv.Itoa(size) + `}`
}

// createReceipt starts an upload and returns its ReceiptUpload.
func createReceipt(t *testing.T, router http.Handler, token, filename, contentType string, size int) api.ReceiptUpload {
	t.Helper()

	recorder := receiptRequest(t, router, token, http.MethodPost, "", receiptInput(filename, contentType, size))
	if recorder.Code != http.StatusCreated {
		t.Fatalf("create receipt file status = %d, want 201; body = %s", recorder.Code, recorder.Body)
	}

	var body api.ReceiptUploadEnvelope
	if err := json.Unmarshal(recorder.Body.Bytes(), &body); err != nil {
		t.Fatalf("decode receipt upload: %v", err)
	}

	return body.Data
}

// upload PUTs body to the signed URL with its upload headers, as the browser does.
func upload(t *testing.T, receipt *api.ReceiptUpload, body []byte) {
	t.Helper()

	request, err := http.NewRequestWithContext(t.Context(), http.MethodPut, receipt.UploadUrl, bytes.NewReader(body))
	if err != nil {
		t.Fatalf("build upload: %v", err)
	}
	request.Header.Set("Content-Type", receipt.UploadHeaders.ContentType)
	request.Header.Set("x-goog-content-length-range", receipt.UploadHeaders.XGoogContentLengthRange)

	response, err := http.DefaultClient.Do(request)
	if err != nil {
		t.Fatalf("upload: %v", err)
	}
	defer response.Body.Close()

	if response.StatusCode != http.StatusOK {
		t.Fatalf("upload status = %d, want 200", response.StatusCode)
	}
}

// completeReceipt sends POST /receipt-files/{id}/complete.
func completeReceipt(t *testing.T, router http.Handler, token, id string) *httptest.ResponseRecorder {
	t.Helper()

	return receiptRequest(t, router, token, http.MethodPost, "/"+id+"/complete", "")
}

// readyReceipt creates, uploads, and completes a Receipt File of the user of token, and returns its id.
func readyReceipt(t *testing.T, router http.Handler, token, filename, contentType string, body []byte) string {
	t.Helper()

	receipt := createReceipt(t, router, token, filename, contentType, len(body))
	upload(t, &receipt, body)

	if recorder := completeReceipt(t, router, token, receipt.Id); recorder.Code != http.StatusOK {
		t.Fatalf("complete status = %d, want 200; body = %s", recorder.Code, recorder.Body)
	}

	return receipt.Id
}

// itemWithFiles is itemJSON with receiptFileIds.
func itemWithFiles(ids ...string) string {
	quoted, err := json.Marshal(append([]string{}, ids...))
	if err != nil {
		panic(err)
	}

	return `{"category": "TRAVEL", "description": "Expense", "expenseDate": "2026-11-03", "amount": "100.00", "receiptRef": "REF-1", "receiptFileIds": ` + string(quoted) + `}`
}

// expectReceiptFieldError asserts a 422 with one BR-18 error at field.
func expectReceiptFieldError(t *testing.T, recorder *httptest.ResponseRecorder, status int, code, field, message string) {
	t.Helper()

	decodeProblem(t, recorder, status, code)

	want := []fieldError{{Field: field, Rule: "BR-18", Message: message}}
	if got := problemErrors(t, recorder); !slices.Equal(got, want) {
		t.Fatalf("errors = %+v, want %+v", got, want)
	}
}

// F11-TEST-02 (F11-AC-02): /ready answers 200 while the database and the bucket answer, and 503 once the bucket stops;
// /health never checks the bucket.
func TestF11TEST02ReadyFollowsTheBucket(t *testing.T) {
	bucket := storagetest.Start(t)
	router := newRouter(discardLogger(), testEnv(0), pgtest.New(t), bucket.Store())

	if recorder := get(t, router, "/api/v1/ready"); recorder.Code != http.StatusOK {
		t.Fatalf("ready with bucket = %d %s, want 200", recorder.Code, recorder.Body)
	}

	bucket.Close()

	decodeProblem(t, get(t, router, "/api/v1/ready"), http.StatusServiceUnavailable, "UNAVAILABLE")

	if recorder := get(t, router, "/api/v1/health"); recorder.Code != http.StatusOK {
		t.Fatalf("health without bucket = %d %s, want 200", recorder.Code, recorder.Body)
	}
}

// F11-TEST-03 (F11-AC-03): create checks size and type, and returns a 5-minute signed PUT for receipts/<id> that
// signs Content-Type and x-goog-content-length-range, both also in uploadHeaders. Finance cannot create.
func TestF11TEST03CreateChecksSizeAndType(t *testing.T) {
	pool := pgtest.New(t)
	router := seededClaimRouter(t, pool)
	token := loginAs(t, router, "req.anan")

	expectReceiptFieldError(t, receiptRequest(t, router, token, http.MethodPost, "", receiptInput("r.png", "image/png", 0)),
		http.StatusUnprocessableEntity, "VALIDATION_FAILED", "size", "File is empty.")
	createReceipt(t, router, token, "r.png", "image/png", 1)
	createReceipt(t, router, token, "r.png", "image/png", 10_485_760)
	expectReceiptFieldError(t, receiptRequest(t, router, token, http.MethodPost, "", receiptInput("r.png", "image/png", 10_485_761)),
		http.StatusRequestEntityTooLarge, "FILE_TOO_LARGE", "size", "File must be 10 MB or smaller.")

	createReceipt(t, router, token, "r.pdf", "application/pdf", 100)
	for _, contentType := range []string{"image/heic", "text/plain"} {
		expectReceiptFieldError(t, receiptRequest(t, router, token, http.MethodPost, "", receiptInput("r", contentType, 100)),
			http.StatusUnsupportedMediaType, "UNSUPPORTED_MEDIA_TYPE", "contentType", "File must be a JPEG, PNG, WebP, or PDF.")
	}

	receipt := createReceipt(t, router, token, "  receipt.png  ", "image/png", 2048)
	location, err := url.Parse(receipt.UploadUrl)
	if err != nil {
		t.Fatalf("parse upload URL: %v", err)
	}

	if want := "/" + storagetest.Bucket + "/receipts/" + receipt.Id; location.Path != want {
		t.Fatalf("upload path = %q, want %q", location.Path, want)
	}

	if location.Host != testBucket.PublicHost {
		t.Fatalf("upload host = %q, want %q", location.Host, testBucket.PublicHost)
	}

	query := location.Query()
	if got := query.Get("X-Goog-Expires"); got != "300" {
		t.Fatalf("X-Goog-Expires = %q, want 300", got)
	}

	signed := strings.Split(query.Get("X-Goog-SignedHeaders"), ";")
	if !slices.Contains(signed, "content-type") || !slices.Contains(signed, "x-goog-content-length-range") {
		t.Fatalf("signed headers = %v, want content-type and x-goog-content-length-range", signed)
	}

	if got := receipt.UploadHeaders; got.ContentType != "image/png" || got.XGoogContentLengthRange != "0,2048" {
		t.Fatalf("uploadHeaders = %+v, want Content-Type image/png and x-goog-content-length-range 0,2048", got)
	}

	if want := claimsNow.Add(5 * time.Minute); !receipt.ExpiresAt.Equal(want) {
		t.Fatalf("expiresAt = %v, want %v", receipt.ExpiresAt, want)
	}

	var filename, state string
	if err := pool.QueryRow(t.Context(), "SELECT filename, state FROM receipt_files WHERE id = $1", receipt.Id).Scan(&filename, &state); err != nil {
		t.Fatalf("read receipt file: %v", err)
	}

	if filename != "receipt.png" || state != "UPLOADING" {
		t.Fatalf("stored filename, state = %q, %q, want receipt.png, UPLOADING", filename, state)
	}

	decodeProblem(t, receiptRequest(t, router, loginAs(t, router, "fin.wanida"), http.MethodPost, "", receiptInput("r.png", "image/png", 10)),
		http.StatusForbidden, "FORBIDDEN")
}

// F11-TEST-04 (F11-AC-04): complete marks a matching upload READY, and deletes the row and object of a missing or
// mismatched one. Only the uploader completes, and a second complete is the same 200.
func TestF11TEST04CompleteChecksTheObject(t *testing.T) {
	pool := pgtest.New(t)
	router := seededClaimRouter(t, pool)
	token := loginAs(t, router, "req.anan")

	receipt := createReceipt(t, router, token, "receipt.png", "image/png", len(pngBytes))
	upload(t, &receipt, pngBytes)

	decodeProblem(t, completeReceipt(t, router, loginAs(t, router, "req.ploy"), receipt.Id), http.StatusForbidden, "FORBIDDEN")

	for range 2 {
		recorder := completeReceipt(t, router, token, receipt.Id)
		if recorder.Code != http.StatusOK {
			t.Fatalf("complete status = %d, want 200; body = %s", recorder.Code, recorder.Body)
		}

		var body api.ReceiptFileEnvelope
		if err := json.Unmarshal(recorder.Body.Bytes(), &body); err != nil {
			t.Fatalf("decode receipt file: %v", err)
		}

		want := api.ReceiptFile{Id: receipt.Id, Filename: "receipt.png", ContentType: api.ReceiptFileContentTypePng, Size: int64(len(pngBytes))}
		if body.Data != want {
			t.Fatalf("receipt file = %+v, want %+v", body.Data, want)
		}
	}

	if n := rowCount(t, pool, "SELECT count(*) FROM receipt_files WHERE state = 'READY'"); n != 1 {
		t.Fatalf("READY rows = %d, want 1", n)
	}

	missing := createReceipt(t, router, token, "missing.png", "image/png", len(pngBytes))
	decodeProblem(t, completeReceipt(t, router, token, missing.Id), http.StatusConflict, "CONFLICT")
	expectReceiptGone(t, pool, missing.Id)

	mismatches := map[string]struct {
		declared    int
		contentType string
		body        []byte
	}{
		"wrong size":     {declared: len(pngBytes) + 1, contentType: "image/png", body: pngBytes},
		"wrong type":     {declared: len(pngBytes), contentType: "image/jpeg", body: pngBytes},
		"ZIP bytes":      {declared: len(zipBytes), contentType: "image/png", body: zipBytes},
		"PDF without %%": {declared: len(pngBytes), contentType: "application/pdf", body: pngBytes},
	}
	for name, mismatch := range mismatches {
		t.Run(name, func(t *testing.T) {
			created := createReceipt(t, router, token, "bad.png", mismatch.contentType, mismatch.declared)
			key := "receipts/" + created.Id
			testBucket.Put(t, key, "image/png", mismatch.body)

			expectReceiptFieldError(t, completeReceipt(t, router, token, created.Id), http.StatusUnsupportedMediaType,
				"UNSUPPORTED_MEDIA_TYPE", "contentType", "This file's content does not match its type.")
			expectReceiptGone(t, pool, created.Id)

			if testBucket.Has(t, key) {
				t.Fatalf("object %s still exists", key)
			}
		})
	}

	decodeProblem(t, completeReceipt(t, router, token, "019a5e2c-7b3d-7c41-9f2e-4b8d1a6c3e70"), http.StatusNotFound, "NOT_FOUND")
	decodeProblem(t, completeReceipt(t, router, token, "not-a-uuid"), http.StatusBadRequest, "BAD_REQUEST")
}

// expectReceiptGone asserts that the Receipt File row id no longer exists.
func expectReceiptGone(t *testing.T, pool *pgxpool.Pool, id string) {
	t.Helper()

	if n := rowCount(t, pool, "SELECT count(*) FROM receipt_files WHERE id = '"+id+"'"); n != 0 {
		t.Fatalf("receipt file %s rows = %d, want 0", id, n)
	}
}

// F11-TEST-05 (F11-AC-05): POST /claims attaches READY files of the requester, up to 5 per line item, and any broken
// attach rule is a 422 BR-18 on that line item that saves nothing.
func TestF11TEST05CreateClaimAttachesReceiptFiles(t *testing.T) {
	pool := pgtest.New(t)
	router := seededClaimRouter(t, pool)
	token := loginAs(t, router, "req.anan")

	ready := make([]string, 0, 6)
	for range 6 {
		ready = append(ready, readyReceipt(t, router, token, "r.png", "image/png", pngBytes))
	}
	uploading := createReceipt(t, router, token, "r.png", "image/png", len(pngBytes)).Id
	others := readyReceipt(t, router, loginAs(t, router, "req.ploy"), "r.png", "image/png", pngBytes)

	attached := readyReceipt(t, router, token, "r.png", "image/png", pngBytes)
	if recorder := postClaim(t, router, token, claimBodyWith(itemWithFiles(attached))); recorder.Code != http.StatusCreated {
		t.Fatalf("attach status = %d, want 201; body = %s", recorder.Code, recorder.Body)
	}

	const field = "items[1].receiptFileIds"
	failures := map[string]struct {
		ids     []string
		message string
	}{
		"unknown":          {[]string{"019a5e2c-7b3d-7c41-9f2e-4b8d1a6c3e70"}, "Receipt file not found."},
		"malformed":        {[]string{"not-a-uuid"}, "Receipt file not found."},
		"another member's": {[]string{others}, "Receipt file not found."},
		"uploading":        {[]string{uploading}, "Receipt file has not finished uploading."},
		"attached":         {[]string{attached}, "Receipt file is already attached to another line item."},
		"twice":            {[]string{ready[0], ready[0]}, "Receipt file is already attached to another line item."},
		"six":              {ready, "A line item can have at most 5 receipt files."},
	}
	for name, failure := range failures {
		t.Run(name, func(t *testing.T) {
			before := rowCount(t, pool, "SELECT count(*) FROM claims")

			body := claimBodyWith(itemWithFiles() + ", " + itemWithFiles(failure.ids...))
			expectReceiptFieldError(t, postClaim(t, router, token, body), http.StatusUnprocessableEntity, "VALIDATION_FAILED", field, failure.message)

			if after := rowCount(t, pool, "SELECT count(*) FROM claims"); after != before {
				t.Fatalf("claims = %d, want %d", after, before)
			}

			if n := rowCount(t, pool, "SELECT count(*) FROM receipt_files WHERE line_item_id IS NOT NULL"); n != 1 {
				t.Fatalf("attached files = %d, want 1", n)
			}
		})
	}

	t.Run("one item in another line item", func(t *testing.T) {
		body := claimBodyWith(itemWithFiles(ready[0]) + ", " + itemWithFiles(ready[0]))
		expectReceiptFieldError(t, postClaim(t, router, token, body), http.StatusUnprocessableEntity, "VALIDATION_FAILED",
			field, "Receipt file is already attached to another line item.")
	})

	if recorder := postClaim(t, router, token, claimBodyWith(itemWithFiles(ready[:5]...)+", "+itemJSON("MEALS", "2026-11-03", "10.00"))); recorder.Code != http.StatusCreated {
		t.Fatalf("five files status = %d, want 201; body = %s", recorder.Code, recorder.Body)
	}

	if n := rowCount(t, pool, "SELECT count(*) FROM receipt_files WHERE line_item_id IS NOT NULL"); n != 6 {
		t.Fatalf("attached files = %d, want 6", n)
	}

	missingRef := strings.Replace(itemWithFiles(ready[5]), `"receiptRef": "REF-1", `, "", 1)
	decodeProblem(t, postClaim(t, router, token, claimBodyWith(missingRef)), http.StatusBadRequest, "BAD_REQUEST")
}

// F11-TEST-06 (F11-AC-06): GET /claims/{id} lists each line item's Receipt Files in upload order, and [] for none.
func TestF11TEST06ClaimDetailListsReceiptFiles(t *testing.T) {
	pool := pgtest.New(t)
	router := seededClaimRouter(t, pool)
	token := loginAs(t, router, "req.anan")

	first := readyReceipt(t, router, token, "first.png", "image/png", pngBytes)
	second := readyReceipt(t, router, token, "second.pdf", "application/pdf", pdfBytes)

	created := expectDraftResponse(t, postClaim(t, router, token, claimBodyWith(itemWithFiles(second, first)+", "+itemJSON("MEALS", "2026-11-03", "10.00"))), http.StatusCreated)
	claim := expectDraftResponse(t, draftRequest(t, router, token, http.MethodGet, "/api/v1/claims/"+created.Id, "", ""), http.StatusOK)

	want := []api.ReceiptFile{
		{Id: first, Filename: "first.png", ContentType: api.ReceiptFileContentTypePng, Size: int64(len(pngBytes))},
		{Id: second, Filename: "second.pdf", ContentType: api.ReceiptFileContentTypePdf, Size: int64(len(pdfBytes))},
	}
	if !slices.Equal(claim.Items[0].ReceiptFiles, want) {
		t.Fatalf("items[0].receiptFiles = %+v, want %+v", claim.Items[0].ReceiptFiles, want)
	}

	if claim.Items[1].ReceiptFiles == nil || len(claim.Items[1].ReceiptFiles) != 0 {
		t.Fatalf("items[1].receiptFiles = %#v, want []", claim.Items[1].ReceiptFiles)
	}

	if !slices.Equal(created.Items[0].ReceiptFiles, want) {
		t.Fatalf("created items[0].receiptFiles = %+v, want %+v", created.Items[0].ReceiptFiles, want)
	}
}

// F11-TEST-07 (F11-AC-07): only the uploader deletes an unattached Receipt File, which removes the row and object.
// An attached file is a 409.
func TestF11TEST07UploaderDeletesUnattachedFile(t *testing.T) {
	pool := pgtest.New(t)
	router := seededClaimRouter(t, pool)
	token := loginAs(t, router, "req.anan")

	id := readyReceipt(t, router, token, "r.png", "image/png", pngBytes)

	decodeProblem(t, receiptRequest(t, router, loginAs(t, router, "req.ploy"), http.MethodDelete, "/"+id, ""), http.StatusForbidden, "FORBIDDEN")

	if recorder := receiptRequest(t, router, token, http.MethodDelete, "/"+id, ""); recorder.Code != http.StatusNoContent {
		t.Fatalf("delete status = %d, want 204; body = %s", recorder.Code, recorder.Body)
	}

	expectReceiptGone(t, pool, id)
	if testBucket.Has(t, "receipts/"+id) {
		t.Fatal("object still exists after delete")
	}

	decodeProblem(t, receiptRequest(t, router, token, http.MethodDelete, "/"+id, ""), http.StatusNotFound, "NOT_FOUND")

	attached := readyReceipt(t, router, token, "r.png", "image/png", pngBytes)
	if recorder := postClaim(t, router, token, claimBodyWith(itemWithFiles(attached))); recorder.Code != http.StatusCreated {
		t.Fatalf("attach status = %d, want 201; body = %s", recorder.Code, recorder.Body)
	}

	problem := decodeProblem(t, receiptRequest(t, router, token, http.MethodDelete, "/"+attached, ""), http.StatusConflict, "CONFLICT")
	if problem.Title != "Remove the file from the claim and save first." {
		t.Fatalf("title = %q, want the attached message", problem.Title)
	}

	if !testBucket.Has(t, "receipts/"+attached) {
		t.Fatal("attached object was deleted")
	}

	decodeProblem(t, receiptRequest(t, router, token, http.MethodDelete, "/not-a-uuid", ""), http.StatusBadRequest, "BAD_REQUEST")
}

// contentLocation sends GET /receipt-files/{id}/content and returns the status and the Location header.
func contentLocation(t *testing.T, router http.Handler, token, id string) *httptest.ResponseRecorder {
	t.Helper()

	return receiptRequest(t, router, token, http.MethodGet, "/"+id+"/content", "")
}

// F11-TEST-08 (F11-AC-08): the download is a 302 to a 5-minute signed GET with the stored type and an inline
// disposition that carries the original, non-ASCII filename.
func TestF11TEST08DownloadRedirectsToSignedGet(t *testing.T) {
	pool := pgtest.New(t)
	router := seededClaimRouter(t, pool)
	token := loginAs(t, router, "req.anan")

	const filename = "ใบเสร็จ.pdf"
	id := readyReceipt(t, router, token, filename, "application/pdf", pdfBytes)
	if recorder := postClaim(t, router, token, claimBodyWith(itemWithFiles(id))); recorder.Code != http.StatusCreated {
		t.Fatalf("attach status = %d, want 201; body = %s", recorder.Code, recorder.Body)
	}

	recorder := contentLocation(t, router, token, id)
	if recorder.Code != http.StatusFound {
		t.Fatalf("content status = %d, want 302; body = %s", recorder.Code, recorder.Body)
	}

	location, err := url.Parse(recorder.Header().Get("Location"))
	if err != nil {
		t.Fatalf("parse Location: %v", err)
	}

	query := location.Query()
	if got := query.Get("X-Goog-Expires"); got != "300" {
		t.Fatalf("X-Goog-Expires = %q, want 300", got)
	}

	if got := query.Get("response-content-type"); got != "application/pdf" {
		t.Fatalf("response-content-type = %q, want application/pdf", got)
	}

	disposition, params, err := mime.ParseMediaType(query.Get("response-content-disposition"))
	if err != nil {
		t.Fatalf("parse disposition %q: %v", query.Get("response-content-disposition"), err)
	}

	if disposition != "inline" || params["filename"] != filename {
		t.Fatalf("disposition = %q %v, want inline with filename %s", disposition, params, filename)
	}
}

// F11-TEST-09 (F11-AC-09): an attached file opens for whoever can see its claim, an unattached file only for its
// uploader, and a 403 carries no file data.
func TestF11TEST09DownloadFollowsClaimVisibility(t *testing.T) {
	pool := pgtest.New(t)
	router := seededClaimRouter(t, pool)
	anan := loginAs(t, router, "req.anan")

	attached := readyReceipt(t, router, anan, "r.png", "image/png", pngBytes)
	if recorder := postClaim(t, router, anan, claimBodyWith(itemWithFiles(attached))); recorder.Code != http.StatusCreated {
		t.Fatalf("attach status = %d, want 201; body = %s", recorder.Code, recorder.Body)
	}
	unattached := readyReceipt(t, router, anan, "secret-name.png", "image/png", pngBytes)

	cases := []struct {
		user   string
		id     string
		status int
	}{
		{"req.anan", attached, http.StatusFound},
		{"rev.malee", attached, http.StatusFound},
		{"rev.somchai", attached, http.StatusForbidden},
		{"fin.wanida", attached, http.StatusFound},
		{"req.ploy", attached, http.StatusForbidden},
		{"req.anan", unattached, http.StatusFound},
		{"req.ploy", unattached, http.StatusForbidden},
		{"req.anan", "019a5e2c-7b3d-7c41-9f2e-4b8d1a6c3e70", http.StatusNotFound},
		{"req.anan", "not-a-uuid", http.StatusBadRequest},
	}
	for _, c := range cases {
		t.Run(c.user+" "+c.id, func(t *testing.T) {
			recorder := contentLocation(t, router, loginAs(t, router, c.user), c.id)
			if recorder.Code != c.status {
				t.Fatalf("status = %d, want %d; body = %s", recorder.Code, c.status, recorder.Body)
			}

			if c.status == http.StatusFound {
				return
			}

			if recorder.Header().Get("Location") != "" || strings.Contains(recorder.Body.String(), "secret-name") || strings.Contains(recorder.Body.String(), "receipts/") {
				t.Fatalf("refusal carries file data: Location %q, body %s", recorder.Header().Get("Location"), recorder.Body)
			}
		})
	}
}

// F11-TEST-14 (F11-AC-09): the contract has the four Receipt File operations, so F01-TEST-12 covers them, and only
// create has a route permission.
func TestF11TEST14ReceiptOperationsAreInTheInventory(t *testing.T) {
	spec, err := api.GetSpec()
	if err != nil {
		t.Fatalf("load contract: %v", err)
	}

	operations := map[string]string{
		"POST /receipt-files":               "CreateReceiptFile",
		"POST /receipt-files/{id}/complete": "CompleteReceiptFile",
		"DELETE /receipt-files/{id}":        "DeleteReceiptFile",
		"GET /receipt-files/{id}/content":   "GetReceiptFileContent",
	}
	for route, operationID := range operations {
		method, path, _ := strings.Cut(route, " ")

		item := spec.Paths.Find(path)
		if item == nil || item.GetOperation(method) == nil || item.GetOperation(method).OperationID != operationID {
			t.Errorf("%s is not %s in the contract", route, operationID)
		}
	}

	if got := operationPermissions["CreateReceiptFile"]; got.Resource != "receipt" || got.Action != "create" {
		t.Fatalf("CreateReceiptFile permission = %+v, want receipt:create", got)
	}

	for _, name := range []string{"CompleteReceiptFile", "DeleteReceiptFile", "GetReceiptFileContent"} {
		if _, ok := operationPermissions[name]; ok {
			t.Errorf("%s has a route permission; the claim module checks it", name)
		}
	}
}

// An edit runs the attach rules too, so it cannot attach another member's file.
func TestEditChecksTheAttachRules(t *testing.T) {
	pool := pgtest.New(t)
	router := seededClaimRouter(t, pool)
	token := loginAs(t, router, "req.anan")
	others := readyReceipt(t, router, loginAs(t, router, "req.ploy"), "r.png", "image/png", pngBytes)

	draft := expectDraftResponse(t, draftRequest(t, router, token, http.MethodPost, "/api/v1/claims?draft=true", "", claimBodyWith(itemWithFiles())), http.StatusCreated)

	recorder := draftRequest(t, router, token, http.MethodPut, "/api/v1/claims/"+draft.Id, `"`+strconv.Itoa(draft.Version)+`"`, claimBodyWith(itemWithFiles(others)))
	expectReceiptFieldError(t, recorder, http.StatusUnprocessableEntity, "VALIDATION_FAILED", "items[0].receiptFileIds", "Receipt file not found.")
}
