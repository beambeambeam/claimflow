// Package storagetest runs an in-process S3 bucket for tests, with gofakes3 (F-11 contract §6). gofakes3 does not
// check signatures, so a test checks a presigned URL's parts, then writes the object itself.
package storagetest

import (
	"bytes"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/johannesboyne/gofakes3"
	"github.com/johannesboyne/gofakes3/backend/s3mem"

	"github.com/beambeambeam/claimflow/apps/api/internal/storage"
)

// Bucket is the name of the test bucket.
const Bucket = "claimflow-receipts"

// Server is one fake S3 server with the Bucket.
type Server struct {
	URL     string
	backend *s3mem.Backend
	http    *httptest.Server
	// clock is the fixed clock of a Server from StartAt, and nil on the wall clock.
	clock gofakes3.TimeSourceAdvancer
}

// New starts a Server on the wall clock. The caller closes it.
func New() *Server {
	return newAt(gofakes3.DefaultTimeSource(), nil)
}

// StartAt starts a Server whose objects are written at the fixed time at, until Advance moves it. It stops when the
// test ends.
func StartAt(t *testing.T, at time.Time) *Server {
	t.Helper()

	clock := gofakes3.FixedTimeSource(at)
	server := newAt(clock, clock)
	t.Cleanup(server.Close)

	return server
}

func newAt(clock gofakes3.TimeSource, advancer gofakes3.TimeSourceAdvancer) *Server {
	backend := s3mem.New(s3mem.WithTimeSource(clock))
	if err := backend.CreateBucket(Bucket); err != nil { // coverage-ignore
		panic(err)
	}

	// Presigned URLs are checked long after they are signed in a test with a fixed clock, so the skew check is off.
	faker := gofakes3.New(backend, gofakes3.WithTimeSkewLimit(0))
	server := httptest.NewServer(faker.Server())

	return &Server{URL: server.URL, backend: backend, http: server, clock: advancer}
}

// Advance moves the clock of a Server from StartAt. A Server from New or Start has no clock to move.
func (s *Server) Advance(by time.Duration) {
	s.clock.Advance(by)
}

// Start starts a Server that stops when the test ends.
func Start(t *testing.T) *Server {
	t.Helper()

	server := New()
	t.Cleanup(server.Close)

	return server
}

// Config is the storage configuration that reaches the Server.
func (s *Server) Config() storage.Config {
	return storage.Config{
		Bucket: Bucket, Region: "ap-southeast-1", Endpoint: s.URL, AccessKeyID: "test", SecretAccessKey: "test",
	}
}

// Store returns a Store on the Server.
func (s *Server) Store() *storage.Store {
	config := s.Config()

	return storage.New(&config)
}

// Close stops the Server, so the bucket stops answering.
func (s *Server) Close() {
	s.http.Close()
}

// Put writes an object as the browser's presigned PUT would.
func (s *Server) Put(t *testing.T, key, contentType string, body []byte) {
	t.Helper()

	_, err := s.backend.PutObject(Bucket, key, map[string]string{"Content-Type": contentType}, bytes.NewReader(body), int64(len(body)), nil)
	if err != nil { // coverage-ignore
		t.Fatalf("put %s: %v", key, err)
	}
}

// Has reports whether the object at key exists.
func (s *Server) Has(t *testing.T, key string) bool {
	t.Helper()

	_, err := s.backend.HeadObject(Bucket, key)

	return err == nil
}
