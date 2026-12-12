// F08-TEST-03 (F08-AC-02, BR-09): a claim of exactly 10,000.00 needs one approval; one of 10,000.01 goes to Finance.
func TestF08TEST03ThresholdIsMoreThanTenThousand(t *testing.T) {
	pool := pgtest.New(t)
	router := seededClaimRouter(t, pool)
	malee := loginAs(t, router, "rev.malee")

	for _, test := range []struct {
		amount, status string
		decided        bool
	}{
		{"10000.00", "APPROVED", true},
		{"10000.01", "PENDING_FINANCE", false},
	} {
		id, version := submittedOf(t, router, "req.anan", claimOfAmounts(test.amount))
		approved := decodeClaim(t, decide(t, router, malee, id, "approve", ifMatch(version), ""))

		if approved.Data.Status != test.status || (approved.Data.DecidedAt != "") != test.decided {
			t.Fatalf("%s: status %s, decidedAt %q; want %s, decided %t",
				test.amount, approved.Data.Status, approved.Data.DecidedAt, test.status, test.decided)
		}
	}
}
