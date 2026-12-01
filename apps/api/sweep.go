package main

import (
	"context"
	"errors"
	"io"
	"time"

	"github.com/beambeambeam/claimflow/apps/api/internal/storage"
)

// sweep runs `api sweep` (F-11 §1.10).
func sweep(_ context.Context, _ string, _ *storage.Config, _ func() time.Time, _ io.Writer) error {
	return errors.New("sweep: not implemented")
}
