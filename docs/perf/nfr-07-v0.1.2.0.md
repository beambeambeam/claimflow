> **F10-TEST-12 evidence.** The timed run against the deployed Sprint 3 release, `v0.1.2.0`.

- **Release:** tag `v0.1.2.0`, commit `8ad0bc4` (`chore: release Sprint 3 (#140)`); `/api/v1/health` reports that SHA
- **Instance:** Cloud Run service `claimflow` in `asia-southeast1`, Cloud SQL PostgreSQL, after Deploy demo (run 47662685979, attempt 2)
- **Data:** the base seed and `seed-load` (240 load claims), loaded on the deployed database by the `claimflow-migrate` job (execution `claimflow-migrate-swgrx`) just before the run
- **Client:** the Bun script on a developer machine in Thailand, over the public internet to the `run.app` URL
- **Command:** `bun run perf -- --base-url https://claimflow-5bcxewbqkq-as.a.run.app --rounds 20`, with `SEED_USER_PASSWORD` from Secret Manager in the environment

# NFR-07 timed run

- Base URL: https://claimflow-5bcxewbqkq-as.a.run.app
- Time: 2026-12-06T16:24:36.351Z
- API version: 8ad0bc477f1a849d12d15808dbdd2fc924e33f4b
- Percentiles: p50 and p95 by nearest rank
- Rounds: 20 timed, after 1 warm-up round that is not counted
- Result: PASS, overall p95 363.6 ms (limit 1000 ms)

| Request | Count | p50 (ms) | p95 (ms) | max (ms) |
| --- | --: | --: | --: | --: |
| POST /auth/login (req.anan) | 20 | 357.7 | 373.1 | 374.7 |
| POST /auth/login (rev.malee) | 20 | 350.9 | 370.0 | 380.6 |
| POST /auth/login (fin.wanida) | 20 | 351.1 | 365.0 | 365.8 |
| GET /auth/me | 20 | 43.4 | 47.5 | 70.8 |
| GET /claims?scope=mine | 20 | 50.1 | 58.3 | 66.8 |
| GET /claims?scope=review | 20 | 49.6 | 55.1 | 60.3 |
| GET /claims?scope=finance | 20 | 48.8 | 53.0 | 59.4 |
| GET /claims?scope=all | 20 | 50.7 | 57.0 | 60.6 |
| GET /claims?scope=all (status, category, range, q) | 20 | 51.5 | 61.6 | 73.1 |
| GET /claims/{id} | 20 | 53.5 | 58.8 | 65.0 |
| POST /claims/{id}/approve | 20 | 61.8 | 71.3 | 71.7 |
| GET /reports/summary | 20 | 51.7 | 62.9 | 77.5 |
| GET /reports/summary (range) | 20 | 50.0 | 57.7 | 59.5 |
| **Overall** | 260 | 52.7 | 363.6 | 380.6 |
