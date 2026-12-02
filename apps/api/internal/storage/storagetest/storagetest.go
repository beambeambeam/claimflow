// Package storagetest runs an in-process GCS bucket for tests, with fake-gcs-server's fakestorage (F-11 contract §6).
// fake-gcs-server checks neither signatures nor the length range, so a test checks a signed URL's parts, then writes
// the object itself.
package storagetest

import (
	"context"
	"net"
	"net/http/httptest"
	"strconv"
	"testing"
	"time"

	"github.com/fsouza/fake-gcs-server/fakestorage"

	"github.com/beambeambeam/claimflow/apps/api/internal/storage"
)

// Bucket is the name of the test bucket.
const Bucket = "claimflow-receipts"

// Server is one fake GCS server with the Bucket.
type Server struct {
	// Host is the host:port the Store calls, as `gcs:4443` inside compose.
	Host string
	// PublicHost is the same listener under another name, the one signed URLs name, as `localhost:4443` for the
	// browser. fake-gcs-server serves path-style object requests only on it, as in compose.
	PublicHost string
	fake       *fakestorage.Server
	http       *httptest.Server
	// at is the fixed write time of a Server from StartAt, and zero on the wall clock.
	at time.Time
}

// New starts a Server on the wall clock. The caller closes it.
func New() *Server {
	return newAt(time.Time{})
}

// StartAt starts a Server whose objects are written at the fixed time at, until Advance moves it. It stops when the
// test ends.
func StartAt(t *testing.T, at time.Time) *Server {
	t.Helper()

	server := newAt(at)
	t.Cleanup(server.Close)

	return server
}

// newAt starts a Server that writes objects at at, or at the wall-clock time when at is zero. The listener comes
// first, because the public host names its port.
func newAt(at time.Time) *Server {
	listener := httptest.NewUnstartedServer(nil)
	host := listener.Listener.Addr().String()
	public := "localhost:" + strconv.Itoa(listener.Listener.Addr().(*net.TCPAddr).Port)

	fake, err := fakestorage.NewServerWithOptions(fakestorage.Options{NoListener: true, Scheme: "http", PublicHost: public})
	if err != nil { // coverage-ignore
		panic(err)
	}
	fake.CreateBucketWithOpts(fakestorage.CreateBucketOpts{Name: Bucket})

	listener.Config.Handler = fake.HTTPHandler()
	listener.Start()

	return &Server{Host: host, PublicHost: public, fake: fake, http: listener, at: at}
}

// Advance moves the clock of a Server from StartAt. A Server from New or Start has no clock to move.
func (s *Server) Advance(by time.Duration) {
	s.at = s.at.Add(by)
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
	return storage.Config{Bucket: Bucket, EmulatorHost: s.Host, PublicHost: s.PublicHost}
}

// Store returns a Store on the Server.
func (s *Server) Store() *storage.Store {
	config := s.Config()

	store, err := storage.New(context.Background(), &config)
	if err != nil { // coverage-ignore
		panic(err)
	}

	return store
}

// Close stops the Server, so the bucket stops answering.
func (s *Server) Close() {
	s.http.Close()
}

// Put writes an object as the browser's signed PUT would.
func (s *Server) Put(t *testing.T, key, contentType string, body []byte) {
	t.Helper()

	s.fake.CreateObject(fakestorage.Object{
		ObjectAttrs: fakestorage.ObjectAttrs{BucketName: Bucket, Name: key, ContentType: contentType, Created: s.at, Updated: s.at},
		Content:     body,
	})
}

// Has reports whether the object at key exists.
func (s *Server) Has(t *testing.T, key string) bool {
	t.Helper()

	_, err := s.fake.GetObject(Bucket, key)

	return err == nil
}
