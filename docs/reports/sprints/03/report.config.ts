import type { SprintConfig } from "../../scripts/lib/sprint.ts";
import sprint2 from "../02/report.config.ts";

// Final Delivery report (issue #122): the whole product, F-01 to F-11.
// The assessed release is v0.1.3.0 = c3468eb on main.

const range = (feature: string, from: number, to: number, text: string) =>
  Object.fromEntries(
    Array.from({ length: to - from + 1 }, (_, i) => [
      `${feature}-AC-${String(from + i).padStart(2, "0")}`,
      text,
    ])
  );

const implementation = {
  // F-01 Authentication (Sprint 1)
  ...range(
    "F01",
    1,
    4,
    "POST /auth/login: internal/auth handler.go and service.go (bcrypt compare, case-insensitive username, ban check)"
  ),
  "F01-AC-05": "internal/auth service.go: banning deletes the user's sessions",
  "F01-AC-06":
    "GET /auth/me: internal/auth handler.go, access.go permission map",
  "F01-AC-07":
    "POST /auth/logout: internal/auth handler.go, session row delete",
  "F01-AC-08": "internal/auth middleware.go: 8 h session expiry and cleanup",
  "F01-AC-09": "seed.go and internal/auth: bcrypt hashes, BCRYPT_COST >= 10",
  "F01-AC-10": "internal/auth service.go: SHA-256 of the session token stored",
  "F01-AC-11": "internal/auth middleware.go on every route in routes.go",
  "F01-AC-12": "internal/auth access.go: route permissions (403 FORBIDDEN)",
  "F01-AC-13": "internal/auth middleware.go: Sec-Fetch-Site and Origin check",
  "F01-AC-14": "internal/httperr: problem+json for every 4xx and 5xx",
  "F01-AC-15": "internal/system: /health and /ready",
  "F01-AC-16": "config.go: required env and BCRYPT_COST bounds",
  "F01-AC-17": ".github/workflows/ci.yml and .testcoverage.yml (100% gate)",
  "F01-AC-18": "web: routes and auth/session.ts (redirect after login)",
  "F01-AC-19": "web: features/auth/components login form",
  "F01-AC-20": "web: header and auth/permissions.ts (links per role)",
  "F01-AC-21": "web: session end on 401 (query cache cleared, /login)",
  // F-02 Submit a claim (Sprint 1)
  "F02-AC-01":
    "POST /claims: claim Handler.CreateClaim, Service.Create (SUBMITTED, claim number, SUBMIT history)",
  "F02-AC-02":
    "claim Service.Create: one transaction for claim, items, history",
  ...range(
    "F02",
    3,
    7,
    "internal/claim rules.go: BR-05, BR-06, BR-12, BR-07 checks"
  ),
  "F02-AC-08": "rules.go and internal/money: server-side total (BR-08)",
  "F02-AC-09": "policy.go: no create for a user without a reviewer (BR-15)",
  "F02-AC-10": "Service.Create copies the reviewer at submission (BR-17)",
  "F02-AC-11": "validate.go and rules.go: every field error in one 422",
  "F02-AC-12": "openapi.yaml lengths, validate.go (400 shape errors)",
  "F02-AC-13": "web: claims/components claim-form (rows, running total)",
  "F02-AC-14": "web: new-claim page for a Finance Officer (BR-15 message)",
  // F-03 My Claims (Sprint 1)
  ...range(
    "F03",
    1,
    4,
    "GET /claims?scope=mine: claim Service.List, queries.sql (owner only, paging)"
  ),
  ...range(
    "F03",
    5,
    9,
    "GET /claims/{id}: claim Handler.GetClaim, policy.go visibility"
  ),
  "F03-AC-10": "web: my-claims page and status badge",
  "F03-AC-11": "web: claim-detail page with history timeline",
  // F-04 Review decision (Sprint 1)
  ...range(
    "F04",
    1,
    3,
    "GET /claims?scope=review and GET /claims/{id}: Service.List, policy.go allowedActions"
  ),
  ...range(
    "F04",
    4,
    10,
    "POST /claims/{id}/approve and /reject: Service.Act, policy.go (BR-01, BR-02, BR-04)"
  ),
  "F04-AC-11": "lifecycle.go transitions (BR-03)",
  "F04-AC-12": "conditional UPDATE on version (BR-13)",
  "F04-AC-13": "Handler If-Match parsing (428, 400, 409)",
  "F04-AC-14": "Service.Act: status and history in one transaction",
  "F04-AC-15":
    "migration: append-only trigger and foreign key on claim_history",
  "F04-AC-16": "PostgreSQL volume; Cloud SQL in deployment (NFR-05)",
  "F04-AC-17": "web: reviews/components review-queue page",
  "F04-AC-18": "web: reviews/components decision panel",
  "F04-AC-19": "seed.go and seed_claims.go: sample claims, idempotent",
  "F04-AC-20": "web/e2e/f04-review-decision.spec.ts over the API and web",
  // F-05 to F-07 (Sprint 2): the map of the Sprint 2 report.
  ...sprint2.implementation,
  // F-08 Two-stage approval (Sprint 3)
  ...range(
    "F08",
    1,
    3,
    "Service.Act approve: total > 10,000.00 by a non-finance reviewer goes to PENDING_FINANCE (BR-09)"
  ),
  "F08-AC-04": "lifecycle.go: no withdraw from PENDING_FINANCE (BR-16)",
  ...range(
    "F08",
    5,
    6,
    "POST /claims/{id}/final-approve and /final-reject: Service.Act, rules.go reason length"
  ),
  "F08-AC-07": "policy.go: only the Finance Officer decides the second stage",
  "F08-AC-08": "lifecycle.go transitions and the version check",
  "F08-AC-09": "Service.Act: status and history in one transaction",
  "F08-AC-10": "GET /claims?scope=finance: Service.List finance scope",
  "F08-AC-11": "policy.go: Finance sees every non-draft claim",
  "F08-AC-12": "web: status badge Pending finance and decision panel",
  "F08-AC-13": "web: features/finance Finance Queue page and header link",
  "F08-AC-14": "web/e2e/f08-two-stage-approval.spec.ts over the API and web",
  // F-09 Filter and search (Sprint 3)
  ...range(
    "F09",
    1,
    7,
    "GET /claims?scope=all with filters: Service.List, queries.sql, internal/daterange"
  ),
  "F09-AC-08": "migration with the list indexes; parameterised sqlc queries",
  ...range(
    "F09",
    9,
    10,
    "web: All Claims page, filter bar, all-claims-search.ts"
  ),
  "F09-AC-11": "web/e2e/f09-all-claims.spec.ts over the API and web",
  // F-10 Decision summaries (Sprint 3)
  ...range(
    "F10",
    1,
    6,
    "GET /reports/summary: internal/report (scope, counts, totals, average)"
  ),
  "F10-AC-07": "golangci depguard rule: internal/report may not import claim",
  ...range("F10", 8, 9, "web: features/reports Summary page"),
  "F10-AC-10": "seed_load.go: bun run seed:load (load data)",
  "F10-AC-11": "docs/perf/f10-index-check.md: EXPLAIN ANALYZE on load data",
  "F10-AC-12": "docs/perf timed run on the deployed instance (NFR-07)",
  // F-11 Receipt Files (Sprint 3)
  ...range(
    "F11",
    1,
    2,
    "compose.yaml fake-gcs-server and gcs-init; /ready checks the bucket (internal/storage)"
  ),
  ...range(
    "F11",
    3,
    13,
    "claim receipt.go and receipt_handler.go, internal/storage signed URLs, web receipt-files.ts"
  ),
  ...range(
    "F11",
    14,
    19,
    "claim edit.go and receipt.go: files on drafts and returned claims"
  ),
  "F11-AC-20": "sweep.go: unattached files and orphaned objects",
  ...range(
    "F11",
    21,
    23,
    "deploy workflow and scripts: GCS bucket, signed URLs on Cloud Run"
  ),
};

