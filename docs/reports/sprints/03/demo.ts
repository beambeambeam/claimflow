// The demonstrations of Part A, run by bun run capture-demo 03 against the
// deployed final release (BASE_URL = the Cloud Run URL, SEED_USER_PASSWORD =
// the deployed seed password, both in the process environment only).
//
//   j1  two-stage journey (F-02, F-04, F-08): req.anan submits 15,000.00 THB
//       in two items, rev.malee approves to Pending finance, fin.wanida
//       final-approves from the Finance Queue, req.anan reads it back (UI
//       and API JSON).
//   j2  return and resubmit (F-06): rev.malee returns with a reason,
//       req.anan sees it and resubmits.
//   j3  withdraw (F-07).
//   j4  rule rejection: a Meals item of 1,600.00 THB is refused (BR-12).
//   j5  receipt file (F-11): a PNG uploaded to the bucket on a line item;
//       the reviewer sees the file on the claim.
//   j6  filter and search (F-09): rev.malee's All Claims by Approved and a
//       title word.
//   j7  decision summary (F-10): fin.wanida's Summary.
//   j8  access: anonymous 401, requester 403 on /reports/summary, and a
//       cross-user 403, each read from the API itself.
import type { Page } from "@playwright/test";

import type { Demo } from "../../scripts/lib/app.ts";

const fillItem = async (
  page: Page,
  i: number,
  [category, description, date, amount]: [string, string, string, string]
) => {
  await page.getByRole("combobox", { name: "Category" }).nth(i).click();
  await page.getByRole("option", { name: category, exact: true }).click();
  await page.getByLabel("Description").nth(i).fill(description);
  await page.getByLabel("Expense date").nth(i).fill(date);
  await page.getByLabel("Amount").nth(i).fill(amount);
  await page
    .getByLabel("Receipt reference")
    .nth(i)
    .fill(`RC-${i + 1}`);
};

const CLAIM = /\/claims\/[0-9a-f-]{36}$/u;
const NO = /CLM-\d{4}-\d{6}/u;

// The PNG signature and header: the smallest bytes the API's sniff accepts.
const png = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49,
  0x48, 0x44, 0x52,
]);

