# Sprint 3 – final UAT results, triage, fixes, and retest

The record of the Sprint 3 final UAT after the handoff. The cases and the handoff are in [`uat-handoff.md`](uat-handoff.md). The format follows the [Lab 6 report](../../../labs/lab-06/uat-report.md). The tracking issue is #144.

The Queue team (`MacOverlorD`, `TauForge`) tests ClaimFlow. Student names and IDs are in the PDF only. This document uses GitHub logins.

The first run was on 10 December 2026 and the retests on 11 December 2026. The rows below come from the testers' records on #144 and on each `[UAT]` issue.

## 1. Versions

| Item | Commit | Cloud Run revision | Notes |
| --- | --- | --- | --- |
| Sprint 3 baseline | `v0.1.2.0` = `8ad0bc4` | – | Sprint 3 release (#140) |
| Version at handoff | `2c72202` | `claimflow-00028-7dx` | Docs only since `v0.1.2.0` (#142, #143); no change under `apps` or `deploy` ([handoff §1.2](uat-handoff.md#12-product-and-version)) |
| Tested version | `2c72202` | `claimflow-00028-7dx` | First run, 10 Dec, recorded by the tester from `/api/v1/health`. The next deploy (`fff48dd`) started at 14:35 (UTC+7), after the run was reported at 14:17 |
| Fix release | `v0.1.2.1` = `64be479` | `claimflow-00031-9hv` | #152, fixes for #148 and #151 |
| Retested version | `v0.1.3.0` = `c3468eb` | `claimflow-00032-w4w` | Final release (#154). It carries the #152 fixes and changes only presentation on top of them |

## 2. Results

First run by `MacOverlorD` (Queue team), 10 December 2026, on `2c72202`: 16 cases run, 14 PASS, 1 FAIL, 1 PASS with one step not shown (#144). "As expected" means the tester recorded the case as PASS with no finding; the expected results are the ones in the [handoff cases](uat-handoff.md#3-cases).

| Case | Tester | Date and time (UTC+7) | Version | Actual result | Result |
| --- | --- | --- | --- | --- | --- |
| CF-UAT-01 | MacOverlorD | 2026-12-10 | `2c72202` | As expected | PASS |
| CF-UAT-02 | MacOverlorD | 2026-12-10 | `2c72202` | Every rule message as expected. At steps 7–8 the `Claim total cannot be more than 50,000.00 THB.` banner stayed after the total was back within the limit, until the next Submit (#148, minor) | PASS |
| CF-UAT-03 | MacOverlorD | 2026-12-10 | `2c72202` | As expected | PASS |
| CF-UAT-04 | MacOverlorD | 2026-12-10 | `2c72202` | As expected | PASS |
| CF-UAT-05 | MacOverlorD | 2026-12-10 | `2c72202` | As expected | PASS |
| CF-UAT-06 | MacOverlorD | 2026-12-10 | `2c72202` | As expected | PASS |
| CF-UAT-07 | MacOverlorD | 2026-12-10 | `2c72202` | As expected | PASS |
| CF-UAT-08 | MacOverlorD | 2026-12-10 | `2c72202` | As expected | PASS |
| CF-UAT-09 | MacOverlorD | 2026-12-10 | `2c72202` | As expected | PASS |
| CF-UAT-10 | MacOverlorD | 2026-12-10 | `2c72202` | Steps 1–4 and 6–8 as expected. Step 5: the stale-page toast was not seen in the UI, because the first tab reloaded when the tester switched back to it; the server answered the stale decision with 409, as expected (#150) | PASS except step 5 |
| CF-UAT-11 | MacOverlorD | 2026-12-10 | `2c72202` | As expected | PASS |
| CF-UAT-12 | MacOverlorD | 2026-12-10 | `2c72202` | As expected | PASS |
| CF-UAT-13 | MacOverlorD | 2026-12-10 | `2c72202` | As expected, except step 2: Clear filters was not shown before any filter was set, while the handoff expected it (#149) | PASS |
| CF-UAT-14 | MacOverlorD | 2026-12-10 | `2c72202` | Step 9: typing a To date before the From date showed the date control's `Enter a date on or after 2026-01-31` instead of `The end date must be on or after the start date.` (#151, minor) | FAIL |
| CF-UAT-15 | MacOverlorD | 2026-12-10 | `2c72202` | As expected | PASS |
| CF-UAT-16 | MacOverlorD | 2026-12-10 | `2c72202` | As expected | PASS |

## 3. Findings and triage

Each finding is a GitHub Issue with a title that starts with `[UAT]` and the label `uat` ([handoff §1.8](uat-handoff.md#18-recording-results-and-reporting-findings)).

| Issue | Reporter | Finding | Case and requirement | Classification | Severity | Owner | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| #148 | MacOverlorD | Total banner stays after the total is fixed | CF-UAT-02 steps 7–8; BR-06, NFR-08, F02-AC-13 | Accepted defect | Minor | beambeambeam | Fixed in #152 (`v0.1.2.1`), retest PASS on `c3468eb`, closed |
| #149 | MacOverlorD | Clear filters hidden when no filter is set | CF-UAT-13 step 2; FR-13 | Not a defect | – | beambeambeam | Handoff corrected in #153, rechecked on `c3468eb`, closed |
| #150 | MacOverlorD | Stale-page toast not shown in the UI | CF-UAT-10 step 5; BR-13 | Not a defect | – | beambeambeam | Handoff corrected in #153, retest PASS on `c3468eb`, closed |
| #151 | MacOverlorD | Typed end-before-start date shows another message | CF-UAT-14 step 9; FR-14, NFR-08, F10-AC-08 | Accepted defect | Minor | beambeambeam | Fixed in #152 (`v0.1.2.1`), retest PASS on `c3468eb`, closed |

Classification is one of: accepted defect, not a defect, duplicate, enhancement. Severity is critical, major, or minor. A critical or major defect blocks acceptance until it is fixed and retested.

Reasons:

- #148: reproduced on the New Claim form. The banner came from the last server response and was cleared only by the next Submit. The server rule was right; only the message stayed.
- #149: F-09 §2 says Clear filters is "Hidden when no filter is set". The handoff step was wrong; the app matches the contract.
- #150: the claim page reloads its claim when the tab becomes visible again, so switching tabs refreshed the stale page before the decision. The server refused the stale decision with 409. The handoff now keeps both windows visible side by side.
- #151: reproduced on Summary. The To input had its own earliest date, so the browser's date control answered before the page's own range check.

## 4. Fixes

Each accepted defect goes through the same path: Issue, fix branch, teammate review, CI, merge, release, deploy, smoke test, retest. #152 went from `fix/sprint-3-uat-resolve` straight into `main` with a merge commit, so the fixes reached the Queue team in one release.

| Issue | Fix PR | Regression test | Red | Green | Reviewer |
| --- | --- | --- | --- | --- | --- |
| #148 | #152 (`916af3b`) | F02-TEST-19 `hides the total message once the running total is back within 50,000.00 THB, and shows it again above` | Fails against the base `claim-form.tsx` at `2c72202` | `916af3b` | Kiatisakk: changes requested 2026-12-10 19:46, approved 20:02 (UTC+7) |
| #151 | #152 (`15de283`) | F10-TEST-08 `says the end date must be on or after the start date when both dates are typed and To is before From` | Fails against the base `summary-page.tsx` at `2c72202` | `15de283` | Kiatisakk, as above |

Release:

| Step | Evidence |
| --- | --- |
| Release PR | #152 into `main` (merge commit), merged 2026-12-10 20:02 (UTC+7) |
| CI on the PR head | CI run 48550718313 on the #152 head: `code_quality`, `test`, `api`, `build`, `image` pass. CI run 48551889179 on `64be479` after the merge |
| Merge into `main` | `64be479`, tag `v0.1.2.1` |
| Deploy | Deploy demo run 48552361723, revision `claimflow-00031-9hv`. Later `v0.1.3.0` (`c3468eb`, #154): Deploy demo run 48793250808, revision `claimflow-00032-w4w` |
| Version check | `/api/v1/health` returned `c3468eba46e0e4a8b356c67a00632936965ce8f3` on 2026-12-11; the testers recorded the same SHA on every retest |

## 5. Retest and decision

| Issue | Tester | Date and time (UTC+7) | Version | Actual result | Result |
| --- | --- | --- | --- | --- | --- |
| #148 | MacOverlorD | 2026-12-11 21:42–21:45 | `c3468eb` | CF-UAT-02 in full (run 3, `CLM-2026-000050`): 11/11 steps. At steps 7–8 the banner was gone once the total was back to 50,000.00, before Submit; Submit gave `Claim CLM-2026-000050 submitted` | PASS |
| #149 | MacOverlorD | 2026-12-11 | `c3468eb` | CF-UAT-13 step 2 against the corrected handoff: no Clear filters without a filter; it appears after typing in Search title | PASS |
| #150 | MacOverlorD | 2026-12-11 21:56–22:07 | `c3468eb` | CF-UAT-10 in full (run 3, `CLM-2026-000051`), windows side by side: Approve on the stale page showed `This claim was changed by someone else – reloaded`, the page reloaded as Withdrawn, and history shows only Submitted and Withdrawn. 8/8 steps | PASS |
| #151 | MacOverlorD | 2026-12-11 22:09–22:10 | `c3468eb` | CF-UAT-14 steps 8–10 as `rev.somchai`: From `2026-01-31`, then To `2026-01-01` shows `The end date must be on or after the start date.` | PASS |

**Decision for ClaimFlow's Sprint 3:** accepted. All 16 cases passed or had their findings resolved: two minor defects fixed in `v0.1.2.1` and retested on the final release `v0.1.3.0`, two handoff corrections, and no critical or major finding. The release is frozen on 12 December 2026.

## 6. Releases during the UAT window

Kept in [handoff §4](uat-handoff.md#4-releases-during-the-uat-window).

## 7. Known limitations

- 12 of the 16 cases ran only on `2c72202`. Between that commit and `v0.1.3.0`, `apps/api` changed only its Go toolchain and `golang.org/x/net`, and `apps/web` changed in #152 (the two fixes) and #154 (presentation only, no route, permission, or API change). The four affected cases were retested on `v0.1.3.0`.
- One tester (`MacOverlorD`) ran and retested every case.
- The #150 toast was observed and recorded by the tester, without a screenshot.
