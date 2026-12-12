// F08-TEST-08 (F08-AC-07, BR-01, BR-02): only a Finance Officer who is not the requester makes a final decision. The
// assigned reviewer, another reviewer, and the owner get 403, and so does a Finance Officer on her own claim.
func TestF08TEST08OnlyFinanceMakesTheFinalDecision(t *testing.T) {
	pool := pgtest.New(t)
	router := seededClaimRouter(t, pool)
	id, version := pendingFinanceClaim(t, router)
	before := readState(t, pool, id)

	for _, username := range []string{"rev.malee", "rev.somchai", "req.anan"} {
		token := loginAs(t, router, username)

		for _, action := range []string{"final-approve", "final-reject"} {
			recorder := decide(t, router, token, id, action, ifMatch(version), `{"comment": "Budget code is wrong"}`)
			decodeProblem(t, recorder, http.StatusForbidden, "FORBIDDEN")
		}
	}

	if after := readState(t, pool, id); after != before {
		t.Fatalf("claim = %+v, want %+v", after, before)
	}

	// Finance cannot create claims and fin.wanida has no reviewer, so the test stores rev.prasert's claim, which is
	// assigned to her, and swaps the two: she becomes the requester (BR-01).
	stored := storedClaim(t, pool, "rev.prasert", "PENDING_FINANCE", claimsNow.Add(-time.Hour))
	if _, err := pool.Exec(t.Context(),
		`UPDATE claims SET requester_id = assigned_reviewer_id, assigned_reviewer_id = requester_id WHERE id = $1`, stored); err != nil {
		t.Fatalf("make the claim fin.wanida's: %v", err)
	}

	own := stored.String()
	for _, action := range []string{"final-approve", "final-reject"} {
		recorder := decide(t, router, loginAs(t, router, "fin.wanida"), own, action, ifMatch(0), `{"comment": "Budget code is wrong"}`)
		decodeProblem(t, recorder, http.StatusForbidden, "FORBIDDEN")
	}
}
