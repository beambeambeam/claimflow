# Product Definition of Done – Sprint 3

- **Applies to:** every Sprint 3 feature (F-08, F-09, F-10, F-11) and every implementation PR for them. Section 3 reviews the whole product (F-01 to F-11) on the final release
- **Version:** 0.3 · **Last updated:** 2026-12-11

A feature is done only when every item below is true **and** has the evidence named in the right column. A statement from a person or an AI agent that something "works" or "passes" is not evidence. Evidence is a link, a commit ID, a CI run, a file path, or a recorded result that a reviewer can open and check.

Each feature contract adds its own items in section 7 (Feature DoD). Both lists apply. This list is the Sprint 2 Product DoD v0.1 with the Sprint 3 branch and reports, and the NFR-07 evidence in item 4.

## 1. Checklist

| # | Item | Evidence |
| --- | --- | --- |
| 1 | **Behavior implemented.** Every AC in the feature contract is met. Nothing in the contract is left out without a note in item 10. | Merged PR that links the contract and lists its AC IDs. |
| 2 | **Contract first.** The contract (and any revision) was merged before the implementation PR. | `git log --oneline -- docs/sprints/sprint-3/<feature>.md` shows the contract commit before the implementation commits. |
| 3 | **Planned tests executed.** Every TEST row in the STS is implemented and run at its stated level. Manual tests are run and recorded. | Test file and test name per TEST ID in `docs/traceability.md` (Actual test column); manual results recorded with the commit ID they ran on. |
| 4 | **Meaningful tests passing.** Unit, integration, and component tests pass in CI on the merge commit. E2E (Playwright) specs pass on a local seeded stack before each release. Go coverage is 100% (`bun run test:coverage` in `apps/api`). Performance (NFR-07) is shown by a timed run on the deployed instance with the load data. Tests check the outcomes in the AC, not only that code runs. Sprint 1 and Sprint 2 tests still pass. | Green CI run linked from the PR; Result and Version columns in `docs/traceability.md` set to `pass` and the commit or tag. For E2E specs, the tested commit is recorded in `docs/traceability.md`. For NFR-07, the timed-run result on the deployed instance is saved with its release tag (F-10 §1.9). CI runs on pull requests and on `main`, not on pushes to `sprint-3`, so the run is the last one of the PR, whose head has the same tree as its squash commit. |
| 5 | **TDD for rule work.** For business rules (BR-xx), the failing test was committed before the code that makes it pass. | Commit IDs of the red test and the green implementation, noted for the D2 report (F-08) or the final report (F-09, F-10). |
| 6 | **Review and integration complete.** The PR is reviewed and approved by the other student, merged into the integration branch with a squash merge, and `bun run check` passes at the root. | PR approval, the squash commit on `sprint-3`, and the required CI checks (`code_quality`, `test`, `api`, `build`, `image`) green on the PR's last run (see item 4). |
| 7 | **Access rules verified.** Every new protected endpoint returns 401 without a session and 403 for a role or user without access (NFR-02). | Integration test names for the 401 and 403 cases, and the route inventory test (F01-TEST-12) green. |
| 8 | **Setup and documents current.** `README`, `.env.example`, OpenAPI file, migrations, seed, and `docs/traceability.md` match the merged code. A new developer can run the app from the README. | Diff in the PR; the README steps run on a clean checkout. |
| 9 | **No secrets committed.** No passwords, keys, or tokens in Git (NFR-04). | F01-TEST-18 result recorded for the tested commit (tracked `.env` files and secret scan). |
| 10 | **Incomplete work disclosed.** Any AC not met, test skipped, known bug, or limitation is written down. Nothing is hidden or marked done when it is not. | "Known limitations" in the PR body and in the D2 or final report; a follow-up issue for each item. |

## 2. When a contract changes

If an AC or test changes after implementation starts, add a row to the contract's revision history with the reason. Do not rewrite earlier versions. Update `docs/traceability.md` in the same PR.

## 3. Product Definition of Done review (v0.1.3.0)

Reviewed on 2026-12-11 against the final release `v0.1.3.0` (`c3468eb`), for every feature F-01 to F-11. Items 1 to 10 are the checklist above. Items 11 and 12 add the product-level checks of the Final Delivery specification §3.4: independent acceptance and deployment. FV-xx refers to the final release checks in `docs/traceability.md`.

