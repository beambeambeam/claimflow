package storage_test

import (
	"cmp"
	"errors"
	"net/url"
	"slices"
	"testing"
	"time"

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

	if _, err := store.List(t.Context(), "receipts/"); err == nil {
		t.Fatal("List error = nil, want an error")
	}
}

// List returns the objects under the prefix with the time each was written.
func TestListReturnsTheObjectsUnderThePrefix(t *testing.T) {
	at := time.Date(2026, 11, 5, 3, 0, 0, 0, time.UTC)
	server := storagetest.StartAt(t, at)
	server.Put(t, "receipts/a", "image/png", []byte("a"))
	server.Advance(time.Hour)
	server.Put(t, "receipts/b", "image/png", []byte("b"))
	server.Put(t, "other/c", "image/png", []byte("c"))

	listed, err := server.Store().List(t.Context(), "receipts/")
	if err != nil {
		t.Fatalf("List: %v", err)
	}

	want := []storage.Listed{{Key: "receipts/a", LastModified: at}, {Key: "receipts/b", LastModified: at.Add(time.Hour)}}
	if !slices.EqualFunc(listed, want, func(got, want storage.Listed) bool {
		return got.Key == want.Key && got.LastModified.Equal(want.LastModified)
	}) {
		t.Fatalf("List = %+v, want %+v", listed, want)
	}
}

// Signed URLs name the public host, the one the browser reaches, when it is set, and the emulator host otherwise
// (F-11 §1.7).
func TestSignedURLsNameThePublicHost(t *testing.T) {
	server := storagetest.Start(t)

	for _, public := range []string{"", "localhost:4443"} {
		config := server.Config()
		config.PublicHost = public

		store, err := storage.New(t.Context(), &config)
		if err != nil {
			t.Fatalf("New: %v", err)
		}

		upload, err := store.SignPut("receipts/a", "image/png", 10, time.Minute)
		if err != nil {
			t.Fatalf("SignPut: %v", err)
		}

		download, err := store.SignGet("receipts/a", "image/png", "inline", time.Minute)
		if err != nil {
			t.Fatalf("SignGet: %v", err)
		}

		want := cmp.Or(public, server.Host)
		for _, signed := range []string{upload.URL, download} {
			if location, err := url.Parse(signed); err != nil || location.Host != want || location.Scheme != "http" {
				t.Fatalf("signed URL %q, want http on host %s", signed, want)
			}
		}
	}
}
