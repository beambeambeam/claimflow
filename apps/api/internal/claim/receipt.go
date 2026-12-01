package claim

import (
	"context"
	"errors"
	"fmt"
	"mime"
	"net/http"
	"slices"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/beambeambeam/claimflow/apps/api/internal/db"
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
	List(ctx context.Context, prefix string) ([]storage.Listed, error)
}

// Limits of a Receipt File (BR-18).
const (
	// MaxReceiptFileSize is the largest Receipt File, 10 MB.
	MaxReceiptFileSize = 10 * 1024 * 1024
	// MaxReceiptFiles is the most Receipt Files one line item holds.
	MaxReceiptFiles = 5
	// receiptPrefix is the start of every Receipt File's object key.
	receiptPrefix = "receipts/"
	// receiptURLExpiry is how long a presigned upload or download works.
	receiptURLExpiry = 5 * time.Minute
	// sniffLength is how many leading bytes the complete check reads, the most http.DetectContentType looks at.
	sniffLength = 512
	// ruleReceipt is the rule ID of every Receipt File field error.
	ruleReceipt = "BR-18"
)

// receiptTypes are the four Receipt File types (BR-18).
var receiptTypes = []string{"image/jpeg", "image/png", "image/webp", "application/pdf"}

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

// CreateReceiptFile records a new UPLOADING Receipt File for the actor and returns its presigned upload (F-11 §1.4).
// A type outside the four is ErrUnsupportedType, an empty file a ValidationError on size, and a file over
// MaxReceiptFileSize ErrFileTooLarge.
func (s Service) CreateReceiptFile(ctx context.Context, actor Actor, in ReceiptFileInput) (ReceiptUpload, error) {
	if !slices.Contains(receiptTypes, in.ContentType) {
		return ReceiptUpload{}, ErrUnsupportedType
	}
	if in.Size < 1 {
		return ReceiptUpload{}, ValidationError{Fields: []FieldError{{Field: "size", Rule: ruleReceipt, Message: "File is empty."}}}
	}
	if in.Size > MaxReceiptFileSize {
		return ReceiptUpload{}, ErrFileTooLarge
	}

	now := s.now()
	id := uuid.Must(uuid.NewV7())
	key := receiptKey(id)

	err := db.New(s.pool).InsertReceiptFile(ctx, db.InsertReceiptFileParams{
		ID: id, ObjectKey: key, UploaderID: actor.ID, Filename: in.Filename, ContentType: in.ContentType,
		SizeBytes: int32(in.Size), Now: timestamptz(now), //nolint:gosec // checked against MaxReceiptFileSize above
	})
	if err != nil { // coverage-ignore
		return ReceiptUpload{}, fmt.Errorf("insert receipt file: %w", err)
	}

	url, err := s.store.PresignPut(ctx, key, in.ContentType, in.Size, receiptURLExpiry)
	if err != nil { // coverage-ignore
		return ReceiptUpload{}, fmt.Errorf("presign upload: %w", err)
	}

	return ReceiptUpload{ID: id, URL: url, ContentType: in.ContentType, ExpiresAt: now.Add(receiptURLExpiry)}, nil
}

// CompleteReceiptFile checks the uploaded object and marks the Receipt File READY (F-11 §1.6). A missing object deletes
// the row and is ErrUploadIncomplete. An object whose size, type, or first bytes do not match deletes the object and
// the row and is ErrContentMismatch. A READY file is returned as it is.
func (s Service) CompleteReceiptFile(ctx context.Context, actor Actor, id uuid.UUID) (ReceiptFile, error) {
	queries := db.New(s.pool)

	row, err := ownReceiptFile(ctx, queries, actor, id)
	if err != nil {
		return ReceiptFile{}, err
	}

	file := ReceiptFile{ID: row.ID, Filename: row.Filename, ContentType: row.ContentType, Size: int64(row.SizeBytes)}
	if row.State == db.ReceiptFileStateREADY {
		return file, nil
	}

	matches, err := s.objectMatches(ctx, &row)
	if errors.Is(err, storage.ErrNotFound) {
		return ReceiptFile{}, errors.Join(ErrUploadIncomplete, deleteRow(ctx, queries, id))
	}
	if err != nil { // coverage-ignore
		return ReceiptFile{}, err
	}

	if !matches {
		if err := s.store.Delete(ctx, row.ObjectKey); err != nil { // coverage-ignore
			return ReceiptFile{}, fmt.Errorf("delete mismatched object: %w", err)
		}

		return ReceiptFile{}, errors.Join(ErrContentMismatch, deleteRow(ctx, queries, id))
	}

	if err := queries.MarkReceiptFileReady(ctx, id); err != nil { // coverage-ignore
		return ReceiptFile{}, fmt.Errorf("mark receipt file ready: %w", err)
	}

	return file, nil
}

