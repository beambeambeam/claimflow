# Final Delivery report evidence index

Final Project Delivery (CPE 334, issue #122). Build with `bun run pdf 03` in `docs/reports` (see `docs/reports/AGENTS.md`). The assessed release is `v0.1.3.0` (`c3468eb`), deployed at https://claimflow-5bcxewbqkq-as.a.run.app (revision `claimflow-00032-w4w`). `bun run check-report 03` must print `clean`, and `grep -r TODOEVIDENCE content` must find only the macro definition, before the PDF is submitted.

Regenerate in this order: `render-docs`, `slice-tall`, `capture-diagrams 03 --ref c3468eb...`, `gen-part-lists`, `render-reviews`, `md-to-tex 03` (documents changed after the release; run it again when the docs PR is final), `gen-final-matrix 03`, `go-test 03`, `gen-ac-table 03 --commit c3468eb --web-passed --e2e-passed`, `capture-github 03`, `capture-demo 03` (with `BASE_URL` set to the deployed URL; `DEMO_ONLY=return-dialog` captures only the Return dialog of Demo 2), `pdf 03`.

| Part | Artifact | IDs / version | Result |
| --- | --- | --- | --- |
| Front | `content/00-front.tex` | tag `v0.1.3.0`, commit `c3468eb`, video https://youtu.be/MqGLFjne5t0 | navigation table with page numbers |
| A.1 | `content/a-1-completion.tex`, `content/data/completion-table.tex` (generated) | F-01 to F-11, 169 AC; landing page #154 | 11 features complete; 169 AC met |
| A.2 | `content/a-2-demos.tex`, `demo.ts`, `figures/demo/a0-*`, `j*` | `CLM-2026-000062` to `066` on the deployed `c3468eb`, 12 Dec 03:18-03:20 | 8 demos as expected; earlier run `000053`-`056` and failed attempt `000052` disclosed |
| D.1, D.2, D.4 | `figures/github/ci-run`, `deploy-*`, `release-v0130`, `uat-*` (`capture-github 03`) | CI 48791849106, Deploy 48793250808, v0.1.3.0, UAT comments on #144, #148, #150, #151 | logged-out GitHub pages |
| A.3 | `content/a-3-access.tex`, `content/data/live-check.txt`, `live-check-2.txt` (FV-12, 15/15 as expected, 12 Dec 04:10) | FV-04, 2026-12-11 22:19 (UTC+7) | 401 ×6, 403 ×9, allowed controls 200 |
| B.1 | `content/b-1-history.tex` | releases `v0.0.1.0` to `v0.1.3.0`; contract changes | deviations disclosed (#152, #154 to `main`; PRs #8 to #19 unreviewed) |
| B.2 | `content/b-2-chains.tex`, `figures/github/pr60-*`, `pr129-*` | PR #60 (F-02), PR #129 (F-11) | review, fix, re-review, approve |
| B.3 | `content/b-3-tdd.tex` | red/green per BR; #152 red on base `2c72202` | exceptions disclosed |
| C.1 | `content/c-1-documents.tex`, `content/app-*.tex`, `content/data/md-*.tex` (generated) | SRS 1.0, features 1.2, SDS 1.1, DoD 0.3 (working tree); contracts at `c3468eb` | full documents in the appendices |
| C.2 | `content/c-2-matrix.tex`, `content/data/final-matrix.tex` (generated) | 45 requirements | 45 PASS |
| C.3 | `content/c-3-nfr.tex`, `content/data/nfr-07-final.txt` | NFR-01 to NFR-10; NFR-07 on `claimflow-00032-w4w` | p95 403.5 ms < 1,000 ms; 10 PASS |
| D.1 | `content/d-1-tests.tex`, `content/data/final-go-local.txt`, `final-go-test.txt`, `final-e2e.txt`, `final-e2e-rerun.txt`, `excerpt-*` | CI 48791849106; F08-TEST-03, F08-TEST-08 | Go 719 pass (`-race`), coverage 100%, web 250 pass; E2E 12/12 with `--timeout=90000` (first run 10/12, two 30 s timeouts) |
| D.2 | `content/d-2-uat.tex`, `content/data/md-uat-handoff.tex`, `md-uat-report.tex` (from `docs/sprints/sprint-3/uat/`) | CF-UAT-01 to CF-UAT-16, #144, #148 to #151 | 14 PASS on `2c72202`; 4 findings closed; 4 re-tests PASS on `c3468eb` |
| D.3 | `content/d-3-defects.tex`, `content/data/md-defects.tex` | DEF-01 to DEF-10 | 0 open, no blocker |
| D.4 | `content/d-4-deploy.tex`, `content/data/deploy-evidence.txt`, `durability-gcp.txt`, `f11-deployed-final.txt`, `final-compose.txt`, `final-restart-local.txt` | Deploy demo 48793250808 | smoke PASS ×4; 7/7 claims read back after redeploys; F11-TEST-25 PASS incl. reviewer open on `CLM-2026-000061`; compose and local restart PASS on `c3468eb` |
| D.5 | `content/d-5-dod.tex` | Product DoD 0.3, items 1 to 12 | all met; deviations disclosed |
| E | `content/e-video.tex` | `\videotitle` in `main.tex` | 3:41, unlisted, timestamp index |
| Back | `content/back-matter.tex` | contributions (whole project), AI use, L-01 to L-06, DEBT-01 to DEBT-06 | Beam's Sprint 3 AI-use declaration still to come |
| Appendices | `content/x-appendices.tex` | A to H | complete documents |
