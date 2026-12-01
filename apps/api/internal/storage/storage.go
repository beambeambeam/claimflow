// Package storage is the S3 bucket of the Receipt Files (ADR-0002, SDS §1.4.1). It wraps aws-sdk-go-v2 so that no
// feature imports the SDK: the claim module reaches it through its own small Store interface, and system readiness
// through Ping.
package storage

import (
	"context"
	"errors"
	"fmt"
	"io"
	"time"

	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/credentials"
	"github.com/aws/aws-sdk-go-v2/service/s3"
	"github.com/aws/smithy-go"
)

// ErrNotFound means the bucket has no object at the key.
var ErrNotFound = errors.New("storage: object not found")

// Config locates the bucket. Endpoint is empty for AWS, where the SDK uses the regional endpoint; set, it turns on
// path-style addressing, as RustFS needs. PublicEndpoint is the endpoint that presigned URLs are signed for, the one
// the browser reaches; empty, it is Endpoint.
type Config struct {
	Bucket          string
	Region          string
	Endpoint        string
	PublicEndpoint  string
	AccessKeyID     string
	SecretAccessKey string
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

// Store is the bucket. Its methods take object keys, never URLs.
type Store struct {
	bucket  string
	client  *s3.Client
	presign *s3.PresignClient
}

// New returns the Store of cfg. It does not connect: the first call does.
func New(cfg *Config) *Store {
	public := cfg.PublicEndpoint
	if public == "" {
		public = cfg.Endpoint
	}

	return &Store{
		bucket:  cfg.Bucket,
		client:  newClient(cfg, cfg.Endpoint),
		presign: s3.NewPresignClient(newClient(cfg, public)),
	}
}

// newClient builds an S3 client for endpoint. Both clients compute and check checksums only when an operation
// requires them, so a presigned PUT carries no checksum header that the browser would have to send.
func newClient(cfg *Config, endpoint string) *s3.Client {
	return s3.New(s3.Options{
		Region:                     cfg.Region,
		Credentials:                credentials.NewStaticCredentialsProvider(cfg.AccessKeyID, cfg.SecretAccessKey, ""),
		RequestChecksumCalculation: aws.RequestChecksumCalculationWhenRequired,
		ResponseChecksumValidation: aws.ResponseChecksumValidationWhenRequired,
	}, func(options *s3.Options) {
		if endpoint != "" {
			options.BaseEndpoint = aws.String(endpoint)
			options.UsePathStyle = true
		}
	})
}

// Ping checks that the bucket answers.
func (s *Store) Ping(ctx context.Context) error {
	if _, err := s.client.HeadBucket(ctx, &s3.HeadBucketInput{Bucket: &s.bucket}); err != nil {
		return fmt.Errorf("head bucket: %w", err)
	}

	return nil
}

// PresignPut returns a URL that uploads the object at key until expires has passed. The URL signs contentType and
// size, so the upload must send exactly those Content-Type and Content-Length headers.
func (s *Store) PresignPut(ctx context.Context, key, contentType string, size int64, expires time.Duration) (string, error) {
	request, err := s.presign.PresignPutObject(ctx, &s3.PutObjectInput{
		Bucket: &s.bucket, Key: &key, ContentType: &contentType, ContentLength: &size,
	}, s3.WithPresignExpires(expires))
	if err != nil { // coverage-ignore
		return "", fmt.Errorf("presign put: %w", err)
	}

	return request.URL, nil
}

// PresignGet returns a URL that downloads the object at key until expires has passed. The response carries
// contentType and the Content-Disposition disposition, whatever the object's own headers are.
func (s *Store) PresignGet(ctx context.Context, key, contentType, disposition string, expires time.Duration) (string, error) {
	request, err := s.presign.PresignGetObject(ctx, &s3.GetObjectInput{
		Bucket: &s.bucket, Key: &key, ResponseContentType: &contentType, ResponseContentDisposition: &disposition,
	}, s3.WithPresignExpires(expires))
	if err != nil { // coverage-ignore
		return "", fmt.Errorf("presign get: %w", err)
	}

	return request.URL, nil
}

// Head returns the object at key, or ErrNotFound.
func (s *Store) Head(ctx context.Context, key string) (Object, error) {
	output, err := s.client.HeadObject(ctx, &s3.HeadObjectInput{Bucket: &s.bucket, Key: &key})
	if err != nil {
		return Object{}, fmt.Errorf("head object: %w", notFound(err))
	}

	return Object{
		Size:        aws.ToInt64(output.ContentLength),
		ContentType: aws.ToString(output.ContentType),
	}, nil
}

// ReadPrefix returns up to the first n bytes of the object at key, or ErrNotFound.
func (s *Store) ReadPrefix(ctx context.Context, key string, n int64) ([]byte, error) {
	output, err := s.client.GetObject(ctx, &s3.GetObjectInput{
		Bucket: &s.bucket, Key: &key, Range: aws.String(fmt.Sprintf("bytes=0-%d", n-1)),
	})
	if err != nil {
		return nil, fmt.Errorf("get object: %w", notFound(err))
	}
	defer output.Body.Close()

	prefix, err := io.ReadAll(io.LimitReader(output.Body, n))
	if err != nil { // coverage-ignore
		return nil, fmt.Errorf("read object: %w", err)
	}

	return prefix, nil
}

// List returns every object whose key starts with prefix.
func (s *Store) List(ctx context.Context, prefix string) ([]Listed, error) {
	var listed []Listed

	pages := s3.NewListObjectsV2Paginator(s.client, &s3.ListObjectsV2Input{Bucket: &s.bucket, Prefix: &prefix})
	for pages.HasMorePages() {
		page, err := pages.NextPage(ctx)
		if err != nil {
			return nil, fmt.Errorf("list objects: %w", err)
		}

		for _, object := range page.Contents {
			listed = append(listed, Listed{Key: aws.ToString(object.Key), LastModified: aws.ToTime(object.LastModified)})
		}
	}

	return listed, nil
}

// Delete deletes the object at key. A missing object is not an error.
func (s *Store) Delete(ctx context.Context, key string) error {
	if _, err := s.client.DeleteObject(ctx, &s3.DeleteObjectInput{Bucket: &s.bucket, Key: &key}); err != nil {
		return fmt.Errorf("delete object: %w", err)
	}

	return nil
}

// notFound turns the SDK's missing-object errors into ErrNotFound. HeadObject has no body, so its error is the bare
// NotFound code; GetObject answers NoSuchKey.
func notFound(err error) error {
	var apiErr smithy.APIError
	if errors.As(err, &apiErr) && (apiErr.ErrorCode() == "NotFound" || apiErr.ErrorCode() == "NoSuchKey") {
		return ErrNotFound
	}

	return err
}