// objectMatches reports whether the stored object has the declared size and type and its first bytes are of that
// type. A missing object is storage.ErrNotFound.
func (s Service) objectMatches(ctx context.Context, row *db.GetReceiptFileRow) (bool, error) {
	object, err := s.store.Head(ctx, row.ObjectKey)
	if err != nil {
		return false, fmt.Errorf("head object: %w", err)
	}

	if object.Size != int64(row.SizeBytes) || object.ContentType != row.ContentType {
		return false, nil
	}

	prefix, err := s.store.ReadPrefix(ctx, row.ObjectKey, sniffLength)
	if err != nil { // coverage-ignore
		return false, fmt.Errorf("read object: %w", err)
	}

	return matchesType(prefix, row.ContentType), nil
}

// DeleteReceiptFile deletes an unattached Receipt File of the actor: the row, then the object. An object that fails to
// delete is left for the sweep (F-11 §1.8).
func (s Service) DeleteReceiptFile(ctx context.Context, actor Actor, id uuid.UUID) error {
	queries := db.New(s.pool)

	row, err := ownReceiptFile(ctx, queries, actor, id)
	if err != nil {
		return err
	}
	if row.LineItemID.Valid {
		return ErrReceiptAttached
	}

	deleted, err := queries.DeleteUnattachedReceiptFile(ctx, id)
	if err != nil { // coverage-ignore
		return fmt.Errorf("delete receipt file: %w", err)
	}
	if deleted == 0 { // coverage-ignore
		// A claim save attached the file after it was read.
		return ErrReceiptAttached
	}

	_ = s.store.Delete(ctx, row.ObjectKey) //nolint:errcheck // the sweep deletes an object left behind

	return nil
}

// ReceiptFileURL returns a 5-minute presigned download of a Receipt File the actor may see (F-11 §1.7): an attached
// file when its claim is visible to the actor, an unattached one to its uploader only.
func (s Service) ReceiptFileURL(ctx context.Context, actor Actor, id uuid.UUID) (string, error) {
	queries := db.New(s.pool)

	row, err := findReceiptFile(ctx, queries, id)
	if err != nil {
		return "", err
	}

	if !row.ClaimID.Valid && row.UploaderID != actor.ID {
		return "", ErrForbidden
	}

	if row.ClaimID.Valid {
		claim, err := findClaim(ctx, queries, row.ClaimID.UUID)
		if err != nil { // coverage-ignore
			return "", err
		}
		if !isVisible(actor, claimSubject(&claim)) {
			return "", ErrForbidden
		}
	}

	disposition := mime.FormatMediaType("inline", map[string]string{"filename": row.Filename})

	url, err := s.store.PresignGet(ctx, row.ObjectKey, row.ContentType, disposition, receiptURLExpiry)
	if err != nil { // coverage-ignore
		return "", fmt.Errorf("presign download: %w", err)
	}

	return url, nil
}

