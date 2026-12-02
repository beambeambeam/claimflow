// Package system implements the liveness and readiness operations (SDS §4.3).
package system

import (
	"context"
	"fmt"
	"time"

	"github.com/beambeambeam/claimflow/apps/api/internal/api"
	"github.com/beambeambeam/claimflow/apps/api/internal/db"
	"github.com/beambeambeam/claimflow/apps/api/internal/httperr"
)

// readyTimeout bounds the database and bucket checks, so a probe gets an answer while either hangs.
const readyTimeout = 2 * time.Second

// Bucket is the receipt bucket the readiness check reaches.
type Bucket interface {
	Ping(ctx context.Context) error
}

// Handler implements the system operations of api.StrictServerInterface.
type Handler struct {
	version string
	queries *db.Queries
	bucket  Bucket
}

// NewHandler returns a Handler that reports version and checks the database through queries and the receipt bucket.
func NewHandler(version string, queries *db.Queries, bucket Bucket) Handler {
	return Handler{version: version, queries: queries, bucket: bucket}
}

// GetHealth reports that the process runs. It never uses the database.
func (h Handler) GetHealth(context.Context, api.GetHealthRequestObject) (api.GetHealthResponseObject, error) {
	return api.GetHealth200JSONResponse{Status: api.HealthStatusOk, Version: h.version}, nil
}

// GetReady reports whether the database answers a query and the receipt bucket is reachable.
func (h Handler) GetReady(ctx context.Context, _ api.GetReadyRequestObject) (api.GetReadyResponseObject, error) {
	ctx, cancel := context.WithTimeout(ctx, readyTimeout)
	defer cancel()

	if _, err := h.queries.CheckReady(ctx); err != nil {
		return nil, fmt.Errorf("check database: %w: %w", httperr.ErrUnavailable, err)
	}

	if err := h.bucket.Ping(ctx); err != nil {
		return nil, fmt.Errorf("check receipt bucket: %w: %w", httperr.ErrUnavailable, err)
	}

	return api.GetReady200JSONResponse{Status: api.ReadyStatusOk}, nil
}
