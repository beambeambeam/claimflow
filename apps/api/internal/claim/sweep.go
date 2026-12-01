package claim

import (
	"context"
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/beambeambeam/claimflow/apps/api/internal/db"
)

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
		return false, nil
	}

	if err := s.store.Delete(ctx, key); err != nil {
		return true, fmt.Errorf("delete receipt object: %w", err)
	}

	return true, nil
}