// checkReceiptFiles applies the attach rules of F-11 §1.5 to every line item, inside the claim's transaction. It locks
// the files, so a concurrent save cannot attach one twice. claimID is the claim being edited, whose own files may stay
// attached; uuid.Nil on create. Each line item reports its first broken rule.
func checkReceiptFiles(ctx context.Context, queries *db.Queries, actor Actor, claimID uuid.UUID, items []LineItemInput) error {
	var ids []uuid.UUID
	for _, item := range items {
		ids = append(ids, item.ReceiptFileIDs...)
	}
	if len(ids) == 0 {
		return nil
	}

	rows, err := queries.LockReceiptFiles(ctx, ids)
	if err != nil { // coverage-ignore
		return fmt.Errorf("lock receipt files: %w", err)
	}

	files := make(map[uuid.UUID]db.LockReceiptFilesRow, len(rows))
	for _, row := range rows {
		files[row.ID] = row
	}

	var fields []FieldError
	seen := make(map[uuid.UUID]bool, len(ids))
	for i, item := range items {
		if message := attachMessage(actor, claimID, item.ReceiptFileIDs, files, seen); message != "" {
			fields = append(fields, FieldError{Field: fmt.Sprintf("items[%d].receiptFileIds", i), Rule: ruleReceipt, Message: message})
		}
	}
	if len(fields) > 0 {
		return ValidationError{Fields: fields}
	}

	return nil
}

// attachMessage returns the message of the first attach rule that the line item's files break, or "".
func attachMessage(actor Actor, claimID uuid.UUID, ids []uuid.UUID, files map[uuid.UUID]db.LockReceiptFilesRow, seen map[uuid.UUID]bool) string {
	for _, id := range ids {
		file, ok := files[id]
		switch {
		case !ok || file.UploaderID != actor.ID:
			return "Receipt file not found."
		case file.State != db.ReceiptFileStateREADY:
			return "Receipt file has not finished uploading."
		case seen[id] || (file.ClaimID.Valid && file.ClaimID.UUID != claimID):
			return "Receipt file is already attached to another line item."
		}

		seen[id] = true
	}

	if len(ids) > MaxReceiptFiles {
		return "A line item can have at most 5 receipt files."
	}

	return ""
}

// receiptFilesByLine reads the Receipt Files of a claim, keyed by line number.
func receiptFilesByLine(ctx context.Context, queries *db.Queries, claimID uuid.UUID) (map[int][]ReceiptFile, error) {
	rows, err := queries.ListClaimReceiptFiles(ctx, claimID)
	if err != nil { // coverage-ignore
		return nil, fmt.Errorf("list receipt files: %w", err)
	}

	byLine := make(map[int][]ReceiptFile)
	for _, row := range rows {
		line := int(row.LineNo)
		byLine[line] = append(byLine[line], ReceiptFile{ID: row.ID, Filename: row.Filename, ContentType: row.ContentType, Size: int64(row.SizeBytes)})
	}

	return byLine, nil
}

// findReceiptFile reads a Receipt File, or ErrReceiptNotFound.
func findReceiptFile(ctx context.Context, queries *db.Queries, id uuid.UUID) (db.GetReceiptFileRow, error) {
	row, err := queries.GetReceiptFile(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return db.GetReceiptFileRow{}, ErrReceiptNotFound
	}
	if err != nil { // coverage-ignore
		return db.GetReceiptFileRow{}, fmt.Errorf("get receipt file: %w", err)
	}

	return row, nil
}

// ownReceiptFile reads a Receipt File that the actor uploaded. Another member's file is ErrForbidden.
func ownReceiptFile(ctx context.Context, queries *db.Queries, actor Actor, id uuid.UUID) (db.GetReceiptFileRow, error) {
	row, err := findReceiptFile(ctx, queries, id)
	if err != nil {
		return db.GetReceiptFileRow{}, err
	}
	if row.UploaderID != actor.ID {
		return db.GetReceiptFileRow{}, ErrForbidden
	}

	return row, nil
}

// deleteRow deletes a Receipt File row after a failed complete.
func deleteRow(ctx context.Context, queries *db.Queries, id uuid.UUID) error {
	if err := queries.DeleteReceiptFile(ctx, id); err != nil { // coverage-ignore
		return fmt.Errorf("delete receipt file: %w", err)
	}

	return nil
}

// receiptKey is the object key of a Receipt File. It never holds the filename.
func receiptKey(id uuid.UUID) string {
	return receiptPrefix + id.String()
}

// matchesType reports whether the leading bytes of a file sniff as contentType. http.DetectContentType knows the
// signatures of the four types, and PDF needs the %PDF- prefix.
func matchesType(prefix []byte, contentType string) bool {
	return http.DetectContentType(prefix) == contentType
}

