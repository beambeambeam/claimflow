# Sprint 3 – final UAT cases and handoff

What the UAT Team needs to test the ClaimFlow Sprint 3 release without help from the Product Team. The contract is the feature contracts in [`docs/sprints/sprint-1`](../../sprint-1) (F-01 to F-04), [`docs/sprints/sprint-2`](../../sprint-2) (F-05 to F-07), and [`docs/sprints/sprint-3`](..) (F-08 to F-11), the [SRS](../../../srs.md), and [`openapi.yaml`](../../../../apps/api/openapi.yaml). The format follows the [Lab 6 handoff](../../../labs/lab-06/uat-handoff.md).

The results, the triage of the findings, the fixes, the retest, and the decision go in [`uat-report.md`](uat-report.md). The tracking issue is #144.

## 1. Handoff

### 1.1 Teams

| Role | Team | Repository | GitHub logins |
| --- | --- | --- | --- |
| Product Team | ClaimFlow | <https://github.com/beambeambeam/claimflow> | `Kiatisakk`, `beambeambeam` |
| UAT Team | Queue and Service Management System | <https://github.com/MacOverlorD/Queue_and_Service_Management_System_37-39> | `MacOverlorD`, `TauForge` |

Student names and IDs are in the PDF only. Coordination happens in the private Discord channel `#qa`.

Schedule (2026):

| Date | Step |
| --- | --- |
| 8 December | Handoff: this document is in `sprint-3-uat`, and the link is posted in `#qa` |
| By 10 December | The UAT Team runs the cases and files the findings |
| 11 December | The Product Team fixes the accepted defects; the UAT Team retests them |
| 12 December | Release frozen. The decision is recorded in `uat-report.md` |

### 1.2 Product and version

| Item | Value |
| --- | --- |
| Product | ClaimFlow: staff submit expense claims, the assigned reviewer approves, rejects, or returns them, and Finance makes the final decision on large claims |
| Repository | <https://github.com/beambeambeam/claimflow> |
| Sprint 3 release | Tag `v0.1.2.0`, commit `8ad0bc477f1a849d12d15808dbdd2fc924e33f4b` (`chore: release Sprint 3 (#140)`) |
| Deployed commit | `2c722022294656a89dc1cb68f1c38b816f8c0557` (head of `main`), read from `/api/v1/health` on 2026-12-07 |
| Cloud Run revision | `claimflow-00028-7dx`, serving 100% of traffic (Deploy demo run 47769941987, 2026-12-07 07:14 UTC) |
| URL | <https://claimflow-5bcxewbqkq-as.a.run.app> |
| Version check | Open <https://claimflow-5bcxewbqkq-as.a.run.app/api/v1/health>. It returns `{"status":"ok","version":"<commit SHA>"}` |

