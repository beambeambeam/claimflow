import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import {
  fillItem,
  logIn,
  logOut,
  openFromReviewQueue,
  openNewClaim,
} from "./support";

const reviewerLanding = /\/reviews$/u;

// The smallest bytes the API's content check accepts for each type: the PNG signature and the PDF header.
const pngBytes = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49,
  0x48, 0x44, 0x52,
]);

const pdfBytes = Buffer.from("%PDF-1.4\n%%EOF\n");

const receipts = [
  { name: "train-ticket.png", mimeType: "image/png", buffer: pngBytes },
  { name: "hotel-invoice.pdf", mimeType: "application/pdf", buffer: pdfBytes },
];

// Opens the file's link from Claim Detail: a new tab follows the redirect to the bucket, which answers with the stored
// type.
const openReceipt = async (
  page: Page,
  { name, mimeType }: (typeof receipts)[number]
) => {
  const link = page.getByRole("link", { name });
  await expect(link).toHaveAttribute("target", "_blank");

  // Headless Chromium downloads a PDF instead of showing it, so the check reads the bucket's answer, not the tab's URL.
  const bucketAnswer = page
    .context()
    .waitForEvent(
      "response",
      (answer) =>
        answer.request().method() === "GET" &&
        answer.url().includes("/receipts/")
    );

  const [tab] = await Promise.all([
    page.context().waitForEvent("page"),
    link.click(),
  ]);

  const answer = await bucketAnswer;

  expect(answer.status()).toBe(200);
  expect(answer.headers()["content-type"]).toBe(mimeType);
  await tab.close();
};

test("F11-TEST-15: req.anan attaches a PNG and a PDF and submits; rev.malee opens both", async ({
  page,
}) => {
  await logIn(page, "req.anan");
  await openNewClaim(page);
  await page.getByLabel("Title").fill(`Receipt journey ${Date.now()}`);
  await page.getByLabel("Purpose").fill("Train fare and hotel");
  await fillItem(page, 0, { amount: "250.00", description: "Train return" });

  // Each file goes straight to the bucket with a presigned PUT.
  const uploads: number[] = [];
  page.on("response", (answer) => {
    if (
      answer.request().method() === "PUT" &&
      answer.url().includes("/receipts/")
    ) {
      uploads.push(answer.status());
    }
  });
  await page.locator('input[type="file"]').first().setInputFiles(receipts);

  await expect.poll(() => uploads).toEqual([200, 200]);

  const submit = page.getByRole("button", { name: "Submit" });
  await expect(submit).toBeEnabled();

  await Promise.all(
    receipts.map(async ({ name }) => {
      await expect(page.getByText(name)).toBeVisible();
    })
  );

  await submit.click();

  const confirmation = page.getByRole("heading", {
    name: /^Claim CLM-\d{4}-\d{6} submitted$/u,
  });

  await expect(confirmation).toBeVisible();

  const claimNo =
    /CLM-\d{4}-\d{6}/u.exec((await confirmation.textContent()) ?? "")?.[0] ??
    "";

  await logOut(page);
  await logIn(page, "rev.malee", reviewerLanding);
  await openFromReviewQueue(page, claimNo);

  // One tab at a time, so each bucket answer belongs to its link.
  const [png, pdf] = receipts;
  await openReceipt(page, png);
  await openReceipt(page, pdf);
});
