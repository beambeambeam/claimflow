# Defects, Limitations, and Technical Debt

- **Product:** ClaimFlow – Department Expense Reimbursement System
- **Final release:** `v0.1.3.0` (`c3468eb`), deployed on Cloud Run
- **Last updated:** 2026-12-12

This register lists every defect found by independent UAT, by the Lab 7 change, and by our own release checks, with its fix and re-test. It then lists known limitations and technical debt. Results on the final release are in `docs/traceability.md` (Final release checks, FV-01 to FV-15).

Severity follows the UAT handoffs: **critical** (a core journey or data is lost or wrong, no workaround), **major** (a rule or journey is wrong and the user may not notice), **minor** (confusing or cosmetic; the rule still holds). A critical or major defect blocks acceptance until it is fixed and re-tested.

---

## 1. Blockers

None open. No defect is open on `v0.1.3.0`. The open issues are #144 (UAT tracking; every finding is closed) and #122 (the Sprint 3 report).

## 2. Defects

| ID | Found by, on | Severity | Affected behaviour | Fix | Fix version | Re-test | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| DEF-01 | Lab 6 UAT, Queue team (`MacOverlorD`), #86, on `eed7b27` | Minor | FR-02, NFR-08, F02-AC-12: a title, purpose, line-item description, or receipt reference of only spaces was accepted, and the claim was stored blank | PR #92 (`6474b95`): non-blank `pattern` in `openapi.yaml` and the same check in the New Claim form. Regression tests: `TestF02TEST18ShapeViolationsAre400` and F02-TEST-19 `refuses text fields of only spaces the same as empty ones and sends no request` | `bb5a0d1` (Lab 6 release, PR #93; first tag `v0.1.0.0`) | Queue team, `bb5a0d1`, 2026-11-22: PASS (UI and direct `POST`). Regression on `v0.1.3.0`: FV-01 | Closed |
| DEF-02 | Lab 6 UAT, Queue team (`MacOverlorD`), #87, on `eed7b27` | Major | FR-02, F02-AC-13: a double-click on **Submit** could create two identical claims | PR #91 (`f498f49`): Submit is busy for the whole submit, and a second click does nothing. Regression test: F02-TEST-19 `sends one request when Submit is double-clicked` | `bb5a0d1` (PR #93; first tag `v0.1.0.0`) | Queue team, `bb5a0d1`, 2026-11-22: PASS (3 double-clicks and 3 clicks in one tick, one claim each). Regression on `v0.1.3.0`: FV-01 | Closed |
| DEF-03 | Own Sprint 2 release check, after `main` (Lab 7) merged into `sprint-2` | Minor | BR-04, F06-AC-11: after L7/01 the Return button stayed enabled with a reason under 10 characters, while Reject was disabled. The server still refused the short reason | `45bf736` (red `1b15ac7`): Return is disabled below the minimum, as Reject is | `v0.1.1.0` | F06-TEST-13 in CI on `bd7c196`; on `v0.1.3.0`: FV-01 | Closed |
| DEF-04 | Own Sprint 2 README check on `a4a2314` | Minor | Setup: `bun run dev` could not start the API on Windows | `33ade04`: a Windows build entry in `.air.toml` | `v0.1.1.0` | `/api/v1/ready` 200 with air on Windows (Sprint 2 release checks) | Closed |
| DEF-05 | Own E2E run of F09-TEST-13 on `sprint-3` | Minor | F-02, F-09: after a submit, the **New Claim** header link kept the confirmation, so a second claim found no form | #120 (F-10/02): red `c57c7ac`, green `89a362f` | `v0.1.2.0` | F09-TEST-13 PASS at `50200ad` and in the Sprint 3 release checks; on `v0.1.3.0`: FV-02 | Closed |
| DEF-06 | Own E2E run of F11-TEST-15 on the compose stack, F-11/04 | Major (local stack only; found before release) | FR-15, F11-AC-04: `complete` answered 409 on fake-gcs-server, because the API read the object path-style on a host the emulator does not serve | `68e8b77` (PR #134): read objects through the JSON API | `v0.1.2.0` | F11-TEST-15 PASS on the compose stack at `68e8b77`; deployed upload F11-TEST-25 PASS on `v0.1.2.0`; on `v0.1.3.0`: FV-02 | Closed |
| DEF-07 | Own Sprint 3 release check on `e5bbee3` | Minor | Documentation: `README.md` and `apps/api/README.md` said `seed` adds nine claims; since F-08 it adds ten | #138: both say ten | `v0.1.2.0` | Sprint 3 release checks: `seed` adds 10 claims | Closed |
| DEF-08 | Final Sprint 3 UAT, Queue team, #148, on `2c72202` (CF-UAT-02 steps 7–8) | Minor | NFR-08, BR-06, F02-AC-13: the "Claim total cannot be more than 50,000.00 THB." banner stayed after the total was back within the limit | #152 (`916af3b`); new F02-TEST-19 case, fails on the base `2c72202`, passes with the fix | `v0.1.2.1` (`64be479`) | `MacOverlorD`, `c3468eb`, 2026-12-11: CF-UAT-02 11/11 steps PASS | Closed |
| DEF-09 | Final Sprint 3 UAT, Queue team (`MacOverlorD`, author of #151), #151, on `2c72202` (CF-UAT-14 step 9) | Minor | NFR-08, F10-AC-08: typing To before From on Summary showed the date control's own message, not "The end date must be on or after the start date." The range was refused in both cases | #152 (`15de283`, `b91df9a`); new F10-TEST-08 case, fails on the base `2c72202`, passes with the fix | `v0.1.2.1` (`64be479`) | `MacOverlorD`, `c3468eb`, 2026-12-11: CF-UAT-14 steps 8–10 PASS | Closed |
| DEF-10 | CI `govulncheck` on every branch, 2026-12-11 | Major (security) | NFR-09 gate: Go 1.27.4 standard-library vulnerabilities GO-2026-7037, 7038, 7039, 7049, 7051, and 7052 were published, and `govulncheck` failed the `api` job | #154: Go 1.27.5 and `golang.org/x/net` v0.64.0 | `v0.1.3.0` | FV-01: `govulncheck` finds no vulnerabilities on `c3468eb` | Closed |

The #144 run summary says "Independent UAT by Max_Verstappen". "Max_Verstappen" is the display name used by the GitHub user `MacOverlorD`, who posted that summary. It is not a third tester.

Findings that are not defects:

| Finding | Classification | Reason | Re-test |
| --- | --- | --- | --- |
| #149, CF-UAT-13 step 2: **Clear filters** is not shown when no filter is set | Not a defect | F-09 §2 says Clear filters is hidden when no filter is set. #153 corrects the handoff step; no app change | `MacOverlorD`, `c3468eb`: the app matches the corrected step |
| #150, CF-UAT-10 step 5: the stale-page toast could not be shown | Not a defect | The claim page reloads when its tab becomes visible again, and both accounts ran in tabs of one window. The server answered 409 and changed nothing. #153 says to keep both windows visible side by side | `MacOverlorD`, `c3468eb`: CF-UAT-10 8/8 steps PASS, toast seen |
| #99, L7/01: reason minimum from 5 to 10 characters | Changed requirement (Lab 7), not a defect | The 5-character minimum matched the accepted Sprint 1 contract. SRS 0.3, F-04 contract 0.8; `docs/labs/lab-07/change-impact.md` | Released in `v0.1.0.0`; on `v0.1.3.0`: FV-01 |

## 3. Known limitations

These are product limits on the final release. None breaks an SRS requirement. The out-of-scope items EX-01 to EX-10 in SRS §3.2 also stay excluded.

| ID | Limitation | Impact | Next action |
| --- | --- | --- | --- |
| L-01 | 12 of the 16 final UAT cases ran on `2c72202`, not on `c3468eb`. Only CF-UAT-02, 10, 13, and 14 were re-tested on the final release | The changes since `2c72202` are #152 (claim form, Summary; both re-tested) and #154 (presentation only), and CI and E2E pass on `c3468eb`. A journey change after the UAT run is still covered only by our own tests | Ask the Queue team to re-run the remaining cases if a later release changes a journey |
| L-02 | Test and UAT data stay in the demo database: the 240 load claims (`CLM-LOAD-*`) and the UAT claims, including the blank and duplicate claims of Lab 6 | Summaries and lists on the demo include this data | Reset the demo database before a real pilot; keep the load data in a separate project |
| L-03 | `deploy/setup.sh` cannot push the image from Cloud Shell (#141) | First-time setup must run from a developer machine with Docker | Document Cloud Shell as unsupported, or build the image with Cloud Build in the script |
| L-04 | Mobile layout is best-effort (AS-01) | Narrow screens are not tested | Add a mobile viewport to the E2E specs if mobile use is needed |
| L-05 | Accounts, roles, and the reporting line change only through seed data or migrations (EX-08) | A new staff member needs a developer | An administration screen is a later feature |
| L-06 | No Lab 6 release tag for `bb5a0d1` (semantic-release found no release-worthy change) | That fix release is identified by its commit only | None; later releases are tagged |

## 4. Technical debt

Design or implementation compromises that make later work harder. None is an unfinished requirement.

| ID | Debt | Why it was taken | Impact | Next action |
| --- | --- | --- | --- | --- |
| DEBT-01 | The Playwright E2E specs run by hand on a local seeded stack before each release, not in CI (#66, Product DoD item 4) | Product DoD 0.3: the course specifications require the E2E journeys to exist, not to run in CI | A journey regression shows up only when someone runs the specs; the evidence depends on a person recording the commit | Run the specs in CI against `docker compose` with `seed` and `seed-load` |
| DEBT-02 | The full web suite times out on a developer machine under load (F01-TEST-20, `draft-workflow.test.tsx`); CI is the reference run | Component tests render whole pages with MSW; CI runs the suite reliably, so the local speed was not addressed | Slow local feedback; a developer cannot trust a local full run | Profile the slowest files, split them, or raise their time limit on purpose |
| DEBT-03 | The New Claim form holds a copy of the BR-06 limit (`maxTotalSatang`) to hide the total banner (#152) | A small UI fix; the server still decides on Submit | A change to BR-06 must touch the API and the web | Publish the limits in the OpenAPI contract and read them in the form |
| DEBT-04 | No server-side idempotency for `POST /claims`; duplicate submits are stopped only in the UI (DEF-02) | SDS §7.2 puts double-submit prevention in the UI, and identical claims can be legitimate | A retry from a second tab or a script can still create a second claim | Accept an `Idempotency-Key` header on `POST /claims` |
| DEBT-05 | The Receipt File sweep (FR-17) is a command an operator runs; it is not scheduled, and it has not run against the production bucket | F-11 §1.10 defines the sweep as a command that exits 0 and says "It is not scheduled." | Abandoned uploads and orphaned objects stay in the bucket until someone runs it | Run `sweep` from a Cloud Scheduler job, as the `claimflow-migrate` job runs `migrate` |
| DEBT-06 | The Go toolchain is pinned to a patch version, and `govulncheck` fails CI as soon as a standard-library advisory is published (DEF-10) | Reproducible builds and a strict security gate | Every branch can turn red with no code change, as on 2026-12-11 | Let Dependabot propose Go toolchain updates, and run `govulncheck` on a schedule |
| DEBT-07 | Process: #154 (the final release, a presentation-only landing page) and #152 (the UAT fixes) went straight to `main` with no issue, no feature contract, and no sprint branch staging. Both were approved by `Kiatisakk` and passed CI | Time before the Final Delivery; #152 fixed UAT defects and #154 changed no route, permission, or API | Breaks the CONTRIBUTING flow (issue, contract, sprint branch, release PR). The change is traceable only by its PR and the notes in the F-02 contract (0.8) and the SDS; there is no ticket or red and green evidence for #154 | Next release: open an issue first, write or amend the contract, merge into the sprint branch, and release through a reviewed release PR. |

## 5. Revision history

| Version | Date | Change | Author |
| --- | --- | --- | --- |
| 1.0 | 2026-12-11 | Register for the final release `v0.1.3.0`: defects from Lab 6, Lab 7, the Sprint 2 and Sprint 3 release checks, and the final Sprint 3 UAT; known limitations; technical debt | 1005 |
| 1.1 | 2026-12-12 | DEF-09 finder corrected to `MacOverlorD`; note on the display name in the #144 summary; DEBT-07 (process: #152 and #154 went straight to `main`) | 1005 |
