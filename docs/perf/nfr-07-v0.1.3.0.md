> **F10-TEST-12 evidence.** The timed run against the deployed final release, `v0.1.3.0`.

- **Release:** tag `v0.1.3.0`, commit `c3468eb` (`feat: add a landing page and carry its look across the app`); `/api/v1/health` reports that SHA
- **Instance:** Cloud Run service `claimflow` in `asia-southeast1` (revision `claimflow-00032-w4w`), Cloud SQL PostgreSQL, after Deploy demo (run 48793250808)
- **Data:** the base seed and `seed-load` already on the deployed database, with no reset: 65 `SUBMITTED` load claims were assigned to rev.malee before the run (read-only count), and the run approved 20 of them
- **Client:** the Bun script on a developer machine in Thailand, over the public internet to the `run.app` URL
- **Command:** `bun run perf -- --base-url https://claimflow-5bcxewbqkq-as.a.run.app --rounds 20`, with `SEED_USER_PASSWORD` in the environment

# NFR-07 timed run

- Base URL: https://claimflow-5bcxewbqkq-as.a.run.app
- Time: 2026-12-11T15:30:41.514Z
- API version: c3468eba46e0e4a8b356c67a00632936965ce8f3
- Percentiles: p50 and p95 by nearest rank
- Rounds: 20 timed, after 1 warm-up round that is not counted
- Result: PASS, overall p95 403.5 ms (limit 1000 ms)

| Request | Count | p50 (ms) | p95 (ms) | max (ms) |
| --- | --: | --: | --: | --: |
| POST /auth/login (req.anan) | 20 | 396.0 | 436.0 | 465.0 |
| POST /auth/login (rev.malee) | 20 | 395.1 | 417.2 | 430.1 |
| POST /auth/login (fin.wanida) | 20 | 397.2 | 413.3 | 507.0 |
| GET /auth/me | 20 | 53.4 | 67.0 | 83.0 |
| GET /claims?scope=mine | 20 | 60.9 | 75.8 | 76.5 |
| GET /claims?scope=review | 20 | 63.4 | 81.6 | 83.6 |
| GET /claims?scope=finance | 20 | 59.9 | 87.3 | 90.9 |
| GET /claims?scope=all | 20 | 59.8 | 70.6 | 78.9 |
| GET /claims?scope=all (status, category, range, q) | 20 | 62.3 | 87.4 | 110.2 |
| GET /claims/{id} | 20 | 67.7 | 98.0 | 114.4 |
| POST /claims/{id}/approve | 20 | 84.8 | 101.8 | 102.2 |
| GET /reports/summary | 20 | 64.9 | 83.3 | 109.1 |
| GET /reports/summary (range) | 20 | 64.6 | 120.1 | 168.9 |
| **Overall** | 260 | 67.6 | 403.5 | 507.0 |