The deployed commit is newer than the Sprint 3 tag. The two commits after `v0.1.2.0` (#142 and #143) changed only documents. Nothing under `apps` or `deploy` changed, so the behavior and the API contract are the same as in the tag. Check with `git diff --stat v0.1.2.0 2c72202 -- apps deploy` (empty).

Only a merge into `main` deploys. Merges into `sprint-3-uat` do not. The Product Team tells the UAT Team in `#qa` before any merge into `main` during the UAT window. Record the `version` from `/api/v1/health` at the start of each test session. If it changes during a session, stop, tell the Product Team, and record the new version.

### 1.3 Scope accepted for test

In scope: F-01 to F-11 ([feature inventory](../../../features.md)).

| Feature | What the user can do |
| --- | --- |
| F-01 Authentication and session | Log in with a seeded account, see the name, role, and the links of the role, log out |
| F-02 Submit claim | Create a claim with 1–20 line items and submit it. The server checks the amount, total, Meals, and date rules |
| F-03 My claims | List your own claims and open one: line items, total, status, assigned reviewer, history |
| F-04 Review decision | The assigned reviewer approves (optional comment) or rejects (reason of 10–500 characters) a `Submitted` claim |
| F-05 Drafts | Save a claim as a draft, edit it, submit it, or delete it |
| F-06 Return and resubmit | The reviewer returns a claim with a reason, at most 3 times. The owner edits and resubmits it |
| F-07 Withdraw | The owner withdraws a `Submitted` or `Returned` claim, with an optional comment |
| F-08 Two-stage approval | A reviewer's approval of a claim over 10,000.00 THB sends it to `Pending finance`. Finance makes the final decision from the Finance Queue |
| F-09 Filter and search | All Claims lists every claim you can see, with filters for status, category, date range, and title |
| F-10 Decision summaries | Reviewers and Finance see status counts, approved totals by month and category, and the average decision time |
| F-11 Receipt Files | Attach JPEG, PNG, WebP, or PDF files to line items, and open them from Claim Detail |

Not in scope. Do not report these as defects:

- Sign-up, password change, and account management. Only seeded accounts exist.
- Email or other notifications.
- Payment of approved claims.
- The deploy setup (`deploy/setup.sh`), the sweep job, and the local compose stack. The Product Team checked them (F11-AC-01, 02, 13, 20 to 22).

### 1.4 Accounts

The seed creates seven synthetic accounts. All seven have the same password. The Product Team posts it in the private Discord channel `#qa`, which only the two teams can read. It is not in this document, in Git, or in the PDF.

| Account label | Display name | Role (header label) | Position | Assigned reviewer | Used in |
| --- | --- | --- | --- | --- | --- |
| `req.anan` | Anan K. | Requester | Staff, Section A | `rev.malee` | UAT-01, 03, 06 to 11, 13, 15 |
| `req.ploy` | Ploy | Requester | Staff, Section A | `rev.malee` | UAT-02, 03, 08, 13, 15, 16 |
| `req.niran` | Niran | Requester | Staff, Section B | `rev.somchai` | UAT-05, 12, 14, 16 |
| `rev.malee` | Malee S. | Reviewer | Section Head A | `rev.prasert` | UAT-01, 03, 04, 06, 07, 08 to 11, 13, 14, 15, 16 |
| `rev.somchai` | Somchai | Reviewer | Section Head B | `rev.prasert` | UAT-03, 05, 12, 14, 15, 16 |
| `rev.prasert` | Prasert | Reviewer | Department Head | `fin.wanida` | UAT-04, 12 |
| `fin.wanida` | Wanida | Finance Officer | Finance Officer | none | UAT-04, 07, 08, 11, 12, 14 to 16 |

What each role may do:

| Role | Header links | Lands on | Create claims | Sees claims |
| --- | --- | --- | --- | --- |
| Requester | My Claims, New Claim, All Claims | My Claims (`/claims`) | Yes | Own claims, drafts included |
| Reviewer | My Claims, New Claim, Review Queue, All Claims, Summary | Review Queue (`/reviews`) | Yes | Own claims, and claims assigned to them (not their drafts) |
| Finance Officer | Review Queue, Finance Queue, All Claims, Summary | Review Queue (`/reviews`) | No (no assigned reviewer, BR-15) | Every claim that is not a draft. Can act only on claims assigned to her and on `Pending finance` claims |

A member never reviews their own claim (BR-01): a reviewer's own claim goes to their own assigned reviewer. `rev.prasert`'s claims go to `fin.wanida`. When she approves one as the assigned reviewer, it is final at any amount (ADR-0001).

### 1.5 Data setup

- No setup by the UAT Team in the app. Each deploy runs the seed, which creates the seven accounts and ten sample claims (`CLM-2026-900001` to `CLM-2026-900010`).
- The demo database also holds 240 load claims (`CLM-LOAD-0001` to `CLM-LOAD-0240`) from the performance run, spread over all statuses, categories, and July to November 2026. The queues and lists are long. The Review Queue and the Finance Queue are oldest first, 20 rows per page, so a new claim is on the last page: use the › arrow next to `Page X of Y` (tooltip `Go to next page`). My Claims and All Claims are newest first.
- The cases do not use the sample or load claims, because an earlier tester may have changed them. Each case creates the claims it needs.
- Give each claim the title in the case, with the case ID and your run number, for example `UAT-01 run 1 – Khon Kaen client visit`. Use run 2, 3, … when you repeat a case. Then you can always find your own claim with **Search title** on All Claims.
- The summary counts (UAT-14) include every tester's claims and the load data. The case checks changes, not absolute numbers.
- UAT-15 needs six small files on your computer. Make them before you start (macOS or Linux shell):

  ```sh
  mkdir uat-files && cd uat-files
  # Take any small screenshot and save it as uat-receipt.png (a real PNG, under 1 MB).
  # Print any web page to PDF and save it as uat-receipt.pdf (a real PDF, under 1 MB).
  echo "UAT notes" > uat-notes.txt
  echo "not an image" > uat-fake.png
  : > uat-empty.png
  head -c 11000000 /dev/zero > uat-large.pdf
  ```

  `uat-fake.png` is text with a PNG name. `uat-empty.png` is 0 bytes. `uat-large.pdf` is 11,000,000 bytes, over the 10 MB (10,485,760 bytes) limit.

- All names, amounts, receipt references, comments, and files are synthetic. Do not enter or upload real personal or financial data.
- Dates are relative to **D**, the day you run the case in Asia/Bangkok time. `D-3` is three days before D. Enter dates as `YYYY-MM-DD`. Do not run UAT-02, UAT-08, UAT-13, or UAT-14 within 10 minutes of midnight Bangkok time, because D changes.
- Money is in Thai baht (THB) with 2 decimals. Enter `1250.50`; the app shows `฿1,250.50`.

### 1.6 Reset and cleanup

- Only drafts can be deleted, and the claim history is append-only (BR-11). Claims made during UAT stay in the database. This does not affect a rerun, because each run uses a new title.
- Claims that a case leaves in `Submitted` (UAT-02, 03, 04) stay in a reviewer's queue. Leave them.
- Always log out at the end of a case, and before you log in as another account in the same browser. Or use a separate private window for each account. UAT-10 needs two windows open at the same time.
- A session ends 8 hours after login. If the app shows the Login screen during a case, log in again with the same account and continue.
- The Product Team does not reset the shared database during the UAT window. The cases do not need a reset.

### 1.7 Case order

Every case is independent: it creates its own data and can run in any order. Suggested split between the two testers:

| Tester | Cases, in order |
| --- | --- |
| Tester 1 | UAT-07, UAT-01, UAT-02, UAT-03, UAT-08, UAT-09, UAT-10, UAT-13 |
| Tester 2 | UAT-06 Session 1, UAT-04, UAT-05, UAT-11, UAT-12, UAT-15, UAT-16, UAT-06 Session 2, UAT-14 |

- UAT-06 has two sessions. Start Session 1 early and run Session 2 at least 1 hour later.
- Run UAT-14 last, when the other tester is not deciding claims. It compares counts before and after one decision.
- UAT-15 step 13 waits 6 minutes. Run another case in a second window while you wait.

### 1.8 Recording results and reporting findings

- For each case record: case ID, tester (GitHub login), date and time, tested version (the `version` from `/api/v1/health`), the inputs you used, the actual result of each step, and PASS, FAIL, or BLOCKED (with the reason).
- Write what you saw in the actual result. Do not copy the expected result.
- Take a screenshot at each step marked 📷.
- Report each failure as a GitHub Issue on <https://github.com/beambeambeam/claimflow/issues>, with a title that starts with `[UAT]`; the Product Team adds the label `uat`. Give the case ID and step number, the tested version, the steps, the expected result, the actual result, and a screenshot. Then post the Issue link in `#qa`.
- Never put the password in an Issue, a screenshot, or a comment. Crop or blur it.

## 2. Coverage

| Case | Category | Requirements | Acceptance criteria |
| --- | --- | --- | --- |
| UAT-01 | Normal domain journey | FR-02 to FR-07, FR-11, BR-08, BR-09, BR-17 | F02-AC-01, F02-AC-13, F03-AC-01, F03-AC-05, F03-AC-10, F04-AC-01, F04-AC-03, F04-AC-04, F04-AC-18, F04-AC-20, F06-AC-11, F07-AC-09 |
| UAT-02 | Business rule and boundary | BR-05, BR-06, BR-07, BR-12, NFR-08 | F02-AC-03 (UI part), F02-AC-04, F02-AC-05, F02-AC-06, F02-AC-07, F02-AC-11, F02-AC-13 |
| UAT-03 | Forbidden ownership | NFR-02, FR-04, FR-05, BR-02 | F01-AC-18, F03-AC-02, F03-AC-06, F03-AC-07, F03-AC-11, F04-AC-01, F04-AC-08 (UI part), F04-AC-17, F08-AC-13, F09-AC-07, F10-AC-09 |
| UAT-04 | Forbidden role and self-approval | NFR-02, BR-01, BR-15, FR-05 | F01-AC-20, F02-AC-14, F03-AC-04, F04-AC-02, F04-AC-07, F08-AC-11 |
| UAT-05 | Business rule and boundary | BR-04, BR-03, FR-06, FR-07, NFR-08 | F04-AC-05, F04-AC-06, F04-AC-11 (UI part), F04-AC-18 |
| UAT-06 | State, history, and persistence | FR-04, FR-07, FR-08, FR-15, FR-16, NFR-05, BR-03, BR-11 | F03-AC-05, F03-AC-11, F04-AC-04, F04-AC-16 (user view), F04-AC-20, F05-AC-19, F11-AC-06, F11-AC-11, F11-AC-18 |
| UAT-07 | Login and session | FR-01, NFR-03 | F01-AC-02, F01-AC-03, F01-AC-07, F01-AC-18, F01-AC-19, F01-AC-20 |
| UAT-08 | Normal journey, rule, and ownership | FR-08, BR-07, BR-10, NFR-02, NFR-08 | F05-AC-02, F05-AC-04, F05-AC-09 (UI part), F05-AC-16, F05-AC-17, F05-AC-18, F05-AC-19, F05-AC-20 |
| UAT-09 | State and business rule | FR-09, FR-10, FR-07, BR-04, BR-14 | F06-AC-01, F06-AC-02 (UI part), F06-AC-05, F06-AC-06, F06-AC-07, F06-AC-09, F06-AC-11, F06-AC-12, F06-AC-13 |
| UAT-10 | State and concurrency | FR-11, BR-13, BR-16 | F07-AC-01, F07-AC-06, F07-AC-08, F07-AC-09, F07-AC-10 |
| UAT-11 | Business rule and boundary | FR-12, BR-09, BR-16 | F08-AC-01, F08-AC-02, F08-AC-04 (UI part), F08-AC-05, F08-AC-10 (UI part), F08-AC-12, F08-AC-13, F08-AC-14 |
| UAT-12 | Business rule and boundary | FR-12, BR-04, BR-09, ADR-0001 | F08-AC-03, F08-AC-05, F08-AC-06 (UI part), F08-AC-13 |
| UAT-13 | Normal journey and ownership | FR-13, NFR-02, NFR-08 | F09-AC-01 to F09-AC-07 (UI part), F09-AC-09, F09-AC-10, F09-AC-11 |
| UAT-14 | Normal journey and role | FR-14, NFR-02 | F10-AC-01 to F10-AC-05 (UI part), F10-AC-08, F10-AC-09 |
| UAT-15 | Business rule, ownership, and journey | FR-15, FR-16, BR-18, NFR-02 | F11-AC-03 (UI part), F11-AC-04 (UI part), F11-AC-08, F11-AC-09, F11-AC-10, F11-AC-11, F11-AC-14, F11-AC-17, F11-AC-19, F11-AC-23 |
| UAT-16 | API access | NFR-02, FR-12, FR-13, FR-14 | F08-AC-07, F08-AC-10, F09-AC-01, F09-AC-06, F10-AC-06, F11-AC-09 |

Criteria that a user cannot check through the web app or a browser request are covered by the automated tests in CI (the test tables in each feature contract, and the [traceability matrix](../../../traceability.md)). Examples: stale `If-Match` and `428`/`400` on every write (F05-AC-07, F07-AC-05, F08-AC-08), rollback on a failed history insert (F05-AC-13, F06-AC-10, F07-AC-07, F08-AC-09), reviewer reassignment between save and submit (F05-AC-10, F05-AC-11), database-level history protection (F05-AC-15), the module lint rule (F10-AC-07), the indexes and query plans (F09-AC-08, F10-AC-11), the load data and the timed run (F10-AC-10, F10-AC-12, [NFR-07 result](../../../perf/nfr-07-v0.1.2.0.md)), and the storage, deploy, and sweep work (F11-AC-01, 02, 13, 20 to 22).

## 3. Cases

UAT-01 to UAT-07 keep their Lab 6 IDs. Their expected results follow the Sprint 3 behavior: more header links, the owner's **Withdraw** button, the reviewer's **Return** button, the 10-character reason (L7/01), and Finance's wider view.

### UAT-01 Submit a claim and get it approved

| Field | Value |
| --- | --- |
| Category | Normal domain journey |
| References | FR-02 to FR-07, FR-11, BR-08, BR-09, BR-17; F02-AC-01, F02-AC-13, F03-AC-01, F03-AC-05, F03-AC-10, F04-AC-01, F04-AC-03, F04-AC-04, F04-AC-18, F04-AC-20, F06-AC-11, F07-AC-09 |
| Purpose | A requester submits a claim with two line items; the assigned reviewer approves it; the total is under 10,000.00, so the approval is final |
| Roles | Requester `req.anan`, Reviewer `rev.malee` |
| Preconditions | Logged out. Version recorded |

Inputs:

| Field | Value |
| --- | --- |
| Title | `UAT-01 run <n> – Khon Kaen client visit` |
| Purpose | `Bus and lunch for the client visit` |
| Item 1 | Category Travel, Description `Bus fare, Bangkok to Khon Kaen`, Expense date `D-3`, Amount `1250.50`, Receipt reference `RCPT-UAT01-1` |
| Item 2 | Category Meals, Description `Lunch with the client`, Expense date `D-2`, Amount `980.25`, Receipt reference `RCPT-UAT01-2` |
| Approve comment | `UAT-01 approved` |

Expected total: 1,250.50 + 980.25 = **2,230.75 THB**.

| Step | Action | Expected result |
| --- | --- | --- |
| 1 | Open the URL and log in as `req.anan` | My Claims page. Header shows `Anan K.`, `Requester`, links **My Claims**, **New Claim**, and **All Claims**. No **Review Queue**, **Finance Queue**, or **Summary** |
| 2 | Click **New Claim**. Enter the title, purpose, and Item 1. Click **Add line item** and enter Item 2 | Two line-item rows. The running total shows `Total ฿2,230.75`. Buttons **Submit** and **Save as draft** |
| 3 | Click **Submit** 📷 | Confirmation page: heading `Claim CLM-2026-<6 digits> submitted`, a blue **Submitted** badge, `Total ฿2,230.75`, buttons **View claim**, **View my claims**, **New claim**. Record the claim number |
| 4 | Click **View my claims** | The new claim is the first row: claim number, the title, `฿2,230.75`, **Submitted**, submitted date D (for example `8 Dec 2026`) |
| 5 | Open the claim 📷 | Claim Detail: claim number, **Submitted** badge, title, `฿2,230.75`. Summary: purpose, Requester `Anan K.`, Assigned reviewer `Malee S.`, Submitted D. Line items in order 1, 2 with the inputs. History: one entry, `Submitted`, `– → Submitted`, `Anan K.`, date and time. A **Withdraw** button (do not click it). No **Approve**, **Reject**, or **Return** button |
| 6 | Log out. Log in as `rev.malee`. Click **Review Queue** | The claim is in the queue with Requester `Anan K.`, the title, and `฿2,230.75` (use the › arrow to reach the last page). Every row is a `Submitted` claim; no row has Requester `Malee S.` |
| 7 | Open the claim from the queue | Claim Detail with **Approve**, **Reject**, and **Return** buttons, and `Returned 0 / 3` next to **Return**. No **Withdraw** button |
| 8 | Click **Approve** | Dialog `Approve claim CLM-2026-…?` with an optional comment field, **Approve**, and **Cancel** |
| 9 | Enter the approve comment. Click **Approve** 📷 | Toast `Claim approved.` The badge changes to green **Approved** (not **Pending finance**: the total is under 10,000.00). **Approve**, **Reject**, and **Return** are gone. History has a second entry: `Approved`, `Submitted → Approved`, `Malee S.`, date and time, `UAT-01 approved` |
| 10 | Click **Review Queue** | The claim is no longer in the queue |
| 11 | Log out. Log in as `req.anan`. Open **My Claims**, then the claim 📷 | The row shows **Approved**. Claim Detail shows **Approved**, total `฿2,230.75`, two history entries, oldest first: `Submitted` (`Anan K.`) and `Approved` (`Malee S.`, comment `UAT-01 approved`). No **Withdraw** button |

### UAT-02 Claim amount, total, Meals, and date limits

| Field | Value |
| --- | --- |
| Category | Business rule and boundary |
| References | BR-05, BR-06, BR-07, BR-12, NFR-08; F02-AC-03 (UI part), F02-AC-04, F02-AC-05, F02-AC-06, F02-AC-07, F02-AC-11, F02-AC-13 |
| Purpose | Values just past each limit are refused with the field message, values at each limit are accepted, and a refused submission stores nothing |
| Role | Requester `req.ploy` |
| Preconditions | Logged out. Version recorded. Not within 10 minutes of midnight Bangkok time |

Valid inputs (the "baseline"). Each limit is at its highest allowed value:

| Field | Value | Limit |
| --- | --- | --- |
| Title | `UAT-02 run <n> – Regional training trip` | – |
| Purpose | `Travel, hotel, meals, and fee for the regional training` | – |
| Item 1 | Travel, `Return flight`, `D-90`, `20000.00`, `RCPT-UAT02-1` | Oldest allowed date (BR-07); highest item amount (BR-05) |
| Item 2 | Accommodation, `Hotel, 5 nights`, `D-5`, `20000.00`, `RCPT-UAT02-2` | Highest item amount (BR-05) |
| Item 3 | Meals, `Team dinner`, `D`, `1500.00`, `RCPT-UAT02-3` | Today (BR-07); highest Meals amount (BR-12) |
| Item 4 | Training, `Workshop fee`, `D-1`, `8500.00`, `RCPT-UAT02-4` | – |

Expected baseline total: 20,000.00 + 20,000.00 + 1,500.00 + 8,500.00 = **50,000.00 THB**, the highest allowed total (BR-06).

| Step | Action | Expected result |
| --- | --- | --- |
| 1 | Log in as `req.ploy`. Open **My Claims** | No claim with the title `UAT-02 run <n> …` |
| 2 | Click **New Claim**. Enter the baseline, but Item 3 Amount `1500.01` | Running total `Total ฿50,000.01` |
| 3 | Click **Submit** 📷 | No confirmation. Under Item 3 Amount: `A Meals item cannot be more than 1,500.00 THB.` Above **Submit**: `Claim total cannot be more than 50,000.00 THB.` All values stay as entered |
| 4 | Set Item 3 Amount `1500.00`, Item 1 Expense date `D-91`, Item 2 Expense date `D+1`. Click **Submit** 📷 | No confirmation. Under Item 1 Expense date: `Expense date cannot be more than 90 days before the claim was first submitted.` Under Item 2 Expense date: `Expense date cannot be in the future.` No total message |
| 5 | Set Item 1 Expense date `D-90` and Item 2 Expense date `D-5`. Set Item 4 Amount `0.00`. Click **Submit** | No confirmation. Under Item 4 Amount: `Amount must be between 0.01 and 20,000.00 THB.` |
| 6 | Set Item 4 Amount `8500.00` and Item 2 Amount `1.005`. Click **Submit** | No confirmation. Under Item 2 Amount: `Enter an amount with 2 decimals, e.g. 1250.00.` The running total counts only valid amounts: `Total ฿30,000.00` |
| 7 | Set Item 2 Amount `20000.01`. Click **Submit** | No confirmation. Under Item 2 Amount: `Amount must be between 0.01 and 20,000.00 THB.` Above **Submit**: `Claim total cannot be more than 50,000.00 THB.` (total 50,000.01) |
| 8 | Set Item 2 Amount `20000.00`. Check that all fields equal the baseline. Click **Submit** 📷 | Running total `Total ฿50,000.00`. Confirmation `Claim CLM-2026-<6 digits> submitted`, **Submitted**, `Total ฿50,000.00`. Record the claim number |
| 9 | Click **New claim**. Click **Add line item** until it is disabled. Count the rows. Then click **Remove** until it is disabled. Do not submit or save | **Add line item** is disabled at 20 rows. **Remove** is disabled when 1 row is left |
| 10 | Open **My Claims** | Exactly one claim with the title `UAT-02 run <n> …`, total `฿50,000.00`, **Submitted**. The refused attempts in steps 3 to 7 made no claim and no draft |
| 11 | Open that claim | Four line items in order 1 to 4 with the baseline categories, dates, and amounts. Total `฿50,000.00`. Assigned reviewer `Malee S.` |

Cleanup: the claim stays `Submitted` in `rev.malee`'s queue. Leave it.

### UAT-03 Other members cannot see or decide a claim

| Field | Value |
| --- | --- |
| Category | Forbidden ownership |
| References | NFR-02, FR-04, FR-05, BR-02; F01-AC-18, F03-AC-02, F03-AC-06, F03-AC-07, F03-AC-11, F04-AC-01, F04-AC-08 (UI part), F04-AC-17, F08-AC-13, F09-AC-07, F10-AC-09 |
| Purpose | Another requester, an unrelated reviewer, and an anonymous visitor cannot see a claim. The claim stays unchanged, and the assigned reviewer can still decide it |
| Roles | Requester `req.anan` (owner), Requester `req.ploy`, Reviewer `rev.somchai` (not assigned), Reviewer `rev.malee` (assigned), anonymous |
| Preconditions | Logged out. Version recorded |

Inputs: Title `UAT-03 run <n> – Office supplies`, Purpose `Paper for the section printer`, one item: Supplies, `Printer paper, 10 reams`, `D-1`, `1200.00`, `RCPT-UAT03-1`.

| Step | Action | Expected result |
| --- | --- | --- |
| 1 | Log in as `req.anan`. Submit a claim with the inputs. Click **View claim** | Claim Detail, **Submitted**, `฿1,200.00`. Record the claim number and copy the page address (`…/claims/<id>`) |
| 2 | Log out. Log in as `req.ploy`. Open **My Claims**, then **All Claims** and search the title `UAT-03 run <n>` | The UAT-03 claim is in neither list. All Claims shows `No claims match these filters.` |
| 3 | Paste the claim address into the address bar 📷 | Page `You don't have access to this claim.` No claim number, title, amount, line item, or history |
| 4 | Open `<URL>/reviews`, then `<URL>/finance`, then `<URL>/reports` | Each shows `You don't have access to this page.` The header has no **Review Queue**, **Finance Queue**, or **Summary** link |
| 5 | Log out. Log in as `rev.somchai`. Paste the claim address 📷 | `You don't have access to this claim.` No claim data |
| 6 | Click **Review Queue**. Then open **All Claims** and search the title `UAT-03 run <n>` | The UAT-03 claim is not in the queue (it is assigned to `rev.malee`) and not in All Claims |
| 7 | Log out. Paste the claim address while logged out | Login screen. The address is `/login?redirect=%2Fclaims%2F<id>` |
| 8 | Log in as `rev.malee` on that screen 📷 | The app opens the UAT-03 claim, not the default page. **Submitted**, `฿1,200.00`, **Approve**, **Reject**, and **Return** buttons, `Returned 0 / 3`. Do not click them |
| 9 | Click **Review Queue** | The UAT-03 claim is in the queue |
| 10 | Log out. Log in as `req.anan`. Open the claim 📷 | Still **Submitted**, `฿1,200.00`. History has one entry (`Submitted`, `Anan K.`). Nothing changed in steps 2 to 9. The owner has **Withdraw** (do not click it) and no **Approve**, **Reject**, or **Return** |

Cleanup: the claim stays `Submitted` in `rev.malee`'s queue. Leave it.

### UAT-04 Finance Officer limits and no self-approval

| Field | Value |
| --- | --- |
| Category | Forbidden role and self-approval |
| References | NFR-02, BR-01, BR-15, FR-05; F01-AC-20, F02-AC-14, F03-AC-04, F04-AC-02, F04-AC-07, F08-AC-11 |
| Purpose | A reviewer cannot decide their own claim, which goes to their own reviewer. A Finance Officer cannot create claims and has no My Claims list. She can open any claim that is not a draft, but cannot act on a claim that is not assigned to her |
| Roles | Reviewer `rev.malee` (claim owner), Finance Officer `fin.wanida`, Reviewer `rev.prasert` (Malee's reviewer) |
| Preconditions | Logged out. Version recorded |

Inputs: Title `UAT-04 run <n> – Section meeting snacks`, Purpose `Snacks for the monthly section meeting`, one item: Other, `Snacks for 12 people`, `D-1`, `850.00`, `RCPT-UAT04-1`.

| Step | Action | Expected result |
| --- | --- | --- |
| 1 | Log in as `rev.malee`. Submit a claim with the inputs. Click **View claim** 📷 | **Submitted**, `฿850.00`, Assigned reviewer `Prasert`. **Withdraw** button, but no **Approve**, **Reject**, or **Return**. Copy the page address |
| 2 | Click **Review Queue** | The UAT-04 claim is not in Malee's queue |
| 3 | Log out. Log in as `fin.wanida` | Lands on the Review Queue. Header shows `Wanida`, `Finance Officer`, and the links **Review Queue**, **Finance Queue**, **All Claims**, and **Summary**. No **My Claims** and no **New Claim** |
| 4 | Look at every row of the Review Queue | Every row has Requester `Prasert`, or the queue shows `No claims waiting for your review.` No claim of Anan, Ploy, Niran, Malee, or Somchai |
| 5 | Open `<URL>/claims/new` 📷 | Page `You can't create claims.` with the text `Your account has no assigned reviewer, so it cannot submit claims.` No form |
| 6 | Open `<URL>/claims` | Page `You don't have access to this page.` No claim list |
| 7 | Paste the UAT-04 claim address 📷 | Claim Detail opens: **Submitted**, `฿850.00`, Requester `Malee S.`, Assigned reviewer `Prasert`. No **Approve**, **Reject**, **Return**, **Final approve**, or **Final reject** button (the claim is not hers and is not `Pending finance`) |
| 8 | Log out. Log in as `rev.prasert`. Click **Review Queue** | The UAT-04 claim is in the queue with Requester `Malee S.` |
| 9 | Open it | **Submitted**, `฿850.00`, **Approve**, **Reject**, and **Return** buttons. Do not click them |

Cleanup: the claim stays `Submitted` in `rev.prasert`'s queue. Leave it.

### UAT-05 Reject reason rule and the final state

| Field | Value |
| --- | --- |
| Category | Business rule and boundary |
| References | BR-04, BR-03, FR-06, FR-07, NFR-08; F04-AC-05, F04-AC-06, F04-AC-11 (UI part), F04-AC-18 |
| Purpose | A rejection needs a reason of 10 to 500 characters after trimming (L7/01). A rejected claim cannot be decided again, and the requester sees the reason |
| Roles | Requester `req.niran`, Reviewer `rev.somchai` |
| Preconditions | Logged out. Version recorded |

Inputs: Title `UAT-05 run <n> – Data course textbook`, Purpose `Textbook for the data handling course`, one item: Training, `Course textbook`, `D-4`, `1450.00`, `RCPT-UAT05-1`. Reject reasons: blank, 10 spaces, `Late form` (9 characters), `No receipt` (10 characters, the space counts).

| Step | Action | Expected result |
| --- | --- | --- |
| 1 | Log in as `req.niran`. Submit a claim with the inputs | Confirmation, **Submitted**, `Total ฿1,450.00`. Record the claim number |
| 2 | Log out. Log in as `rev.somchai`. Open **Review Queue**, then the UAT-05 claim | Requester `Niran`, `฿1,450.00`, **Approve**, **Reject**, and **Return** buttons |
| 3 | Click **Reject** | Dialog `Reject claim CLM-2026-…?` with a Reason field, a counter `0/500`, **Reject**, and **Cancel**. With Reason empty, the **Reject** button in the dialog is disabled and no message shows |
| 4 | Type 10 spaces | **Reject** stays disabled. Under Reason: `Reason must be at least 10 characters.` |
| 5 | Clear the field. Enter `Late form` 📷 | **Reject** stays disabled. Under Reason: `Reason must be at least 10 characters.` The counter shows `9/500` |
| 6 | Change Reason to `No receipt`. Click **Reject** 📷 | The message goes and **Reject** is enabled. Toast `Claim rejected.` Red **Rejected** badge. **Approve**, **Reject**, and **Return** are gone. History: `Submitted` (`Niran`), then `Rejected`, `Submitted → Rejected`, `Somchai`, `No receipt` |
| 7 | Reload the page | Still **Rejected**, no decision button |
| 8 | Click **Review Queue** | The UAT-05 claim is not in the queue |
| 9 | Log out. Log in as `req.niran`. Open **My Claims**, then the claim 📷 | The row shows **Rejected**. The history shows the `Rejected` entry by `Somchai` with the reason `No receipt`. No **Withdraw** button |

### UAT-06 Claim state, files, and history stay the same across sessions

| Field | Value |
| --- | --- |
| Category | State, history, and persistence |
| References | FR-04, FR-07, FR-08, FR-15, FR-16, NFR-05, BR-03, BR-11; F03-AC-05, F03-AC-11, F04-AC-04, F04-AC-16 (user view), F04-AC-20, F05-AC-19, F11-AC-06, F11-AC-11, F11-AC-18 |
| Purpose | A decided claim keeps its status, line items, Receipt File, total, and full history in a later session. A draft keeps its values. The history is in time order and nobody can change it in the app |
| Roles | Requester `req.anan`, Reviewer `rev.malee` |
| Preconditions | Logged out. Version recorded. `uat-receipt.png` ready (§1.5). Session 2 runs at least 1 hour after Session 1, in a new private browser window |

Inputs:

| Field | Value |
| --- | --- |
| Title | `UAT-06 run <n> – Workshop travel` |
| Purpose | `Van, hotel, and lunch for the Q4 workshop` |
| Item 1 | Travel, `Van hire`, `D-10`, `3000.00`, `RCPT-UAT06-1`, Receipt File `uat-receipt.png` |
| Item 2 | Accommodation, `Hotel, 2 nights`, `D-9`, `2400.00`, `RCPT-UAT06-2` |
| Item 3 | Meals, `Workshop lunch`, `D-9`, `1499.99`, `RCPT-UAT06-3` |
| Approve comment | `Approved for the Q4 workshop.` |
| Draft | Title `UAT-06 run <n> – Draft taxi`, Purpose `Taxi to the venue`, one item: Travel, `Taxi`, `D-1`, `350.00`, `RCPT-UAT06-4` |

Expected total: 3,000.00 + 2,400.00 + 1,499.99 = **6,899.99 THB**.

Session 1:

| Step | Action | Expected result |
| --- | --- | --- |
| 1 | Log in as `req.anan`. Enter the claim. On Item 1 click **Add receipt file** and pick `uat-receipt.png`. Wait until the upload finishes. Click **Submit** | Running total and confirmation show `฿6,899.99`. Record the claim number |
| 2 | Click **New claim**. Enter the draft. Click **Save as draft** | Toast `Draft saved.` The draft opens with a grey **Draft** badge |
| 3 | Log out. Log in as `rev.malee`. Open the claim from **Review Queue**. Approve it with the comment | Toast `Claim approved.`, green **Approved** |
| 4 | Log out. Log in as `req.anan`. Open the claim 📷 | **Approved**, `฿6,899.99`, three line items in order 1 to 3. Item 1 has `uat-receipt.png` in the Receipt files column with `Image, <size> KB`. Two history entries. Record the date and time of each history entry and the version from `/api/v1/health` |
| 5 | Log out and close the window | – |

Session 2 (at least 1 hour later, new private window):

| Step | Action | Expected result |
| --- | --- | --- |
| 6 | Record the version from `/api/v1/health`. Log in as `req.anan`. Open **My Claims** | The UAT-06 claim row shows **Approved**, `฿6,899.99`, submitted date D. The draft row shows grey **Draft**, `฿350.00`, and `–` in the Submitted column |
| 7 | Open the claim 📷 | Same as step 4: **Approved**; `฿6,899.99`; Item 1 Travel `Van hire` `฿3,000.00` with `uat-receipt.png`, Item 2 Accommodation `Hotel, 2 nights` `฿2,400.00`, Item 3 Meals `Workshop lunch` `฿1,499.99`, with the input dates and receipt references; Assigned reviewer `Malee S.`. History, oldest first: `Submitted` (`– → Submitted`, `Anan K.`) and `Approved` (`Submitted → Approved`, `Malee S.`, `Approved for the Q4 workshop.`), with the same dates and times as step 4. No history entry for the file |
| 8 | Click `uat-receipt.png` | The image opens in a new tab and is the file you uploaded |
| 9 | Look for any control that changes the claim or its history | None: no edit, delete, withdraw, approve, reject, or return control |
| 10 | Open the draft | **Draft**, title, purpose, and the item as entered. `Not submitted yet`, `Assigned when submitted`, and `No history yet – history starts when the claim is submitted.` Buttons **Edit**, **Submit claim**, **Delete draft**. Click **Delete draft**, then **Delete**: toast `Draft deleted.` |
| 11 | Log out. Log in as `rev.malee`. Open the claim by its address, then open **Review Queue** | Claim shows **Approved** with `uat-receipt.png` and no decision button. The claim is not in the queue |

If the version in step 6 is different from step 4, the claim survived a redeploy too. Record both versions.

### UAT-07 Log in, role landing pages, and log out

| Field | Value |
| --- | --- |
| Category | Login and session |
| References | FR-01, NFR-03; F01-AC-02, F01-AC-03, F01-AC-07, F01-AC-18, F01-AC-19, F01-AC-20 |
| Purpose | Only valid credentials open a session, a failed login does not show which part was wrong, each role lands on its own page, and logout ends the session |
| Roles | Anonymous, Requester `req.anan`, Reviewer `rev.malee`, Finance Officer `fin.wanida` |
| Preconditions | Logged out. Version recorded |

Inputs: wrong password `uat-wrong-password`; unknown username `nobody.uat`; username in mixed case `REQ.Anan`.

| Step | Action | Expected result |
| --- | --- | --- |
| 1 | Open `<URL>/claims` while logged out | Login screen. Address `/login?redirect=%2Fclaims` |
| 2 | Click **Log in** with both fields empty | Under Username `Enter your username.` Under Password `Enter your password.` |
| 3 | Enter username `req.anan` and the wrong password. Click **Log in** 📷 | Form message `Invalid username or password.` Username kept, password field empty |
| 4 | Enter username `nobody.uat` and the wrong password. Click **Log in** | The same message `Invalid username or password.` |
| 5 | Enter username `REQ.Anan` and the correct password. Click **Log in** | My Claims page (`/claims`). Header `Anan K.`, `Requester`, links **My Claims**, **New Claim**, **All Claims** |
| 6 | Click **Log out** | Login screen |
| 7 | Press the browser **Back** button, or open `<URL>/claims` | Login screen again; no claim data shows |
| 8 | Open `<URL>/login`. Log in as `rev.malee` | Lands on the Review Queue (`/reviews`). Header `Malee S.`, `Reviewer`, links **My Claims**, **New Claim**, **Review Queue**, **All Claims**, **Summary** |
| 9 | Click **Log out**. Log in as `fin.wanida` 📷 | Lands on the Review Queue (`/reviews`). Header `Wanida`, `Finance Officer`, links **Review Queue**, **Finance Queue**, **All Claims**, **Summary** |
| 10 | Click **Log out** | Login screen |

### UAT-08 Save, edit, submit, and delete a draft

| Field | Value |
| --- | --- |
| Category | Normal journey, rule, and ownership |
| References | FR-08, BR-07, BR-10, NFR-02, NFR-08; F05-AC-02, F05-AC-04, F05-AC-09 (UI part), F05-AC-16, F05-AC-17, F05-AC-18, F05-AC-19, F05-AC-20 |
| Purpose | A requester saves a draft that is not ready, fixes it, and submits it; the date rule is checked at submission. A second draft is deleted. Nobody else can see a draft |
| Roles | Requester `req.anan` (owner), Requester `req.ploy`, Reviewer `rev.malee`, Finance Officer `fin.wanida` |
| Preconditions | Logged out. Version recorded. Not within 10 minutes of midnight Bangkok time |

Inputs:

| Field | Value |
| --- | --- |
| Draft A title | `UAT-08 run <n> – Training materials` |
| Draft A purpose | `Books and printing for the onboarding course` |
| Draft A item 1 | Training, `Course books`, `D-91`, `2400.00`, `RCPT-UAT08-1` |
| Draft A item 2 | Supplies, `Printing`, `D-3`, `600.00`, `RCPT-UAT08-2` |
| Draft B | Title `UAT-08 run <n> – Draft to delete`, Purpose `Not needed`, one item: Other, `Test item`, `D-1`, `100.00`, `RCPT-UAT08-3` |

| Step | Action | Expected result |
| --- | --- | --- |
| 1 | Log in as `req.anan`. Click **New Claim**. Enter Draft A, but Item 2 category Meals and amount `1500.01`. Click **Save as draft** | No draft saved. Under Item 2 Amount: `A Meals item cannot be more than 1,500.00 THB.` (the amount and Meals rules apply to drafts too) |
| 2 | Set Item 2 back to Supplies, `600.00`. Click **Save as draft** 📷 | Toast `Draft saved.` (the `D-91` date does not block a draft). The draft opens: grey **Draft** badge, `฿3,000.00`, `Not submitted yet`, Assigned reviewer `Assigned when submitted`, `No history yet – history starts when the claim is submitted.` Buttons **Edit**, **Submit claim**, **Delete draft**. Copy the page address |
| 3 | Open **My Claims** | The draft row: grey **Draft**, `฿3,000.00`, `–` in the Submitted column |
| 4 | Open the draft. Click **Submit claim** 📷 | Still **Draft**. Banner `Check the claim before submitting.` with the line `Line 1: Expense date cannot be more than 90 days before the claim was first submitted.` |
| 5 | Click **Edit** | Edit Claim opens with the draft's values |
| 6 | Set Item 1 Expense date `D-10`. Click **Save changes** | Back on the draft with toast `Changes saved.` Item 1 date `D-10`. Still **Draft**, no history |
| 7 | Log out. Log in as `req.ploy`. Paste the draft address | `You don't have access to this claim.` No draft data |
| 8 | Log out. Log in as `rev.malee` (the owner's reviewer). Paste the draft address. Open **Review Queue** | `You don't have access to this claim.` The draft is not in the queue |
| 9 | Log out. Log in as `fin.wanida`. Paste the draft address | `You don't have access to this claim.` |
| 10 | Log out. Log in as `req.anan`. Open the draft. Click **Submit claim** 📷 | Toast `Claim submitted.` Blue **Submitted**. Assigned reviewer `Malee S.`, Submitted D. History: one entry, `Submitted`, `Draft → Submitted`, `Anan K.`. **Edit** and **Delete draft** are gone; **Withdraw** shows |
| 11 | Open the claim's Edit page by adding `/edit` to the address | `This claim can't be edited.` |
| 12 | Click **New Claim**. Enter Draft B. Click **Save as draft**. Click **Delete draft** | Dialog `Delete draft CLM-…? This cannot be undone.` with **Delete** and **Cancel** |
| 13 | Click **Delete** | Toast `Draft deleted.` My Claims opens. Draft B is not in the list |
| 14 | Log out. Log in as `rev.malee`. Open **Review Queue** | The UAT-08 claim (Draft A) is in the queue (last page) with Requester `Anan K.` and `฿3,000.00` |

Cleanup: the claim stays `Submitted` in `rev.malee`'s queue. Leave it.

### UAT-09 Return and resubmit, up to the limit

| Field | Value |
| --- | --- |
| Category | State and business rule |
| References | FR-09, FR-10, FR-07, BR-04, BR-14; F06-AC-01, F06-AC-02 (UI part), F06-AC-05, F06-AC-06, F06-AC-07, F06-AC-09, F06-AC-11, F06-AC-12, F06-AC-13 |
| Purpose | The reviewer returns a claim with a reason; the owner sees the reason, edits, and resubmits to the same reviewer. After 3 returns the reviewer can only approve or reject |
| Roles | Requester `req.anan`, Reviewer `rev.malee` |
| Preconditions | Logged out. Version recorded |

Inputs: Title `UAT-09 run <n> – Client lunch`, Purpose `Lunch with the client after the site visit`, one item: Meals, `Client lunch`, `D-2`, `1200.00`, `RCPT-UAT09-1`. Return reasons: `Short`, then `Attach the itemised bill.`, `Amount does not match the bill.`, `Use the client's legal name.`

| Step | Action | Expected result |
| --- | --- | --- |
| 1 | Log in as `req.anan`. Submit a claim with the inputs | **Submitted**, `฿1,200.00`. Record the claim number and the page address |
| 2 | Log out. Log in as `rev.malee`. Open the claim from **Review Queue** | **Approve**, **Reject**, **Return**, and `Returned 0 / 3` |
| 3 | Click **Return**. Enter `Short` | Dialog `Return claim`, field `Reason for return`, counter. **Return** in the dialog is disabled. Under the field: `Reason must be at least 10 characters.` |
| 4 | Change the reason to `Attach the itemised bill.` Click **Return** 📷 | Toast `Claim returned.` The Review Queue opens; the claim is not in it |
| 5 | Paste the claim address | The claim opens with the yellow **Returned** badge and no decision button |
| 6 | Log out. Log in as `req.anan`. Open **My Claims**, then the claim 📷 | Row **Returned**. Amber banner `Returned by Malee S. on <date>` with `Attach the itemised bill.` Summary row Returns: `Returned 1 / 3`. Buttons **Edit**, **Resubmit**, **Withdraw** |
| 7 | Click **Edit**. Set the amount `1150.00`. Click **Save changes** | Toast `Changes saved.` `฿1,150.00`. Still **Returned**, banner kept |
| 8 | Click **Resubmit** | Toast `Claim resubmitted.` Blue **Submitted**. Assigned reviewer still `Malee S.`. History: `Submitted`, `Returned` (`Submitted → Returned`, `Malee S.`, the reason), `Resubmitted` (`Returned → Submitted`, `Anan K.`) |
| 9 | Log out. Log in as `rev.malee`. Return the claim with `Amount does not match the bill.` Log out. Log in as `req.anan` and resubmit it | Each step succeeds. The owner's banner showed the latest reason and `Returned 2 / 3` before the resubmission |
| 10 | Log out. Log in as `rev.malee`. Return the claim with `Use the client's legal name.` Log out. Log in as `req.anan` and resubmit it | Each step succeeds. The owner saw `Returned 3 / 3` |
| 11 | Log out. Log in as `rev.malee`. Open the claim 📷 | **Approve** and **Reject**, but no **Return** button. The panel shows `Returned 3 / 3 – approve or reject.` |
| 12 | Click **Approve**, then **Approve** | Toast `Claim approved.` Green **Approved** |
| 13 | Log out. Log in as `req.anan`. Open the claim 📷 | **Approved**, `฿1,150.00`. History, oldest first, 8 entries: `Submitted`, then `Returned` and `Resubmitted` three times, then `Approved`. Each `Returned` entry has its reason |

### UAT-10 Withdraw a claim, and a decision on a stale page

| Field | Value |
| --- | --- |
| Category | State and concurrency |
| References | FR-11, BR-13, BR-16; F07-AC-01, F07-AC-06, F07-AC-08, F07-AC-09, F07-AC-10 |
| Purpose | The owner withdraws a submitted claim with a comment. A reviewer who still has the old page open cannot approve it, and the claim leaves the queue |
| Roles | Requester `req.anan`, Reviewer `rev.malee` |
| Preconditions | Logged out. Version recorded. Two browser windows that do not share a session: window A (normal) and window B (private), side by side so both stay visible. A page reloads its claim when it becomes visible again, so do not switch tabs in window B, minimize it, or cover it with window A |

Inputs: Title `UAT-10 run <n> – Conference fee`, Purpose `Fee for the regional conference`, one item: Training, `Conference fee`, `D-5`, `2500.00`, `RCPT-UAT10-1`. Withdraw comment `Paid by the organiser instead.`

| Step | Action | Expected result |
| --- | --- | --- |
| 1 | Window A: log in as `req.anan`. Submit a claim with the inputs. Click **View claim** | **Submitted**, **Withdraw** button. Copy the page address |
| 2 | Window B: log in as `rev.malee`. Paste the claim address | **Approve**, **Reject**, **Return**. Leave this page open and visible; do not reload it |
| 3 | Window A: click **Withdraw** | Dialog `Withdraw CLM-…?` with the text `You can't edit or resubmit a withdrawn claim.`, an optional Comment with a `0/500` counter, **Withdraw claim**, and **Cancel** |
| 4 | Enter the comment. Click **Withdraw claim** 📷 | Toast `Claim withdrawn.` Grey **Withdrawn** badge. No **Edit**, **Resubmit**, or **Withdraw**. History: `Submitted`, then `Withdrawn`, `Submitted → Withdrawn`, `Anan K.`, `Paid by the organiser instead.` |
| 5 | Window B: click **Approve**, then **Approve** in the dialog 📷 | Toast `This claim was changed by someone else – reloaded`. The page reloads the claim: **Withdrawn**, no decision button. The claim is not approved |
| 6 | Window B: open **Review Queue** | The UAT-10 claim is not in the queue |
| 7 | Window A: open **My Claims** | The row shows **Withdrawn** |
| 8 | Window A: reload the claim | Still **Withdrawn**, history unchanged from step 4 (no `Approved` entry), no actions |

### UAT-11 Two-stage approval and the 10,000.00 THB limit

| Field | Value |
| --- | --- |
| Category | Business rule and boundary |
| References | FR-12, BR-09, BR-16; F08-AC-01, F08-AC-02, F08-AC-04 (UI part), F08-AC-05, F08-AC-10 (UI part), F08-AC-12, F08-AC-13, F08-AC-14 |
| Purpose | A reviewer's approval of exactly 10,000.00 is final. Of 10,000.01, it sends the claim to Finance, the owner cannot withdraw it, and Finance final-approves it from the Finance Queue |
| Roles | Requester `req.anan`, Reviewer `rev.malee`, Finance Officer `fin.wanida` |
| Preconditions | Logged out. Version recorded |

Inputs:

| Claim | Title | Purpose | Item |
| --- | --- | --- | --- |
| A | `UAT-11 run <n> – Laptop at the limit` | `Laptop for the field team` | Supplies, `Laptop`, `D-3`, `10000.00`, `RCPT-UAT11-1` |
| B | `UAT-11 run <n> – Laptop over the limit` | `Laptop and bag for the field team` | Supplies, `Laptop and bag`, `D-3`, `10000.01`, `RCPT-UAT11-2` |

Final approve comment: `Budget confirmed.`

| Step | Action | Expected result |
| --- | --- | --- |
| 1 | Log in as `req.anan`. Submit claim A, then claim B | Two confirmations, `฿10,000.00` and `฿10,000.01`. Record both claim numbers |
| 2 | Log out. Log in as `rev.malee`. Open claim A from **Review Queue**. Approve it | Toast `Claim approved.` Green **Approved** |
| 3 | Open claim B. Approve it 📷 | Toast `Claim approved. It now waits for a final decision by Finance.` Purple **Pending finance** badge, the notice `Waiting for a final decision by Finance.`, no decision button. History: `Approved`, `Submitted → Pending finance`, `Malee S.` |
| 4 | Log out. Log in as `req.anan`. Open claim B 📷 | **Pending finance**, the waiting notice. No **Withdraw**, **Edit**, or any other action. Copy the page address |
| 5 | Log out. Log in as `fin.wanida`. Click **Finance Queue** 📷 | Columns Claim no., Requester, Title, Total, Submitted, oldest first. Claim B is in it (last page) with Requester `Anan K.` and `฿10,000.01`. Claim A is not |
| 6 | Open claim B | **Final approve** and **Final reject** buttons. No **Approve**, **Reject**, or **Return** |
| 7 | Click **Final approve** | Dialog `Approve claim CLM-… as the final decision?` with an optional comment, **Approve**, and **Cancel** |
| 8 | Enter the comment. Click **Approve** 📷 | Toast `Claim approved.` Green **Approved**, no buttons. History adds `Final approval`, `Pending finance → Approved`, `Wanida`, `Budget confirmed.` |
| 9 | Click **Finance Queue** | Claim B is not in it |
| 10 | Log out. Log in as `req.anan`. Open **My Claims** | Claim A and claim B both **Approved** |
| 11 | Open claim B | History, oldest first: `Submitted` (`Anan K.`), `Approved` (`Submitted → Pending finance`, `Malee S.`), `Final approval` (`Pending finance → Approved`, `Wanida`, `Budget confirmed.`) |

### UAT-12 Final rejection and Finance as the assigned reviewer

| Field | Value |
| --- | --- |
| Category | Business rule and boundary |
| References | FR-12, BR-04, BR-09, ADR-0001; F08-AC-03, F08-AC-05, F08-AC-06 (UI part), F08-AC-13 |
| Purpose | A final rejection needs a reason of 10–500 characters. When Finance is the assigned reviewer (a department head's claim), her approval is final at any amount |
| Roles | Requester `req.niran`, Reviewer `rev.somchai`, Reviewer `rev.prasert`, Finance Officer `fin.wanida` |
| Preconditions | Logged out. Version recorded |

Inputs:

| Claim | Owner | Title | Purpose | Item |
| --- | --- | --- | --- | --- |
| C | `req.niran` | `UAT-12 run <n> – Hotel for the audit` | `Hotel for the branch audit week` | Accommodation, `Hotel, 6 nights`, `D-6`, `15000.00`, `RCPT-UAT12-1` |
| D | `rev.prasert` | `UAT-12 run <n> – Department offsite` | `Venue for the department offsite` | Other, `Venue hire`, `D-4`, `12000.00`, `RCPT-UAT12-2` |

Final reject reasons: blank, 10 spaces, `Late form` (9 characters), `No receipt` (10 characters).

| Step | Action | Expected result |
| --- | --- | --- |
| 1 | Log in as `req.niran`. Submit claim C | **Submitted**, `฿15,000.00`. Record the claim number |
| 2 | Log out. Log in as `rev.somchai`. Approve claim C from **Review Queue** | Toast `Claim approved. It now waits for a final decision by Finance.` **Pending finance** |
| 3 | Log out. Log in as `fin.wanida`. Open claim C from **Finance Queue**. Click **Final reject** | Dialog `Reject claim CLM-… as the final decision?` with a Reason field, a `0/500` counter, **Reject**, and **Cancel**. **Reject** is disabled |
| 4 | Type 10 spaces. Then clear the field and enter `Late form` 📷 | **Reject** stays disabled both times. Under Reason: `Reason must be at least 10 characters.` |
| 5 | Change Reason to `No receipt`. Click **Reject** 📷 | Toast `Claim rejected.` Red **Rejected**, no buttons. History adds `Final rejection`, `Pending finance → Rejected`, `Wanida`, `No receipt`. Claim C is no longer in the Finance Queue |
| 6 | Log out. Log in as `req.niran`. Open claim C | **Rejected**, with the `Final rejection` entry and the reason `No receipt` |
| 7 | Log out. Log in as `rev.prasert`. Submit claim D | **Submitted**, `฿12,000.00`, Assigned reviewer `Wanida` |
| 8 | Log out. Log in as `fin.wanida`. Open claim D from **Review Queue** | **Approve**, **Reject**, and **Return** (she is the assigned reviewer). No **Final approve** |
| 9 | Click **Approve**, then **Approve** 📷 | Toast `Claim approved.` Green **Approved**, not **Pending finance**. History: `Approved`, `Submitted → Approved`, `Wanida` |
| 10 | Click **Finance Queue** | Claim D is not in it |

### UAT-13 All Claims filters and search

| Field | Value |
| --- | --- |
| Category | Normal journey and ownership |
| References | FR-13, NFR-02, NFR-08; F09-AC-01 to F09-AC-07 (UI part), F09-AC-09, F09-AC-10, F09-AC-11 |
| Purpose | Each filter narrows the list, filters combine, search is case-insensitive and treats `%` and `_` as plain characters, filters live in the address, and no filter shows a claim the user cannot see |
| Roles | Requester `req.anan`, Requester `req.ploy`, Reviewer `rev.malee` |
| Preconditions | Logged out. Version recorded. Not within 10 minutes of midnight Bangkok time |

Inputs:

| Claim | Title | Purpose | Item | Action |
| --- | --- | --- | --- | --- |
| E | `UAT-13 run <n> – 100% recycled paper` | `Paper for the office` | Supplies, `Recycled paper`, `D-1`, `300.00`, `RCPT-UAT13-1` | Submit |
| F | `UAT-13 run <n> – Draft toner` | `Toner for the printer` | Supplies, `Toner`, `D-1`, `500.00`, `RCPT-UAT13-2` | Save as draft |

| Step | Action | Expected result |
| --- | --- | --- |
| 1 | Log in as `req.anan`. Submit claim E. Save claim F as a draft | E **Submitted**, F **Draft** |
| 2 | Click **All Claims** | Filters **Status**, **Category**, **From**, **To**, and **Search title**. No **Clear filters**, because no filter is set (it shows once a filter is set). Columns Claim no., Requester, Title, Status, Total, Submitted. Newest first. Every row has Requester `Anan K.` |
| 3 | In **Search title** enter `uat-13 RUN <n>` | Two rows, E and F (case does not matter). F shows **Draft** and `–` in Submitted. The address contains the search |
| 4 | Change the search to `UAT-13 run <n> – 100%` | Only E |
| 5 | Change the search to `UAT-13 run <n> – 1_0%` 📷 | No rows. `No claims match these filters.` and **Clear filters** (`_` is not a wildcard) |
| 6 | Search `UAT-13 run <n>`. Set **Status** Draft | Only F |
| 7 | Set **Status** back to All. Set **Category** Supplies, **From** `D`, **To** `D` | E and F (a draft counts by the day it was created) |
| 8 | Set **From** `D+1`, keep **To** `D` | Message `The end date must be on or after the start date.` |
| 9 | Set **From** `D`, **To** `D`, and **Category** Meals | No rows, `No claims match these filters.` |
| 10 | Set **Category** Supplies again. Copy the page address | E and F |
| 11 | Log out. Log in as `req.ploy`. Paste the address 📷 | The filter controls show the filters from the address. No rows: `No claims match these filters.` |
| 12 | Log out. Log in as `rev.malee`. Paste the address | Only E, with Requester `Anan K.` (assigned to her). F, the draft, is not shown |
| 13 | Click **Clear filters** | All filters are empty, the address has no filter, and the full list shows, newest first |

### UAT-14 Decision summaries

| Field | Value |
| --- | --- |
| Category | Normal journey and role |
| References | FR-14, NFR-02; F10-AC-01 to F10-AC-05 (UI part), F10-AC-08, F10-AC-09 |
| Purpose | A reviewer's summary counts only claims assigned to them, Finance counts every non-draft claim, the status tiles ignore the date range, and approved totals follow the range |
| Roles | Requester `req.niran`, Reviewer `rev.somchai`, Reviewer `rev.malee`, Finance Officer `fin.wanida` |
| Preconditions | Logged out. Version recorded. Not within 10 minutes of midnight Bangkok time. The other tester does not decide any claim while this case runs (the counts are shared) |

Inputs: Title `UAT-14 run <n> – Data workshop fee`, Purpose `Fee for the data workshop`, one item: Training, `Workshop fee`, `D-2`, `1234.56`, `RCPT-UAT14-1`.

In this case "the range" is **From** `D`, **To** `D`. If the approved totals table shows `No decisions in this date range.`, treat each amount as 0.

| Step | Action | Expected result |
| --- | --- | --- |
| 1 | Log in as `rev.somchai`. Click **Summary**. Set the range 📷 | Six status tiles (Submitted, Pending finance, Approved, Rejected, Returned, Withdrawn) with the caption `Current claims, not limited by the date range.` A table of approved totals by month (`Dec 2026`) and category with a month total, and `Average decision time: X.X hours` or `–`. The range is in the address. Record the six counts, the Training cell, and the month total |
| 2 | Log out. Log in as `rev.malee`. Click **Summary**. Set the range | Record the six counts, the Training cell, and the month total |
| 3 | Log out. Log in as `fin.wanida`. Click **Summary**. Set the range | Record the six counts, the Training cell, and the month total |
| 4 | Log out. Log in as `req.niran`. Submit the claim. Open `<URL>/reports` | Claim **Submitted**. The header has no **Summary** link. `/reports` shows `You don't have access to this page.` |
| 5 | Log out. Log in as `rev.somchai`. Open **Summary** with the range | Submitted is step 1 + 1. Other counts and the table are as in step 1 |
| 6 | Approve the claim from **Review Queue** | Toast `Claim approved.` Green **Approved** (under 10,000.00) |
| 7 | Open **Summary** with the range 📷 | Submitted equals step 1. Approved is step 1 + 1. The `Dec 2026` Training cell and the month total are each step 1 + `฿1,234.56`. The average shows `X.X hours` |
| 8 | Set **From** `2026-01-01`, **To** `2026-01-31` 📷 | `No decisions in this date range.` Average `–`. The six tiles equal step 7 |
| 9 | Set **From** `2026-01-31`, **To** `2026-01-01` | Message `The end date must be on or after the start date.` |
| 10 | Click **Clear** | The range is removed from the address. The table shows every month with approved claims for Somchai |
| 11 | Log out. Log in as `rev.malee`. Open **Summary** with the range | Approved, the Training cell, and the month total equal step 2 (the claim is not assigned to her). Submitted may differ: the other tester can submit claims into her queue |
| 12 | Log out. Log in as `fin.wanida`. Open **Summary** with the range | Approved is step 3 + 1. The Training cell and the month total are each step 3 + `฿1,234.56` |

### UAT-15 Receipt Files

| Field | Value |
| --- | --- |
| Category | Business rule, ownership, and journey |
| References | FR-15, FR-16, BR-18, NFR-02; F11-AC-03 (UI part), F11-AC-04 (UI part), F11-AC-08, F11-AC-09, F11-AC-10, F11-AC-11, F11-AC-14, F11-AC-17, F11-AC-19, F11-AC-23 |
| Purpose | Only allowed files can be attached, at most 5 per line item. The requester, the assigned reviewer, and Finance can open them; others cannot. A file link expires. A draft's files are private and can be changed |
| Roles | Requester `req.anan` (owner), Reviewer `rev.malee` (assigned), Finance Officer `fin.wanida`, Reviewer `rev.somchai`, Requester `req.ploy`, anonymous |
| Preconditions | Logged out. Version recorded. The six files from §1.5 |

Inputs: Title `UAT-15 run <n> – Printer repair`, Purpose `Parts and service for the section printer`. Item 1: Supplies, `Printer parts`, `D-2`, `2400.00`, `RCPT-UAT15-1`. Item 2: Other, `Repair service`, `D-2`, `1800.00`, `RCPT-UAT15-2`. Draft: Title `UAT-15 run <n> – Draft with file`, Purpose `Draft file check`, one item: Supplies, `Cable`, `D-1`, `150.00`, `RCPT-UAT15-3`.

If the file picker hides a file, switch it to show all files.

| Step | Action | Expected result |
| --- | --- | --- |
| 1 | Log in as `req.anan`. Click **New Claim**. Enter the claim. On Item 1 click **Add receipt file** and pick `uat-notes.txt` | Message `File must be a JPEG, PNG, WebP, or PDF.` No file added |
| 2 | Pick `uat-empty.png`, then `uat-large.pdf` | `File must be 10 MB or smaller and not empty.` each time. No file added |
| 3 | Pick `uat-fake.png` 📷 | The file row shows a progress bar, then `This file's content does not match its type.` Click **Remove** on it |
| 4 | Pick `uat-receipt.png` five times, one at a time | Five file rows on Item 1, each with its size and **Remove**. **Add receipt file** is gone on Item 1 |
| 5 | Click **Remove** on four of them | One `uat-receipt.png` is left on Item 1. **Add receipt file** is back |
| 6 | On Item 2 pick `uat-receipt.pdf`. While it uploads, look at **Submit** | **Submit** is disabled until the upload finishes |
| 7 | Click **Submit**. Click **View claim** 📷 | **Submitted**. The Receipt files column shows `uat-receipt.png` with `Image, <size> KB` on Item 1 and `uat-receipt.pdf` with `PDF, <size>` on Item 2. Copy the claim address |
| 8 | Click `uat-receipt.pdf` | The PDF opens in a new tab. Copy that tab's address (it starts with `https://storage.googleapis.com/`). Copy the address of the link in ClaimFlow too (`<URL>/api/v1/receipt-files/<id>/content`) |
| 9 | Log out. Log in as `rev.malee`. Open the claim. Click both files | Both open in a new tab |
| 10 | Log out. Log in as `fin.wanida`. Paste the claim address. Click `uat-receipt.png` | The claim opens (no buttons). The image opens |
| 11 | Log out. Log in as `rev.somchai`. Paste the file link address (`…/receipt-files/<id>/content`) 📷 | A 403 response with `"code":"FORBIDDEN"`. No file |
| 12 | Log out. Log in as `req.ploy`. Paste the file link address. Then log out and paste it while logged out | `req.ploy`: 403 `FORBIDDEN`. Logged out: 401 `UNAUTHENTICATED` |
| 13 | At least 6 minutes after step 8, paste the `storage.googleapis.com` address from step 8 📷 | An error from Google Cloud Storage, not the file (the signed link expires after 5 minutes) |
| 14 | Log in as `req.anan`. Click **New Claim**. Enter the draft. Add `uat-receipt.png` to the item. Click **Save as draft** | Toast `Draft saved.` The draft shows `uat-receipt.png`. Copy its file link address |
| 15 | Log out. Log in as `rev.malee`. Paste the draft's file link address | 403 `FORBIDDEN` (a draft's files are only for its owner) |
| 16 | Log out. Log in as `req.anan`. Open the draft. Click **Edit**. Remove `uat-receipt.png` and add `uat-receipt.pdf`. Click **Save changes** | Toast `Changes saved.` The draft shows only `uat-receipt.pdf` |
| 17 | Click **Delete draft**, then **Delete** | Toast `Draft deleted.` |

### UAT-16 API access checks

| Field | Value |
| --- | --- |
| Category | API access (forbidden role, forbidden ownership, no session) |
| References | NFR-02, FR-12, FR-13, FR-14; F08-AC-07, F08-AC-10, F09-AC-01, F09-AC-06, F10-AC-06, F11-AC-09 |
| Purpose | The API refuses a request without a session (401), from a role that may not call it (403), and on another member's record (403), and the refused request changes nothing |
| Roles | Anonymous, Requester `req.niran` (owner), Requester `req.ploy`, Reviewer `rev.somchai` (assigned), Reviewer `rev.malee` (not assigned), Finance Officer `fin.wanida` |
| Preconditions | Logged out. Version recorded. A browser with the developer console (F12 or Cmd+Option+J) |

Inputs: Title `UAT-16 run <n> – Branch equipment`, Purpose `Equipment for the branch office`, one item: Supplies, `Projector`, `D-3`, `14000.00`, `RCPT-UAT16-1`.

How to send a request: a `GET` is a page address; open it in the address bar. A `POST` is sent from the console of a ClaimFlow tab, logged in as the account in the step. Replace `<id>` with the number at the end of the claim address (`…/claims/<id>`):

```js
const post = async (action, body = {}) => {
  const res = await fetch(`/api/v1/claims/<id>/${action}`, {
    method: "POST",
    headers: { "If-Match": '"0"', "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  console.log(res.status, await res.text());
};
await post("final-approve");
await post("final-reject", { comment: "UAT-16 access check" });
```

The access checks run before the version check, so `If-Match: "0"` is enough. A 401 body has `"code":"UNAUTHENTICATED"`; a 403 body has `"code":"FORBIDDEN"`.

| Step | Action | Expected result |
| --- | --- | --- |
| 1 | Log in as `req.niran`. Submit a claim with the inputs. Log out. Log in as `rev.somchai` and approve it | **Pending finance**. Record the claim `<id>` from the address |
| 2 | Log out. In the logged-out tab, open `<URL>/login`, then run `post` in the console. Open `<URL>/api/v1/claims?scope=finance`, `<URL>/api/v1/claims?scope=all`, and `<URL>/api/v1/reports/summary` | Every response is 401 `UNAUTHENTICATED` |
| 3 | Log in as `req.niran` (owner). Run `post`. Open `…/claims?scope=finance` and `…/reports/summary` 📷 | Both `post` calls: 403 `FORBIDDEN`. `scope=finance`: 403. `reports/summary`: 403 |
| 4 | Log out. Log in as `rev.somchai` (assigned reviewer). Run `post`. Open `…/claims?scope=finance` and `…/reports/summary` | Both `post` calls: 403. `scope=finance`: 403. `reports/summary`: 200 (reviewers may read their summary) |
| 5 | Log out. Log in as `rev.malee` (not assigned). Run `post`. Open `<URL>/api/v1/claims/<id>` | Both `post` calls: 403. The claim: 403 with no claim data |
| 6 | Log out. Log in as `req.ploy`. Run `post`. Open `<URL>/api/v1/claims/<id>` and `<URL>/api/v1/claims?scope=all&q=UAT-16 run <n>` 📷 | Both `post` calls: 403. The claim: 403. `scope=all`: 200 with `"data":[]` and `"total":0` |
| 7 | Still as `req.ploy`, open `<URL>/api/v1/claims?scope=mine&status=APPROVED`, then `<URL>/api/v1/claims?scope=all&status=PAID` | 400 with `Filters are only available for scope=all.`, then 400 with `Unknown status.` |
| 8 | Log out. Log in as `fin.wanida`. Open the claim in the app | Still **Pending finance**. History has only `Submitted` and `Approved`: the refused requests changed nothing. **Final approve** and **Final reject** show |
| 9 | Click **Final approve**, then **Approve** | Toast `Claim approved.` **Approved** (control: the allowed role succeeds) |

## 4. Releases during the UAT window

Every merge into `main` redeploys the demo. Add a row for each deploy during the window, from the Deploy demo run and `/api/v1/health`.

| Commit | Change | Deployed (UTC) | Cloud Run revision | Behavior |
| --- | --- | --- | --- | --- |
| `2c72202` | Docs only (#143) | 2026-12-07 07:14 | `claimflow-00028-7dx` (Deploy demo run 47769941987) | Same as `v0.1.2.0`. Version at handoff |
| `fff48dd` | Go dependency bump (#146) | 2026-12-10 07:35 | `claimflow-00029-dm5` (Deploy demo run 48496774247) | No behavior change. After the first UAT run |
| `be3663d` | Bun dependency bump (#147) | 2026-12-10 07:40 | `claimflow-00030-r4g` (Deploy demo run 48497467295) | No behavior change |
| `64be479` | `v0.1.2.1`: UAT fixes for #148 and #151 (#152) | 2026-12-10 13:06 | `claimflow-00031-9hv` (Deploy demo run 48552361723) | Claim form total banner; Summary date message |
| `c3468eb` | `v0.1.3.0`: landing page and its look across the app (#154) | 2026-12-11 13:35 | `claimflow-00032-w4w` (Deploy demo run 48793250808) | Presentation only. Final release; retested version |
