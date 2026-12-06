package claim

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/beambeambeam/claimflow/apps/api/internal/db"
	"github.com/beambeambeam/claimflow/apps/api/internal/pgtest"
	"github.com/beambeambeam/claimflow/apps/api/internal/storage/storagetest"
)

var errDeleteFails = errors.New("delete fails")

// failingDelete is a bucket that answers everything except Delete.
type failingDelete struct{ Store }

func (failingDelete) Delete(context.Context, string) error { return errDeleteFails }

var receiptPNG = append([]byte("\x89PNG\r\n\x1a\n"), make([]byte, 24)...)

// readyReceipt creates, uploads, and completes a PNG Receipt File of owner at now, and returns its object key.
func readyReceipt(t *testing.T, service Service, owner Actor, bucket *storagetest.Server) string {
	t.Helper()

	upload, err := service.CreateReceiptFile(t.Context(), owner, ReceiptFileInput{
		Filename: "ticket.png", ContentType: "image/png", Size: int64(len(receiptPNG)),
	})
	if err != nil {
		t.Fatalf("CreateReceiptFile: %v", err)
	}

	key := receiptKey(upload.ID)
	bucket.Put(t, key, "image/png", receiptPNG)

	if _, err := service.CompleteReceiptFile(t.Context(), owner, upload.ID); err != nil {
		t.Fatalf("CompleteReceiptFile: %v", err)
	}

	return key
}

// Complete fails, and keeps the row, when the bucket cannot answer the object check.
func TestCompleteFailsWhenTheBucketIsDown(t *testing.T) {
	pool := pgtest.New(t)
	_, owner := draftOwner(t, pool)
	bucket := storagetest.New()
	service := NewService(pool, bucket.Store(), func() time.Time { return draftNow })

	upload, err := service.CreateReceiptFile(t.Context(), owner, ReceiptFileInput{
		Filename: "ticket.png", ContentType: "image/png", Size: int64(len(receiptPNG)),
	})
	if err != nil {
		t.Fatalf("CreateReceiptFile: %v", err)
	}
	bucket.Close()

	_, err = service.CompleteReceiptFile(t.Context(), owner, upload.ID)
	if err == nil || errors.Is(err, ErrUploadIncomplete) {
		t.Fatalf("CompleteReceiptFile error = %v, want a bucket error", err)
	}

	if _, err := ownReceiptFile(t.Context(), db.New(pool), owner, upload.ID); err != nil {
		t.Fatalf("row after the failed complete: %v", err)
	}
}

// The sweep stops with an error when it cannot delete an object with no row.
func TestSweepFailsWhenAnOrphanObjectDeleteFails(t *testing.T) {
	pool := pgtest.New(t)
	bucket := storagetest.StartAt(t, draftNow)
	bucket.Put(t, receiptPrefix+"orphan", "image/png", receiptPNG)
	service := NewService(pool, failingDelete{bucket.Store()}, func() time.Time { return draftNow.Add(sweepAge + time.Hour) })

	if _, err := service.Sweep(t.Context()); !errors.Is(err, errDeleteFails) {
		t.Fatalf("Sweep error = %v, want errDeleteFails", err)
	}
}

// The sweep stops with an error when it cannot delete the object of a READY row whose object is missing.
func TestSweepFailsWhenAMissingObjectRowDeleteFails(t *testing.T) {
	pool := pgtest.New(t)
	_, owner := draftOwner(t, pool)
	bucket := storagetest.StartAt(t, draftNow)
	now := func() time.Time { return draftNow }
	key := readyReceipt(t, NewService(pool, bucket.Store(), now), owner, bucket)

	if err := bucket.Store().Delete(t.Context(), key); err != nil {
		t.Fatalf("delete the object: %v", err)
	}

	if _, err := NewService(pool, failingDelete{bucket.Store()}, now).Sweep(t.Context()); !errors.Is(err, errDeleteFails) {
		t.Fatalf("Sweep error = %v, want errDeleteFails", err)
	}
}