const config: SprintConfig = {
  board: "https://github.com/users/beambeambeam/projects/5",
  ciCheck: (commit) =>
    String.raw`CI check: the required checks (\texttt{code\_quality}, \texttt{test}, \texttt{api}, \texttt{build}, \texttt{image}) passed on ${commit} (push to \texttt{main}, CI run 48791849106). pass`,
  contracts: [
    "docs/sprints/sprint-1",
    "docs/sprints/sprint-2",
    "docs/sprints/sprint-3",
  ],
  docs: {
    "adr-0001": "docs/adr/0001-finance-officer-reviews-department-head.md",
    "adr-0002": "docs/adr/0002-receipt-files-in-gcs-with-signed-urls.md",
    dod1: "docs/sprints/sprint-1/definition-of-done.md",
    dod2: "docs/sprints/sprint-2/definition-of-done.md",
    dod3: "docs/sprints/sprint-3/definition-of-done.md",
    f01: "docs/sprints/sprint-1/F-01-authentication.md",
    f02: "docs/sprints/sprint-1/F-02-submit-claim.md",
    f03: "docs/sprints/sprint-1/F-03-my-claims.md",
    f04: "docs/sprints/sprint-1/F-04-review-decision.md",
    f05: "docs/sprints/sprint-2/F-05-drafts.md",
    f06: "docs/sprints/sprint-2/F-06-return-resubmit.md",
    f07: "docs/sprints/sprint-2/F-07-withdraw.md",
    f08: "docs/sprints/sprint-3/F-08-two-stage-approval.md",
    f09: "docs/sprints/sprint-3/F-09-filter-and-search.md",
    f10: "docs/sprints/sprint-3/F-10-decision-summaries.md",
    f11: "docs/sprints/sprint-3/F-11-receipt-files.md",
    "f10-index": "docs/perf/f10-index-check.md",
    features: "docs/features.md",
    "nfr07-v0120": "docs/perf/nfr-07-v0.1.2.0.md",
    srs: "docs/srs.md",
    "system-sds": "docs/system-sds.md",
    // From origin/sprint-3-uat (5dc5468): render with --ref 5dc5468.
    "uat-handoff": "docs/sprints/sprint-3/uat/uat-handoff.md",
  },
  implementation,
  // One part per document, so each appendix has its own page label.
  parts: {
    "app-a1": [["srs", "Appendix A.1 Software Requirements Specification"]],
    "app-a2": [["features", "Appendix A.2 Feature inventory"]],
    "app-b1": [["system-sds", "Appendix B.1 System-Level SDS"]],
    "app-b2": [["adr-0001", "Appendix B.2 ADR 0001"]],
    "app-b3": [["adr-0002", "Appendix B.3 ADR 0002"]],
    "app-c1": [["f01", "Appendix C.1 F-01 contract"]],
    "app-c2": [["f02", "Appendix C.2 F-02 contract"]],
    "app-c3": [["f03", "Appendix C.3 F-03 contract"]],
    "app-c4": [["f04", "Appendix C.4 F-04 contract"]],
    "app-c5": [["dod1", "Appendix C.5 Sprint 1 Definition of Done"]],
    "app-d1": [["f05", "Appendix D.1 F-05 contract"]],
    "app-d2": [["f06", "Appendix D.2 F-06 contract"]],
    "app-d3": [["f07", "Appendix D.3 F-07 contract"]],
    "app-d4": [["dod2", "Appendix D.4 Sprint 2 Definition of Done"]],
    "app-e1": [["f08", "Appendix E.1 F-08 contract"]],
    "app-e2": [["f09", "Appendix E.2 F-09 contract"]],
    "app-e3": [["f10", "Appendix E.3 F-10 contract"]],
    "app-e4": [["f11", "Appendix E.4 F-11 contract"]],
    "app-e5": [["dod3", "Appendix E.5 Sprint 3 Definition of Done"]],
    "app-g1": [["uat-handoff", "Appendix G.1 Sprint 3 UAT handoff"]],
    "app-g2": [["f10-index", "Appendix G.2 F-10 index check (F10-AC-11)"]],
    "app-g3": [["nfr07-v0120", "Appendix G.3 NFR-07 timed run on v0.1.2.0"]],
  },
  // Manual checks: where and on which commit each last ran (docs/traceability.md FV rows).
  manualChecks: {
    "F01-TEST-18": () =>
      String.raw`Manual on c3468eb (FV-06): only \texttt{.env.example} and \texttt{.env.schema} are tracked; gitleaks 8.21.2 over \texttt{v0.1.2.0..c3468eb} reports one hit, a commit SHA in \path{docs/perf/nfr-07-v0.1.2.0.md}, not a secret. pass`,
    "F04-TEST-19": () =>
      String.raw`Manual stop-and-start check on c3468eb (D.4): a submitted claim with two items reads back identical after an API stop and a PostgreSQL container stop and start. On the deployed release, data read back after the \texttt{v0.1.2.1} and \texttt{v0.1.3.0} redeploys (FV-05, D.4). pass`,
    "F10-TEST-07": () =>
      String.raw`Manual depguard run recorded at \texttt{cef71e8} (\#49): error with a test-only import of \texttt{internal/claim}, 0 issues without; the rule runs in \texttt{golangci-lint} in CI on c3468eb (0 issues). pass`,
    "F10-TEST-11": () =>
      String.raw`Manual \texttt{EXPLAIN ANALYZE} at \texttt{69bfa7c} (\#50), Appendix G.2: every query 1.4 ms or less on the load data. Not re-run on c3468eb (no query or migration changed since \texttt{v0.1.2.0}). pass`,
    "F10-TEST-12": () =>
      String.raw`Timed run on the deployed c3468eb (FV-08, C.3): 260 requests, overall p95 403.5 ms against 1,000 ms. pass`,
    "F11-TEST-01": () =>
      String.raw`Manual on \texttt{68e8b77} (F-11/04): fresh clone, \texttt{bun run deps:up} and \texttt{docker compose up --build}, bucket CORS. On c3468eb the one-command \texttt{docker compose up --build} with the bucket ran again (NFR-10, D.4); the CORS preflight was not repeated. pass`,
    "F11-TEST-12": () =>
      String.raw`Manual on \texttt{68e8b77}; the secret scan was repeated on c3468eb (FV-06). pass`,
    "F11-TEST-23": () =>
      String.raw`Manual on \texttt{v0.1.2.0}: two full runs of \path{deploy/setup.sh} create nothing new (\#141). Not re-run on c3468eb (no change under \path{deploy}). pass`,
    "F11-TEST-24": () =>
      String.raw`Manual on \texttt{v0.1.2.0}: service and job env, Secret Manager list, secret scan (\#142). Not re-run on c3468eb. pass`,
    "F11-TEST-25": () =>
      String.raw`Re-run on the deployed c3468eb, 2026-12-11 22:58 (D.4): \texttt{/ready} 200, upload with a signed \texttt{PUT}, open by the owner through a short-lived link with a matching SHA-256, 401 and 403 for others, 415, 413 and 422 for refused files, and a 101-byte \texttt{PUT} against a 100-byte range refused by the bucket (\texttt{EntityTooLarge}). On 12 Dec the assigned reviewer opened the file of a submitted claim (\texttt{CLM-2026-000061}) with a matching SHA-256; another reviewer 403. pass`,
  },
  release: "v0.1.3.0",
  // Chain A (Sprint 1): PR #60, author Kiatisakk, reviewer beambeambeam.
  // Chain B (Sprint 3): PR #129, author beambeambeam, reviewer Kiatisakk.
  reviews: [
    { anchor: null, group: "pr60", name: "pr60-header", pr: 60 },
    {
      anchor: "pullrequestreview-5903034779",
      group: "pr60",
      name: "pr60-review",
      pr: 60,
    },
    {
      anchor: "discussion_r4572482465",
      group: "pr60",
      name: "pr60-thread-total",
      pr: 60,
    },
    {
      anchor: "pullrequestreview-5903362752",
      group: "pr60",
      name: "pr60-approved",
      pr: 60,
    },
    { anchor: null, group: "pr129", name: "pr129-header", pr: 129 },
    {
      anchor: "pullrequestreview-6153114053",
      group: "pr129",
      name: "pr129-changes-requested",
      pr: 129,
    },
    {
      anchor: "discussion_r4771373310",
      group: "pr129",
      name: "pr129-thread-br10",
      pr: 129,
    },
    {
      anchor: "pullrequestreview-6154599151",
      group: "pr129",
      name: "pr129-approved",
      pr: 129,
    },
  ],
  // Working-tree documents not yet on GitHub, converted by md-to-tex.
  localDocs: {
    defects: "docs/defects-and-debt.md",
    dod3: "docs/sprints/sprint-3/definition-of-done.md",
    features: "docs/features.md",
    srs: "docs/srs.md",
    "system-sds": "docs/system-sds.md",
    nfr07: "docs/perf/nfr-07-v0.1.3.0.md",
    traceability: "docs/traceability.md",
    "uat-handoff": "docs/sprints/sprint-3/uat/uat-handoff.md",
    "uat-report": "docs/sprints/sprint-3/uat/uat-report.md",
  },
  githubPages: [
    { name: "ci-run", path: "/actions/runs/48791849106", height: 900 },
    { name: "deploy-run", path: "/actions/runs/48793250808", height: 760 },
    {
      name: "deploy-job",
      path: "/actions/runs/48793250808/job/150011578878",
      height: 1100,
    },
    { name: "release-v0130", path: "/releases/tag/v0.1.3.0", height: 1000 },
    {
      name: "uat-144-first-run",
      path: "/issues/144#issuecomment-7578427372",
      selector:
        "[data-testid^='comment-viewer-outer-box']:has(#issuecomment-7578427372)",
    },
    {
      name: "uat-148-retest",
      path: "/issues/148#issuecomment-7624838992",
      selector:
        "[data-testid^='comment-viewer-outer-box']:has(#issuecomment-7624838992)",
    },
    {
      name: "uat-150-retest",
      path: "/issues/150#issuecomment-7624840773",
      selector:
        "[data-testid^='comment-viewer-outer-box']:has(#issuecomment-7624840773)",
    },
    {
      name: "uat-151-retest",
      path: "/issues/151#issuecomment-7624841538",
      selector:
        "[data-testid^='comment-viewer-outer-box']:has(#issuecomment-7624841538)",
    },
    {
      name: "uat-149-retest",
      path: "/issues/149#issuecomment-7624839821",
      selector:
        "[data-testid^='comment-viewer-outer-box']:has(#issuecomment-7624839821)",
    },
  ],
  tickets: [],
};

export default config;