| # | Item | Evidence on `v0.1.3.0` | Status |
| --- | --- | --- | --- |
| 1 | Behavior implemented | All 45 SRS requirements (FR-01 to FR-17, BR-01 to BR-18, NFR-01 to NFR-10) have a Final result in `docs/traceability.md`: 45 PASS, 0 FAIL, 0 SKIPPED, 0 INCOMPLETE. Every feature F-01 to F-11 is released (`docs/features.md` §1.3). Approved changes are in: L7/01 (BR-04, 10 to 500 characters), F-08 two-stage approval, and F-11 Receipt Files on GCS (ADR-0002) | Met |
| 2 | Contract first | The F-08, F-09, and F-10 contracts merged on 2026-11-25 (#111) and their code on 2026-11-27; the F-11 contract merged on 2026-12-01 (#123) and its code on 2026-12-02. Sprint 1 and Sprint 2 follow their own DoD. The UAT fix #152 revised the F-02 contract (0.8) in the same PR as the code; it changed a UI state, not an AC or a test ID. #154 changes presentation only and has no contract | Met |
| 3 | Planned tests executed | 207 planned tests in the F-01 to F-11 contracts. The 196 automated ones exist at `c3468eb` under the names in `docs/traceability.md`; the 11 manual ones are recorded with the version they ran on. Exception: F10-TEST-07, F10-TEST-11, and F11-TEST-23 were not re-run on `c3468eb`, and F11-TEST-01 only in part; each is recorded with its own version (`docs/traceability.md`, manual checks) | Met with exception |
| 4 | Meaningful tests passing | FV-01: CI run 48791849106 on `c3468eb`, Go 719 tests with `-race`, coverage 100% (1,610/1,610), web 250 tests in 30 files, no failures or skips. FV-02: E2E 12 of 12 tests pass in 11 spec files, but only with the per-test timeout raised to 90 s; at the default 30 s, two tests failed by timeout (F04-TEST-24 and F07-TEST-12) and passed when re-run alone. FV-08: NFR-07 timed run on the deployed `v0.1.3.0`, p95 403.5 ms against 1,000 ms (`docs/perf/nfr-07-v0.1.3.0.md`) | Met with exception (E2E needed a 90 s per-test timeout) |
| 5 | TDD for rule work | Red and green commits for each BR are in the test-result tables of `docs/traceability.md`. The exceptions are recorded there: tests that passed when written because the behaviour already existed (for example F06-TEST-10, BR-07 on resubmission, checked by mutation only; F11-TEST-16, attach rules) | Met, with the recorded exceptions |
| 6 | Review and integration complete | Every feature PR was approved by the other student and squash-merged into its sprint branch; each sprint reached `main` through a reviewed release PR (Sprint 3: #140, approved by `beambeambeam`). After the release, #152 (`v0.1.2.1`) and #154 (`v0.1.3.0`) went to `main` directly, each approved by `Kiatisakk`. The required checks pass on `c3468eb` (FV-01) | Met |
| 7 | Access rules verified | F01-TEST-12 covers every operation in `openapi.yaml` (FV-01). On the deployed release, 6 anonymous requests get 401 and 9 forbidden role or ownership requests get 403, including the Sprint 3 endpoints (FV-04); 5 more 401 and 6 more 403 on endpoints added after Sprint 1 (FV-12) | Met |
| 8 | Setup and documents current | `README.md`, `.env.example`, `openapi.yaml`, migrations, and seed were checked on a clean clone in the Sprint 3 release checks (`e5bbee3`), and `docker compose up --build` with only the `.env.example` values passes again on `c3468eb` (FV-09). `docs/srs.md`, `docs/system-sds.md`, and `docs/features.md` are at their final versions for `v0.1.3.0`; `docs/defects-and-debt.md` lists defects and debt. The final documents were updated in docs PR #<docs-PR> | Met |
| 9 | No secrets committed | FV-06: F01-TEST-18 on `c3468eb`; Gitleaks over `v0.1.2.0..c3468eb` finds only a commit SHA | Met |
| 10 | Incomplete work disclosed | `docs/traceability.md` Final result column; `docs/defects-and-debt.md` (no open defect or blocker; limitations L-01 to L-06; debt DEBT-01 to DEBT-07). The one unmet item is stated in the F-08 contract: F08-TEST-18 was planned to ship in a D2 candidate release, but no D2 candidate was released from `sprint-3`, so F-08 reached `main` in the Sprint 3 release v0.1.3.0 instead; the E2E test itself passes on c3468eb (FV-02) | Met |
| 11 | Independent acceptance | FV-07: the Queue team ran 16 cases on `2c72202`; the four findings are closed; CF-UAT-02, 10, 13, and 14 were re-tested on `c3468eb` and pass. The other 12 cases were not re-run on `c3468eb` (L-01) | Met with exception (12 of 16 UAT cases not re-run on `c3468eb`, L-01) |
| 12 | Deployed and durable | FV-03: Deploy demo run 48793250808 deploys `c3468eb` and its smoke test passes. FV-05: data written for `v0.1.2.0` is read back after the `v0.1.2.1` and `v0.1.3.0` redeploys | Met |

**Product decision:** done on `v0.1.3.0`. No open defect or blocker; the remaining limitations and debt are in `docs/defects-and-debt.md`.

## 4. Revision history

| Version | Date | Change | Author |
| --- | --- | --- | --- |
| 0.1 | 2026-11-25 | Sprint 3 Product DoD, from Sprint 2 v0.1: branch `sprint-3`, D2 and final reports, Sprint 1 and Sprint 2 tests must still pass, NFR-07 timed run in item 4 | beambeambeam |
| 0.2 | 2026-11-25 | Review on #111: item 6 lists the `image` check, as `CONTRIBUTING.md` requires | beambeambeam |
| 0.3 | 2026-12-11 | "Applies to" lists F-11, which joined Sprint 3 on 2026-11-28; section 3 adds the Product DoD review on the final release `v0.1.3.0` | 1005 |