// sweepAge is how old an unattached Receipt File or an object with no row must be before the sweep deletes it, so an
// upload in flight is never removed (F-11 §1.10).
const sweepAge = 24 * time.Hour

// SweepReport is what one sweep run did (FR-17).
type SweepReport struct {
	// Files is the count of unattached Receipt Files older than sweepAge it deleted, row and object.
	Files int
	// Objects is the count of objects with no row, older than sweepAge, it deleted.
	Objects int
	// Rows is the count of unattached rows whose object is missing it deleted.
	Rows int
	// Missing are the attached Receipt Files whose object is missing. The sweep never deletes them.
	Missing []MissingObject
}

// MissingObject is an attached Receipt File whose object is gone.
type MissingObject struct {
	ClaimNo string
	FileID  string
}

// Sweep deletes, in order, unattached Receipt Files older than 24 hours, objects with no row older than 24 hours, and
// unattached rows whose object is missing when they are READY, or UPLOADING and older than 24 hours (F-11 §1.10). It
// reports attached rows whose object is missing. A second run deletes nothing.
func (s Service) Sweep(ctx context.Context) (SweepReport, error) {
	cutoff := s.now().Add(-sweepAge)
	queries := db.New(s.pool)

	var report SweepReport

	old, err := queries.ListUnattachedReceiptFilesBefore(ctx, pgtype.Timestamptz{Time: cutoff, Valid: true})
	if err != nil { // coverage-ignore
		return report, fmt.Errorf("list unattached receipt files: %w", err)
	}

	for _, file := range old {
		deleted, err := s.deleteUnattached(ctx, queries, file.ID, file.ObjectKey)
		if err != nil {
			return report, err
		}
		if deleted {
			report.Files++
		}
	}

	// The rows are read before the objects are listed, so a file whose upload completes in between is never taken
	// for a row whose object is missing.
	rows, err := queries.ListSweepReceiptFiles(ctx)
	if err != nil { // coverage-ignore
		return report, fmt.Errorf("list receipt files: %w", err)
	}

	objects, err := s.store.List(ctx, receiptPrefix)
	if err != nil {
		return report, fmt.Errorf("list receipt objects: %w", err)
	}

	keys := make(map[string]bool, len(rows))
	for _, row := range rows {
		keys[row.ObjectKey] = true
	}

	stored := make(map[string]bool, len(objects))
	for _, object := range objects {
		stored[object.Key] = true

		if keys[object.Key] || !object.LastModified.Before(cutoff) {
			continue
		}

		// The bucket answered the list just before, so a test cannot make this delete fail.
		if err := s.store.Delete(ctx, object.Key); err != nil { // coverage-ignore
			return report, fmt.Errorf("delete receipt object: %w", err)
		}
		report.Objects++
	}

	for _, row := range rows {
		if stored[row.ObjectKey] {
			continue
		}

		if row.ClaimNo.Valid {
			report.Missing = append(report.Missing, MissingObject{ClaimNo: row.ClaimNo.String, FileID: row.ID.String()})

			continue
		}

		if row.State != db.ReceiptFileStateREADY && !row.CreatedAt.Time.Before(cutoff) {
			continue
		}

		// The bucket answered the list just before, so a test cannot make this delete fail.
		deleted, err := s.deleteUnattached(ctx, queries, row.ID, row.ObjectKey)
		if err != nil { // coverage-ignore
			return report, err
		}
		if deleted {
			report.Rows++
		}
	}

	return report, nil
}

// deleteUnattached deletes a Receipt File's row while no line item holds it, then its object. It reports false when a
// claim save attached the file first.
func (s Service) deleteUnattached(ctx context.Context, queries *db.Queries, id uuid.UUID, key string) (bool, error) {
	deleted, err := queries.DeleteUnattachedReceiptFile(ctx, id)
	if err != nil { // coverage-ignore
		return false, fmt.Errorf("delete receipt file: %w", err)
	}
	if deleted == 0 { // coverage-ignore
		// A claim save attached the file after it was listed.
		return false, nil
	}

	if err := s.store.Delete(ctx, key); err != nil {
		return true, fmt.Errorf("delete receipt object: %w", err)
	}

	return true, nil
}
