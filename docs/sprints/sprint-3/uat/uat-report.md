# Sprint 3 – final UAT results, triage, fixes, and retest

The record of the Sprint 3 final UAT after the handoff. The cases and the handoff are in [`uat-handoff.md`](uat-handoff.md). The format follows the [Lab 6 report](../../../labs/lab-06/uat-report.md). The tracking issue is #144.

The Queue team (`MacOverlorD`, `TauForge`) tests ClaimFlow. Student names and IDs are in the PDF only. This document uses GitHub logins.

This is a skeleton. The rows are filled in as the UAT runs. Nothing below is a result until a tester records it.

## 1. Versions

| Item | Commit | Cloud Run revision | Notes |
| --- | --- | --- | --- |
| Sprint 3 baseline | `v0.1.2.0` = `8ad0bc4` | – | Sprint 3 release (#140) |
| Version at handoff | `2c72202` | `claimflow-00028-7dx` | Docs only since `v0.1.2.0` (#142, #143); no change under `apps` or `deploy` ([handoff §1.2](uat-handoff.md#12-product-and-version)) |
| Tested version |  |  |  |
| Fix release |  |  |  |
| Retested version |  |  |  |

## 2. Results

One row per case run. Record the version from `/api/v1/health` for each run.

| Case   | Tester | Date and time (UTC+7) | Version | Actual result | Result |
| ------ | ------ | --------------------- | ------- | ------------- | ------ |
| UAT-01 |        |                       |         |               |        |
| UAT-02 |        |                       |         |               |        |
| UAT-03 |        |                       |         |               |        |
| UAT-04 |        |                       |         |               |        |
| UAT-05 |        |                       |         |               |        |
| UAT-06 |        |                       |         |               |        |
| UAT-07 |        |                       |         |               |        |
| UAT-08 |        |                       |         |               |        |
| UAT-09 |        |                       |         |               |        |
| UAT-10 |        |                       |         |               |        |
| UAT-11 |        |                       |         |               |        |
| UAT-12 |        |                       |         |               |        |
| UAT-13 |        |                       |         |               |        |
| UAT-14 |        |                       |         |               |        |
| UAT-15 |        |                       |         |               |        |
| UAT-16 |        |                       |         |               |        |

## 3. Findings and triage

Each finding is a GitHub Issue with a title that starts with `[UAT]` and the label `uat` ([handoff §1.8](uat-handoff.md#18-recording-results-and-reporting-findings)).

| Issue | Reporter | Finding | Case and requirement | Classification | Severity | Owner | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
|  |  |  |  |  |  |  |  |

Classification is one of: accepted defect, not a defect, duplicate, enhancement. Severity is critical, major, or minor. A critical or major defect blocks acceptance until it is fixed and retested.

Reasons: one bullet per finding, with how it was reproduced.

## 4. Fixes

Each accepted defect goes through the same path: Issue, fix branch from `sprint-3-uat`, teammate review, CI, merge into `sprint-3-uat`, release PR into `main`, deploy, smoke test, retest.

| Issue | Fix PR | Regression test | Red | Green | Reviewer |
| ----- | ------ | --------------- | --- | ----- | -------- |
|       |        |                 |     |       |          |

Release:

| Step              | Evidence |
| ----------------- | -------- |
| Release PR        |          |
| CI on the PR head |          |
| Merge into `main` |          |
| Deploy            |          |
| Version check     |          |

## 5. Retest and decision

| Issue | Tester | Date and time (UTC+7) | Version | Actual result | Result |
| ----- | ------ | --------------------- | ------- | ------------- | ------ |
|       |        |                       |         |               |        |

**Decision for ClaimFlow's Sprint 3:** not yet made. The release is frozen on 12 December 2026.

## 6. Releases during the UAT window

Kept in [handoff §4](uat-handoff.md#4-releases-during-the-uat-window).

## 7. Known limitations

To be filled after the triage.