const demo: Demo = async ({ page, base, login, logout, shot, day }) => {
  const stamp = new Date().toISOString().slice(0, 16).replace("T", " ");

  const newClaim = async (title: string, purpose: string) => {
    await page.goto(`${base}/claims/new`);
    await page.getByLabel("Title").fill(title);
    await page.getByLabel("Purpose").fill(purpose);
  };

  const submitted = async () => {
    const heading = page.getByRole("heading", {
      name: /^Claim CLM-\d{4}-\d{6} submitted$/u,
    });

    await heading.waitFor();

    return NO.exec((await heading.textContent()) ?? "")?.[0] ?? "";
  };

  const submitOne = async (title: string) => {
    await newClaim(title, "Train fare for the workshop");
    await fillItem(page, 0, ["Travel", "Train return", day(-1), "250.00"]);
    await page.getByRole("button", { name: "Submit" }).click();

    return await submitted();
  };

  const open = async (claimNo: string) => {
    await page.getByRole("link", { name: claimNo }).first().click();
    await page.waitForURL(CLAIM);
    await page.getByRole("region", { name: "History" }).waitFor();
  };

  const idOf = () => page.url().slice(page.url().lastIndexOf("/") + 1);

  // The owner's My Claims is newest first, so a new claim is on page 1; the
  // reviewers' queues are oldest first and hold the load data, so they open
  // the claim by its URL.
  const idFromMine = async (claimNo: string) => {
    await page.goto(`${base}/claims`);
    await open(claimNo);

    return idOf();
  };

  const visit = async (id: string) => {
    await page.goto(`${base}/claims/${id}`);
    await page.getByRole("region", { name: "History" }).waitFor();
  };

  // DEMO_ONLY=return-dialog: one extra synthetic claim, and the Return dialog
  // with the reason typed in, before it is confirmed (Figure of Demo 2).
  if (process.env.DEMO_ONLY === "return-dialog") {
    await login("req.anan");
    const dialogNo = await submitOne(`Final demo return dialog ${stamp}`);
    const dialogId = await idFromMine(dialogNo);

    await logout();
    await login("rev.malee");
    await visit(dialogId);
    await page.getByRole("button", { name: "Return" }).click();
    await page
      .getByLabel("Reason for return")
      .fill("Please attach the train ticket receipt");
    await shot("j2-0-return-dialog.png");
    console.log(`return dialog claim: ${dialogNo}`);

    return;
  }

  // ---- J1: submit -> approve -> Pending finance -> final approve ----
  // ---- A0: the landing page and the deployed version ----
  await page.goto(`${base}/`);
  await page.waitForLoadState("networkidle");
  await shot("a0-1-landing.png");
  await page.goto(`${base}/api/v1/health`);
  await shot("a0-2-health-version.png");

  await login("req.anan");
  await newClaim(
    `Final demo two-stage ${stamp}`,
    "Conference travel and hotel"
  );
  await fillItem(page, 0, [
    "Travel",
    "Flight to Chiang Mai",
    day(-2),
    "9000.00",
  ]);
  await page.getByRole("button", { name: "Add line item" }).click();
  await fillItem(page, 1, [
    "Accommodation",
    "Hotel, 3 nights",
    day(-2),
    "6000.00",
  ]);
  await shot("j1-1-new-claim-15000.png");
  await page.getByRole("button", { name: "Submit" }).click();

  const bigNo = await submitted();

  await shot("j1-2-submitted.png");

  const bigId = await idFromMine(bigNo);

  await logout();
  await login("rev.malee");
  await visit(bigId);
  await page.getByRole("button", { name: "Approve" }).click();
  await page.getByRole("button", { name: "Approve" }).last().click();
  await page
    .getByText("Claim approved. It now waits for a final decision by Finance.")
    .first()
    .waitFor();
  await shot("j1-3-reviewer-approves-pending-finance.png");

  await logout();
  await login("fin.wanida");
  await page.goto(`${base}/finance`);
  await page.getByRole("table").waitFor();
  await page.waitForTimeout(1500);
  await shot("j1-4-finance-queue.png");
  await visit(bigId);
  await page.getByRole("button", { name: "Final approve" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Approve" })
    .click();
  await page.getByText("Claim approved.").first().waitFor();
  await shot("j1-5-finance-final-approves.png");

  await logout();
  await login("req.anan");
  await visit(bigId);
  await shot("j1-6-owner-reads-back-approved.png");
  await page.goto(`${base}/api/v1/claims/${bigId}`);
  await shot("j1-7-api-read-back.png");

  // ---- J2: return -> resubmit ----
  const returnedNo = await submitOne(`Final demo return ${stamp}`);
  const returnedId = await idFromMine(returnedNo);

  await logout();
  await login("rev.malee");
  await visit(returnedId);
  await page.getByRole("button", { name: "Return" }).click();
  await page
    .getByLabel("Reason for return")
    .fill("Please attach the train ticket receipt");
  await page.getByRole("button", { name: "Return" }).last().click();
  await page.getByText("Claim returned.").first().waitFor();
  await shot("j2-1-returned.png");

  await logout();
  await login("req.anan");
  await visit(returnedId);
  await page.getByText("Returned 1 / 3").waitFor();
  await shot("j2-2-owner-sees-reason.png");
  await page.getByRole("button", { name: "Resubmit" }).click();
  await page.getByText("Claim resubmitted.").first().waitFor();
  await shot("j2-3-resubmitted.png");

  // ---- J3: withdraw ----
  const withdrawnNo = await submitOne(`Final demo withdraw ${stamp}`);

  await page.goto(`${base}/claims`);
  await open(withdrawnNo);
  await page.getByRole("button", { name: "Withdraw", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByLabel("Comment", { exact: true })
    .fill("Trip cancelled");
  await page.getByRole("button", { name: "Withdraw claim" }).click();
  await page.getByText("Claim withdrawn.").first().waitFor();
  await shot("j3-1-withdrawn.png");

  // ---- J4: BR-12 rule rejection ----
  await newClaim(`Final demo meals ${stamp}`, "Team dinner");
  await fillItem(page, 0, ["Meals", "Team dinner", day(-1), "1600.00"]);
  await page.getByRole("button", { name: "Submit" }).click();
  await page
    .getByText(/1,500\.00/u)
    .first()
    .waitFor();
  await shot("j4-1-meals-limit-refused.png");

  // Recovery: the same claim corrected to the limit is accepted.
  await page.getByLabel("Amount").nth(0).fill("1500.00");
  await page.getByRole("button", { name: "Submit" }).click();
  const mealsNo = await submitted();
  await shot("j4-2-meals-corrected-submitted.png");

  // ---- J5: receipt file upload (F-11) ----
  await newClaim(`Final demo receipt ${stamp}`, "Train fare with receipt");
  await fillItem(page, 0, ["Travel", "Train return", day(-1), "320.00"]);

  const uploads: number[] = [];

  page.on("response", (answer) => {
    if (
      answer.request().method() === "PUT" &&
      answer.url().includes("/receipts/")
    ) {
      uploads.push(answer.status());
    }
  });

  await page.locator('input[type="file"]').first().setInputFiles({
    buffer: png,
    mimeType: "image/png",
    name: "train-ticket.png",
  });
  await page.getByText("train-ticket.png").first().waitFor();

  for (let i = 0; i < 60 && uploads.length === 0; i += 1) {
    await page.waitForTimeout(500);
  }

  await page.waitForTimeout(1500);
  await shot("j5-1-receipt-attached.png");
  await page.getByRole("button", { name: "Submit" }).click();

  const receiptNo = await submitted();
  const receiptId = await idFromMine(receiptNo);

  await logout();
  await login("rev.malee");
  await visit(receiptId);
  await page.getByRole("link", { name: "train-ticket.png" }).waitFor();
  await shot("j5-2-reviewer-sees-receipt.png");

  // ---- J6: All Claims, filter and search (F-09) ----
  await page.goto(`${base}/all-claims?status=APPROVED&q=final%20demo`);
  await page.getByRole("table").waitFor();
  await page.waitForTimeout(1500);
  await shot("j6-1-all-claims-filtered.png");

  // ---- J7: Summary (F-10) ----
  await logout();
  await login("fin.wanida");
  await page.goto(`${base}/reports`);
  await page.getByRole("heading", { name: "Summary" }).waitFor();
  await page.waitForTimeout(2000);
  await shot("j7-1-summary.png");

  // ---- J8: access, read from the API ----
  await logout();
  await page.goto(`${base}/api/v1/claims?scope=mine`);
  await shot("j8-1-anonymous-401.png");

  await login("req.anan");
  await page.goto(`${base}/api/v1/reports/summary`);
  await shot("j8-2-requester-summary-403.png");

  await logout();
  await login("req.ploy");
  await page.goto(`${base}/api/v1/claims/${bigId}`);
  await shot("j8-3-cross-user-403.png");

  console.log(
    `claims: j1 ${bigNo}, j2 ${returnedNo}, j3 ${withdrawnNo}, j4 ${mealsNo}, j5 ${receiptNo}`
  );
};

export default demo;
