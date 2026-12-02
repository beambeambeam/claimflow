package main

import (
	"bytes"
	"errors"
	"strings"
	"testing"

	"github.com/beambeambeam/claimflow/apps/api/internal/pgtest"
)

const (
	authMigration    = "00001_auth.sql"
	claimsMigration  = "00002_claims.sql"
	filterMigration  = "00003_claim_filters.sql"
	receiptMigration = "00004_receipt_files.sql"
)

func runMigrate(t *testing.T, databaseURL, command string) string {
	t.Helper()

	var out bytes.Buffer
	if err := migrate(t.Context(), databaseURL, []string{command}, &out); err != nil {
		t.Fatalf("migrate %s: %v", command, err)
	}

	return out.String()
}

// Every migration rolls back to an empty database and applies again (F-02 DoD: 00002_claims.sql runs down and up;
// F-09 DoD: 00003_claim_filters.sql runs down and up; F-11: 00004_receipt_files.sql runs down and up).
func TestMigrateDownStatusUp(t *testing.T) {
	databaseURL := pgtest.New(t).Config().ConnString()

	if out := runMigrate(t, databaseURL, "status"); !strings.Contains(out, "applied "+receiptMigration) {
		t.Fatalf("status = %q, want %s applied", out, receiptMigration)
	}

	for _, migration := range []string{receiptMigration, filterMigration, claimsMigration, authMigration} {
		if out := runMigrate(t, databaseURL, "down"); out != "rolled back "+migration+"\n" {
			t.Fatalf("down = %q, want %s rolled back", out, migration)
		}
	}

	if out := runMigrate(t, databaseURL, "status"); !strings.Contains(out, "pending "+authMigration) ||
		!strings.Contains(out, "pending "+claimsMigration) || !strings.Contains(out, "pending "+filterMigration) ||
		!strings.Contains(out, "pending "+receiptMigration) {
		t.Fatalf("status = %q, want every migration pending", out)
	}

	want := "applied " + authMigration + "\napplied " + claimsMigration + "\napplied " + filterMigration + "\napplied " + receiptMigration + "\n"
	if out := runMigrate(t, databaseURL, "up"); out != want {
		t.Fatalf("up = %q, want %q", out, want)
	}
}

func TestMigrateUsage(t *testing.T) {
	for _, args := range [][]string{nil, {"sideways"}, {"up", "extra"}} {
		err := migrate(t.Context(), "postgres://claimflow@127.0.0.1:1/claimflow", args, &bytes.Buffer{})
		if !errors.Is(err, errMigrateUsage) {
			t.Fatalf("migrate(%q) = %v, want usage error", args, err)
		}
	}
}

func TestMigrateUnreachableDatabase(t *testing.T) {
	for _, command := range []string{"up", "down", "status"} {
		err := migrate(t.Context(), "postgres://claimflow@127.0.0.1:1/claimflow?connect_timeout=1", []string{command}, &bytes.Buffer{})
		if err == nil || !strings.Contains(err.Error(), "migrate "+command) {
			t.Fatalf("migrate %s = %v, want an error", command, err)
		}
	}
}
