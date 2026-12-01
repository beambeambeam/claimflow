package claim

import (
	"context"
	"errors"
	"time"

	"github.com/google/uuid"

	"github.com/beambeambeam/claimflow/apps/api/internal/storage"
)

// Store is the S3 bucket as the claim module needs it (F-11 §1.9). internal/storage implements it, so the module never
// imports the AWS SDK.
type Store interface {
	PresignPut(ctx context.Context, key, contentType string, size int64, expires time.Duration) (string, error)
	PresignGet(ctx context.Context, key, contentType, disposition string, expires time.Duration) (string, error)
	Head(ctx context.Context, key string) (storage.Object, error)
	ReadPrefix(ctx context.Context, key string, n int64) ([]byte, error)
	Delete(ctx context.Context, key string) error
}

// Limits of a Receipt File (BR-18).
const (
	// MaxReceiptFileSize is the largest Receipt File, 10 MB.
	MaxReceiptFileSize = 10 * 1024 * 1024
	// MaxReceiptFiles is the most Receipt Files one line item holds.
	MaxReceiptFiles = 5
	// ruleReceipt is the rule ID of every Receipt File field error.
	ruleReceipt = "BR-18"
)

var (
	// ErrReceiptNotFound means no Receipt File has the id.
	ErrReceiptNotFound = errors.New("claim: receipt file not found")
	// ErrUnsupportedType means the declared type is not one of the four Receipt File types (BR-18).
	ErrUnsupportedType = errors.New("claim: unsupported receipt file type")
	// ErrFileTooLarge means the declared size is above MaxReceiptFileSize (BR-18).
	ErrFileTooLarge = errors.New("claim: receipt file too large")
	// ErrUploadIncomplete means complete found no object: the browser's upload did not finish.
	ErrUploadIncomplete = errors.New("claim: receipt file upload incomplete")
	// ErrContentMismatch means the stored object's size, type, or first bytes do not match what was declared.
	ErrContentMismatch = errors.New("claim: receipt file content does not match its type")
	// ErrReceiptAttached means the Receipt File is on a line item, so only an edit of its claim can remove it.
	ErrReceiptAttached = errors.New("claim: receipt file is attached")

	errNotImplemented = errors.New("claim: not implemented")
)

// ReceiptFileInput is what the browser declares about a file before it uploads it.
type ReceiptFileInput struct {
	Filename    string
	ContentType string
	Size        int64
}

// ReceiptUpload is a new Receipt File and the presigned PUT that uploads its bytes.
type ReceiptUpload struct {
	ID          uuid.UUID
	URL         string
	ContentType string
	ExpiresAt   time.Time
}

// ReceiptFile is a READY Receipt File as a line item shows it.
type ReceiptFile struct {
	ID          uuid.UUID
	Filename    string
	ContentType string
	Size        int64
}

// CreateReceiptFile records a new UPLOADING Receipt File for the actor and returns its presigned upload.
func (s Service) CreateReceiptFile(ctx context.Context, actor Actor, in ReceiptFileInput) (ReceiptUpload, error) {
	return ReceiptUpload{}, errNotImplemented
}

// CompleteReceiptFile checks the uploaded object and marks the Receipt File READY.
func (s Service) CompleteReceiptFile(ctx context.Context, actor Actor, id uuid.UUID) (ReceiptFile, error) {
	return ReceiptFile{}, errNotImplemented
}

// DeleteReceiptFile deletes an unattached Receipt File of the actor.
func (s Service) DeleteReceiptFile(ctx context.Context, actor Actor, id uuid.UUID) error {
	return errNotImplemented
}

// ReceiptFileURL returns a presigned download of a Receipt File the actor may see.
func (s Service) ReceiptFileURL(ctx context.Context, actor Actor, id uuid.UUID) (string, error) {
	return "", errNotImplemented
}

// matchesType reports whether the leading bytes of a file are of contentType.
func matchesType(prefix []byte, contentType string) bool {
	return false
}
