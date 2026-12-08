---
marp: true
size: 16:9
paginate: true
title: ClaimFlow – Final Delivery Demo
description: Slides and chapter cards for the CPE 334 Final Delivery video
style: |
  section {
    font-family: "Inter", "Helvetica Neue", Arial, sans-serif;
    font-size: 28px;
    color: #1f2933;
    background: #ffffff;
    padding: 56px 72px;
  }
  h1 { color: #0b3d91; font-size: 52px; margin-bottom: 0.3em; }
  h2 { color: #0b3d91; font-size: 40px; margin-bottom: 0.5em; }
  h3 { color: #52606d; font-size: 28px; font-weight: 500; }
  strong { color: #0b3d91; }
  code { background: #eef2f7; color: #1f2933; border-radius: 4px; padding: 0 6px; }
  table { font-size: 22px; border-collapse: collapse; width: 100%; }
  th { background: #0b3d91; color: #ffffff; }
  th, td { padding: 6px 12px; }
  footer { color: #9aa5b1; font-size: 16px; }
  section::after { color: #9aa5b1; font-size: 16px; }
  section.lead { justify-content: center; }
  section.lead h1 { font-size: 72px; }
  section.chapter {
    background: #0b3d91;
    color: #ffffff;
    justify-content: center;
  }
  section.chapter h1, section.chapter h2, section.chapter strong { color: #ffffff; }
  section.chapter h3 { color: #c9d7f2; }
  section.chapter code { background: #1c56b8; color: #ffffff; }
  section.chapter::after { color: #c9d7f2; }
  .muted { color: #7b8794; font-size: 22px; }
  .todo { color: #b42318; font-weight: 600; }
  section.chapter .todo { color: #ffd166; }
  .columns { display: grid; grid-template-columns: 1fr 1fr; gap: 40px; }
footer: ClaimFlow · v0.1.2.0 · CPE 334 Final Delivery
---

<!-- _class: lead -->
<!-- _paginate: false -->

# ClaimFlow

### Department Expense Reimbursement System · CPE 334 Theme 5

**[Name 1]** · [Student ID 1] · `@Kiatisakk`

**[Name 2]** · [Student ID 2] · `@beambeambeam`

Final release **`v0.1.2.0`** · commit `8ad0bc4`

<https://claimflow-5bcxewbqkq-as.a.run.app>

<!--
0:00–0:10 · Both on camera. Each says name and ID; then the theme and the release we demo.
Names and IDs are not in Git (docs/reports/.env). Fill them in before export, and do not commit them.
-->

---

## What ClaimFlow does

A university department pays staff back for work expenses.

| Role                | What they do                                       |
| ------------------- | -------------------------------------------------- |
| **Requester**       | Submits claims with line items and Receipt Files   |
| **Reviewer**        | Approves, rejects, or returns claims with a reason |
| **Finance Officer** | Final decision on claims over 10,000.00 THB        |

Every decision is kept in an append-only history.

<!--
0:10–0:18 · Speaker A.
-->

---

## Architecture

![h:470](diagrams/architecture.png)

<!--
0:18–0:25 · Speaker B. One image on Cloud Run; file bytes go straight from the browser to Cloud Storage. Then cut to /api/v1/health showing the version.
-->

---

<!-- _class: chapter -->

# Demo

### Live on the deployed app

1. Create a claim with a Receipt File
2. Two-stage approval
3. Saved result and history
4. Access check
5. Return, withdraw, filter, and summary

---

<!-- _class: chapter -->

## Chapter 1 · Rule rejection

# Create a claim with a Receipt File

`req.anan` adds line items and a receipt · a Meals item over 1,500.00 THB is refused · fixed and submitted for 10,500.00 THB

**F-01, F-02, F-11** · BR-08, BR-12, BR-18

<!--
Speaker A.
1. Log in as req.anan, open New Claim.
2. Add a Travel item of 9,000.00 and a Meals item of 1,800.00, attach a receipt with Add receipt file.
3. Submit: "A Meals item cannot be more than 1,500.00 THB." (BR-12, checked on the server)
4. Change Meals to 1,500.00; the server total is 10,500.00. Submit.
-->

---

<!-- _class: chapter -->

## Chapter 2 · Key business rule

# Two-stage approval

`rev.malee` approves → **Pending finance** · `fin.wanida` gives the final approval → **Approved**

**F-04, F-08** · BR-01, BR-02, BR-09

<!--
Speaker B.
1. As rev.malee, open Review Queue, open the claim and its receipt, click Approve: status is Pending finance, not Approved (BR-09).
2. As fin.wanida, open Finance Queue, open the claim, click Final approve: status is Approved.
-->

---

<!-- _class: chapter -->

## Chapter 3 · Persistence

# Saved result and history

`req.anan` reloads My Claims · the claim shows its items, total, receipt, and every decision, read back from PostgreSQL

**F-03** · FR-04, FR-07, BR-11

<!--
Speaker A.
1. As req.anan, open My Claims and reload the page.
2. Open the claim: Approved, line items, total, Receipt File, and the history (submit, approve, final approve) with who and when.
-->

---

<!-- _class: chapter -->

## Chapter 4 · Rejected access

# Access check

`rev.somchai` opens the claim through the API → **403** · a browser with no session → **401**

**NFR-02** · checked on the server, not by hiding buttons

<!--
Speaker B.
1. As rev.somchai, open /api/v1/claims/{id} for the claim: 403, not the assigned reviewer.
2. In a private window, open the same URL: 401.
-->

---

<!-- _class: chapter -->

## Chapter 5 · Sprint 2 and 3

# Return, withdraw, filter, and summary

Return with a reason and resubmit · withdraw a claim · filter and search All Claims · Summary by status, category, and month

**F-05, F-06, F-07, F-09, F-10** · BR-04, BR-14, BR-16

<!--
Speaker A. Pick what fits the time; cut this chapter first if the video runs long.
- As rev.malee, Return a seeded Submitted claim with a reason; as the owner, see the reason and Resubmit. Or Withdraw a claim as its owner.
- As fin.wanida, open All Claims, filter by status and category, search by title.
- Open Summary: counts by status, approved totals by category and month, average decision time.
-->

---

## Completion and limitations

**11 of 11 features** on `main` and deployed · CI passes with **100% coverage** · **12 of 12** E2E tests · data survives restart

Known limitations:

- Independent UAT re-test of the final release – <span class="todo">TODO: final result</span>

<!--
3:25–3:50 · Speaker B, then A. Check every number against the final report and drop items closed by recording day.
-->

---

<!-- _class: lead -->
<!-- _paginate: false -->

# Thank you

**ClaimFlow `v0.1.2.0`**

<https://claimflow-5bcxewbqkq-as.a.run.app>

<https://github.com/beambeambeam/claimflow>

<!--
3:50–4:00 · Both on camera.
-->
