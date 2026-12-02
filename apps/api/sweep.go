package main

import (
	"context"
	"fmt"
	"io"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/beambeambeam/claimflow/apps/api/internal/claim"
	"github.com/beambeambeam/claimflow/apps/api/internal/storage"
)

// sweep runs `api sweep` (F-11 §1.10, FR-17): it deletes abandoned Receipt Files and objects, then prints the count of
// each kind and every attached file whose object is missing.
func sweep(ctx context.Context, databaseURL string, cfg *storage.Config, now func() time.Time, out io.Writer) error {
	pool, err := pgxpool.New(ctx, databaseURL)
	if err != nil {
		return fmt.Errorf("connect to database: %w", err)
	}
	defer pool.Close()

	store, err := storage.New(ctx, cfg)
	if err != nil { // coverage-ignore
		return fmt.Errorf("storage client: %w", err)
	}

	report, err := claim.NewService(pool, store, now).Sweep(ctx)
	if err != nil {
		return fmt.Errorf("sweep: %w", err)
	}

	fmt.Fprintf(out, "Unattached files deleted: %d\nObjects with no row deleted: %d\nRows with no object deleted: %d\n",
		report.Files, report.Objects, report.Rows)
	for _, missing := range report.Missing {
		fmt.Fprintf(out, "Attached file with no object: %s %s\n", missing.ClaimNo, missing.FileID)
	}

	return nil
}
