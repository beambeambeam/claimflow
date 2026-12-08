# Final Delivery Demonstration Video

Plan, script, and checklist for the Part E video of the Final Project Delivery (`docs/project-specifications/final-project-delivery.md`, section 3.5).

## 1. Requirements

Part E is worth 10 points. The video must:

- Run the actual final product. Slides may introduce context but cannot replace program execution.
- Show both students presenting together in the same place, not on separate video-call windows.
- Identify the deployed version.
- Show the major workflows, an important business rule, and a rejected or failure case.
- Follow the suggested segments: introduction (team, theme, final version), product demonstration (major journeys, persisted result, rule rejection), and closing (completion and known limitations).
- Be uploaded to YouTube with "anyone with the link" access.

Length: Part E says "Maximum 4 minutes", while section 2 says "at most 10 minutes". This plan targets 4:00 so it meets both limits.

Grading rewards clear evidence, not editing, accents, or polish.

## 2. Assessed release

| Item | Value |
| --- | --- |
| Product | ClaimFlow – Department Expense Reimbursement System |
| Release tag | `v0.1.2.0` |
| Commit | `8ad0bc4` (`chore: release Sprint 3`, #140) |
| Deployed URL | <https://claimflow-5bcxewbqkq-as.a.run.app> |
| Version check | <https://claimflow-5bcxewbqkq-as.a.run.app/api/v1/health> returns `version` from `APP_VERSION` |

If a later release replaces this one before recording, update this table and the PDF Part E together.

## 3. Storyline

The demo follows one high-value claim through all three sprints, so a single storyline covers the major journeys, a business rule, persistence, and access protection.

| Time | Segment | Speaker | Shows | IDs |
| --- | --- | --- | --- | --- |
| 0:00–0:25 | Introduction | A and B on camera | Names and student IDs, theme, release tag and commit, deployed URL and `/api/v1/health` | – |
| 0:25–1:15 | Requester creates a claim | A | `req.anan` adds line items and a Receipt File, the server calculates the total, a Meals item over 1,500.00 THB is refused, then the claim over 10,000.00 THB is submitted | F-01, F-02, F-11, BR-12 |
| 1:15–2:05 | Two-stage approval | B | `rev.malee` approves from the Review Queue, the claim moves to `Pending finance` instead of `Approved`, then `fin.wanida` gives the final approval from the Finance Queue | F-04, F-08, BR-09 |
| 2:05–2:35 | Persisted result | A | `req.anan` reloads and opens the claim: `Approved`, line items, total, Receipt File, and full history from the database | F-03, FR-07 |
| 2:35–3:00 | Access rejection | B | `rev.somchai` opens the claim through the API and gets 403. A logged-out browser gets 401 for the same URL | NFR-02, SR-01 |
| 3:00–3:25 | Sprint 2 and 3 extras | A | Return with a reason and resubmit, or withdraw; then All Claims filters and search, and the Summary screen | F-05–F-07, F-09, F-10 |
| 3:25–4:00 | Closing | A and B on camera | 11 of 11 features delivered, final test and CI result, known limitations | – |

## 4. Script

Speaker A and Speaker B are the two students. Swap the roles if that suits the team better, but keep each segment with one speaker so both get equal time. The lines are a guide; say them in your own words.

### 0:00–0:25 Introduction (A and B on camera)

- **A:** "Hi, we are [Name A, ID] and [Name B, ID]. Our project is ClaimFlow, a department expense reimbursement system."
- **B:** "Requesters submit expense claims, reviewers approve, reject, or return them, and Finance makes the final decision on claims over 10,000 baht."
- **A:** "This is our final release, tag `v0.1.2.0`, commit `8ad0bc4`, running on Google Cloud Run." Show the deployed URL and `/api/v1/health` with the version.

Use the three intro slides (title, what ClaimFlow does, architecture) for this segment. Cut to the running app right after.

### 0:25–1:15 Requester creates a claim (A)

1. Log in as `req.anan`. Open **New Claim**.
2. Add a title and two items with **Add line item**: for example a Travel item of 9,000.00 and a Meals item of 1,800.00. Attach a PDF or photo with **Add receipt file**.
3. Click **Submit**. The server refuses it: "A Meals item cannot be more than 1,500.00 THB." Say: "This is business rule BR-12, checked on the server, not only in the form."
4. Change the Meals amount to 1,500.00. Point at the total, 10,500.00, calculated by the server. Submit.
5. Say: "The claim is over 10,000 baht, so it needs two approvals."

### 1:15–2:05 Two-stage approval (B)

1. Switch to the `rev.malee` profile. Open **Review Queue** and the new claim. Open the Receipt File.
2. Click **Approve**. The status becomes **Pending finance**, not Approved. Say: "BR-09: a claim over 10,000 baht approved by a normal reviewer goes to Finance for the final decision."
3. Switch to `fin.wanida`. Open **Finance Queue**, open the claim, click **Final approve**. The status becomes **Approved**.

### 2:05–2:35 Persisted result (A)

1. Switch back to `req.anan`. Open **My Claims** and reload the page.
2. Open the claim: status `Approved`, line items, total, Receipt File, and the history (submit, approve, final approve) with who and when.
3. Say: "This comes from PostgreSQL. The history is append-only and written in the same transaction as each decision."

### 2:35–3:00 Access rejection (B)

1. Copy the claim URL. In the `rev.somchai` profile, open `/api/v1/claims/{id}` for that claim. The API returns 403. Say: "rev.somchai is not the assigned reviewer, so the server refuses. Hiding a button is not the protection."
2. In a private window with no session, open the same URL. The API returns 401.

### 3:00–3:25 Sprint 2 and 3 extras (A)

Pick what fits the time. Cut this segment first if the video runs long.

- As `rev.malee`, **Return** a seeded `Submitted` claim with a reason; as the requester, see the reason and **Resubmit**. Or **Withdraw** a claim as its owner.
- As `fin.wanida`, open **All Claims**, filter by status and category, search by title.
- Open **Summary**: counts by status, approved totals by category and month, average decision time.

### 3:25–4:00 Closing (A and B on camera)

- **B:** "All 11 features from the three sprints are on `main` and deployed. CI on the release passes with 100% Go and web coverage, and 12 of 12 end-to-end tests pass."
- **A:** "Known limitations:" read the open items from the final defect and debt register. #127, #139, and #141 are closed: NFR-07 passes with p95 363.6 ms on the deployed release, and every F-11 check passes.
- **Both:** "Thank you."

Before recording, check the closing numbers against the final report so the video and PDF match.

## 5. Before recording

- [ ] The deployed app serves `v0.1.2.0` (check `/api/v1/health`).
- [ ] The production database has the seed users, and `rev.malee`, `fin.wanida`, `rev.somchai`, and `req.anan` can log in.
- [ ] A seeded `Submitted` claim exists for the Return or Withdraw step.
- [ ] A small receipt PDF or photo is ready on the desktop.
- [ ] One browser profile per role, already logged in: `req.anan`, `rev.malee`, `fin.wanida`, `rev.somchai`. A private window for the 401 check.
- [ ] Browser zoom 125%, address bar visible, notifications and bookmarks bar off, no passwords on screen.
- [ ] Screen recording at 1920×1080. Camera and microphone set up for both students in one room.
- [ ] One full rehearsal with a timer.

Never show `SEED_USER_PASSWORD`, tokens, or the GCP console secrets on screen.

## 6. After recording

- [ ] Trim dead time only. No other editing is needed.
- [ ] Check the length is 4:00 or less.
- [ ] Upload to YouTube as unlisted and check the link works in a logged-out browser.
- [ ] Fill in the timestamp table below and copy it into PDF Part E with the title, link, and release.

## 7. PDF Part E

| Field | Value |
| --- | --- |
| Video title | ClaimFlow – Final Delivery Demo (`v0.1.2.0`) |
| YouTube link | _to fill in_ |
| Assessed release | `v0.1.2.0`, commit `8ad0bc4`, <https://claimflow-5bcxewbqkq-as.a.run.app> |

| Timestamp | Content |
| --- | --- |
| 0:00 | Introduction: team, theme, release |
| _0:25_ | Create a claim with a Receipt File; Meals rule rejection (BR-12) |
| _1:15_ | Two-stage approval: reviewer, Pending finance, Finance final approval (F-08, BR-09) |
| _2:05_ | Persisted result and history |
| _2:35_ | Access rejection: 403 for an unassigned reviewer, 401 without a session |
| _3:00_ | Return or withdraw, filters and search, Summary |
| _3:25_ | Closing: completion and known limitations |

Replace the italic times with the real ones after editing.

## 8. Slides

`docs/video/slides.md` is a [Marp](https://marp.app) deck of 11 slides: three intro slides, the demo agenda, one chapter card per demo segment of section 3, completion and limitations, and thank you. Speaker notes are in HTML comments under each slide. Fill in the names and IDs only in the exported copy, never in Git.

```sh
bunx @marp-team/marp-cli docs/video/slides.md -o slides.pdf               # PDF
bunx @marp-team/marp-cli docs/video/slides.md --images png -o slide.png   # one PNG per slide, for video cards
```

The diagrams are Mermaid sources in `docs/video/diagrams/*.mmd`, styled by `diagrams/mermaid.json`, with the PNGs committed next to them. After editing a source, render it again from the repository root, for example:

```sh
bunx @mermaid-js/mermaid-cli -i docs/video/diagrams/architecture.mmd -o docs/video/diagrams/architecture.png \
  -c docs/video/diagrams/mermaid.json -b white -s 3 \
  --iconPacksNamesAndUrls "logos#https://unpkg.com/@iconify-json/logos@1/icons.json"
```
