package storage_test

import (
	"errors"
	"testing"

	"github.com/beambeambeam/claimflow/apps/api/internal/storage"
	"github.com/beambeambeam/claimflow/apps/api/internal/storage/storagetest"
)

// A missing object is ErrNotFound on both Head and ReadPrefix, so the claim module can tell an unfinished upload apart.
func TestMissingObjectIsNotFound(t *testing.T) {
	store := storagetest.Start(t).Store()

	if _, err := store.Head(t.Context(), "receipts/missing"); !errors.Is(err, storage.ErrNotFound) {
		t.Fatalf("Head error = %v, want ErrNotFound", err)
	}

	if _, err := store.ReadPrefix(t.Context(), "receipts/missing", 512); !errors.Is(err, storage.ErrNotFound) {
		t.Fatalf("ReadPrefix error = %v, want ErrNotFound", err)
	}
}

// An unreachable bucket is an error that is not ErrNotFound.
func TestUnreachableBucketIsAnError(t *testing.T) {
	server := storagetest.New()
	store := server.Store()
	server.Close()

	if _, err := store.Head(t.Context(), "receipts/any"); err == nil || errors.Is(err, storage.ErrNotFound) {
		t.Fatalf("Head error = %v, want an error other than ErrNotFound", err)
	}

	if err := store.Delete(t.Context(), "receipts/any"); err == nil {
		t.Fatal("Delete error = nil, want an error")
	}
}
