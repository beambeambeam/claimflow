// Package storage is the GCS bucket of the Receipt Files (ADR-0002, SDS §1.4.1). It wraps cloud.google.com/go/storage
// so that no feature imports the client: the claim module reaches it through its own small Store interface, and
// system readiness through Ping.
package storage

import (
	"context"
	"errors"
	"fmt"
	"io"
	"strconv"
	"time"

	"cloud.google.com/go/storage"
	"google.golang.org/api/iterator"
	"google.golang.org/api/option"
)

// ErrNotFound means the bucket has no object at the key.
var ErrNotFound = errors.New("storage: object not found")

// pingPrefix is where Ping lists, the claim module's receiptPrefix. The runtime service account may list objects but not read bucket metadata.
const pingPrefix = "receipts/"

// maxAttempts bounds the client's retries, which otherwise last until the context ends, so a bucket that is down fails a
// call after a few tries.
const maxAttempts = 3

// expirySlack keeps a signed URL's whole-second expiry at the asked duration: the client truncates the time left on
// its own clock, which runs a little after ours.
const expirySlack = time.Second / 2

// Config locates the bucket. EmulatorHost is the host:port of fake-gcs-server, and empty in production, where the
// client uses Application Default Credentials and signs as the runtime service account. PublicHost is the host that
// signed URLs name, the one the browser reaches; empty, it is EmulatorHost.
type Config struct {
	Bucket       string
	EmulatorHost string
	PublicHost   string
}

// Object is what the bucket knows about one object.
type Object struct {
	Size        int64
	ContentType string
}

// Listed is one object of a List.
type Listed struct {
	Key          string
	LastModified time.Time
}

// Upload is a signed PUT and the headers it signs. The upload must send the headers as they are.
type Upload struct {
	URL                string
	ContentType        string
	ContentLengthRange string
}

// Store is the bucket. Its methods take object keys, never URLs.
type Store struct {
	bucket *storage.BucketHandle
	// sign holds what every signed URL shares: on the emulator, a dummy signer for the public host.
	sign storage.SignedURLOptions
}

// New returns the Store of cfg. It does not connect: the first call does.
func New(ctx context.Context, cfg *Config) (*Store, error) {
	sign := storage.SignedURLOptions{Scheme: storage.SigningSchemeV4}

	var options []option.ClientOption
	if cfg.EmulatorHost != "" {
		// fake-gcs-server serves the XML API's path-style reads only on its public host, so reads go through the JSON API.
		options = append(options,
			option.WithEndpoint("http://"+cfg.EmulatorHost+"/storage/v1/"), option.WithoutAuthentication(), storage.WithJSONReads())

		public := cfg.PublicHost
		if public == "" {
			public = cfg.EmulatorHost
		}

		// fake-gcs-server checks no signature, so a fixed signer stands in for the service account.
		sign.GoogleAccessID = "emulator@claimflow.local"
		sign.SignBytes = func([]byte) ([]byte, error) { return []byte("emulator"), nil }
		sign.Hostname = public
		sign.Insecure = true
		sign.Style = storage.PathStyle()
	}

	client, err := storage.NewClient(ctx, options...)
	if err != nil { // coverage-ignore
		return nil, fmt.Errorf("storage client: %w", err)
	}
	client.SetRetry(storage.WithMaxAttempts(maxAttempts))

	return &Store{bucket: client.Bucket(cfg.Bucket), sign: sign}, nil
}

// Ping checks that the bucket answers by listing at most one object.
func (s *Store) Ping(ctx context.Context) error {
	objects := s.bucket.Objects(ctx, &storage.Query{Prefix: pingPrefix})
	objects.PageInfo().MaxSize = 1

	if _, err := objects.Next(); err != nil && !errors.Is(err, iterator.Done) {
		return fmt.Errorf("list objects: %w", err)
	}

	return nil
}

// SignPut returns a URL that uploads the object at key until expires has passed. The URL signs contentType and a
// length range of 0 to size, so the bucket rejects a larger body.
func (s *Store) SignPut(key, contentType string, size int64, expires time.Duration) (Upload, error) {
	upload := Upload{ContentType: contentType, ContentLengthRange: "0," + strconv.FormatInt(size, 10)}

	options := s.options("PUT", expires)
	options.ContentType = contentType
	options.Headers = []string{"x-goog-content-length-range:" + upload.ContentLengthRange}

	url, err := s.bucket.SignedURL(key, &options)
	if err != nil { // coverage-ignore
		return Upload{}, fmt.Errorf("sign put: %w", err)
	}

	upload.URL = url

	return upload, nil
}

// SignGet returns a URL that downloads the object at key until expires has passed. The response carries contentType
// and the Content-Disposition disposition, whatever the object's own headers are.
func (s *Store) SignGet(key, contentType, disposition string, expires time.Duration) (string, error) {
	options := s.options("GET", expires)
	options.QueryParameters = map[string][]string{
		"response-content-type":        {contentType},
		"response-content-disposition": {disposition},
	}

	url, err := s.bucket.SignedURL(key, &options)
	if err != nil { // coverage-ignore
		return "", fmt.Errorf("sign get: %w", err)
	}

	return url, nil
}

// options returns the Store's signing options for method, expiring after expires.
func (s *Store) options(method string, expires time.Duration) storage.SignedURLOptions {
	options := s.sign
	options.Method = method
	options.Expires = time.Now().Add(expires + expirySlack)

	return options
}

// Head returns the object at key, or ErrNotFound.
func (s *Store) Head(ctx context.Context, key string) (Object, error) {
	attrs, err := s.bucket.Object(key).Attrs(ctx)
	if err != nil {
		return Object{}, fmt.Errorf("object attributes: %w", notFound(err))
	}

	return Object{Size: attrs.Size, ContentType: attrs.ContentType}, nil
}

// ReadPrefix returns up to the first n bytes of the object at key, or ErrNotFound.
func (s *Store) ReadPrefix(ctx context.Context, key string, n int64) ([]byte, error) {
	reader, err := s.bucket.Object(key).NewRangeReader(ctx, 0, n)
	if err != nil {
		return nil, fmt.Errorf("read object: %w", notFound(err))
	}
	defer reader.Close()

	prefix, err := io.ReadAll(io.LimitReader(reader, n))
	if err != nil { // coverage-ignore
		return nil, fmt.Errorf("read object: %w", err)
	}

	return prefix, nil
}

// List returns every object whose key starts with prefix.
func (s *Store) List(ctx context.Context, prefix string) ([]Listed, error) {
	var listed []Listed

	objects := s.bucket.Objects(ctx, &storage.Query{Prefix: prefix})
	for {
		attrs, err := objects.Next()
		if errors.Is(err, iterator.Done) {
			return listed, nil
		}
		if err != nil {
			return nil, fmt.Errorf("list objects: %w", err)
		}

		listed = append(listed, Listed{Key: attrs.Name, LastModified: attrs.Updated})
	}
}

// Delete deletes the object at key. A missing object is not an error.
func (s *Store) Delete(ctx context.Context, key string) error {
	if err := s.bucket.Object(key).Delete(ctx); err != nil && !errors.Is(err, storage.ErrObjectNotExist) {
		return fmt.Errorf("delete object: %w", err)
	}

	return nil
}

// notFound turns the client's missing-object error into ErrNotFound.
func notFound(err error) error {
	if errors.Is(err, storage.ErrObjectNotExist) {
		return ErrNotFound
	}

	return err
}
