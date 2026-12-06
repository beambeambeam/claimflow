import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";

import { apiUrl, serveApi } from "#/__test__/support";
import { NewClaimForm } from "#/features/claims/components/new-claim-page";
import type { ClaimInput, ReceiptFileInput } from "#/lib/api/types.gen";
import { zClaimInput, zReceiptFileInput } from "#/lib/api/zod.gen";

import { FakeXhr } from "./fake-xhr";
import { claim, problem } from "./fixtures";

const created: ReceiptFileInput[] = [];
const completed: string[] = [];
const deleted: string[] = [];
const bodies: ClaimInput[] = [];

// The files whose complete answers 415, by filename.
const mismatched = new Set<string>();

// The files whose create answers 413 with no field errors, by filename.
const tooLarge = new Set<string>();

let claimAnswer: () => Response = () =>
  HttpResponse.json({ data: claim({ status: "SUBMITTED" }) }, { status: 201 });

const fileId = (index: number) =>
  `0192f1c4-0000-7000-8000-${String(index).padStart(12, "0")}`;

const server = setupServer(
  http.post(`${apiUrl}/receipt-files`, async ({ request }) => {
    const parsed = zReceiptFileInput.parse(await request.json());
    const input = { ...parsed, size: Number(parsed.size) };

    if (tooLarge.has(input.filename)) {
      return HttpResponse.json(
        {
          ...problem(413, "FILE_TOO_LARGE", "req-413"),
          title: "The file is larger than 10 MB.",
        },
        { status: 413 }
      );
    }

    created.push(input);
    const id = fileId(created.length);

    return HttpResponse.json(
      {
        data: {
          id,
          uploadUrl: `http://bucket.test/receipts/${id}`,
          uploadHeaders: {
            "Content-Type": input.contentType,
            "x-goog-content-length-range": `0,${input.size}`,
          },
          expiresAt: "2026-12-01T10:05:00Z",
        },
      },
      { status: 201 }
    );
  }),
  http.post(`${apiUrl}/receipt-files/:id/complete`, ({ params }) => {
    const id = String(params.id);
    const input = created[Number(id.slice(-12)) - 1];

    if (mismatched.has(input.filename)) {
      return HttpResponse.json(
        {
          ...problem(415, "UNSUPPORTED_MEDIA_TYPE", "req-415"),
          errors: [
            {
              field: "contentType",
              rule: "BR-18",
              message: "This file's content does not match its type.",
            },
          ],
        },
        { status: 415 }
      );
    }

    completed.push(id);

    return HttpResponse.json({ data: { id, ...input } });
  }),
  http.delete(`${apiUrl}/receipt-files/:id`, ({ params }) => {
    deleted.push(String(params.id));

    return new HttpResponse(null, { status: 204 });
  }),
  http.post(`${apiUrl}/claims`, async ({ request }) => {
    bodies.push(zClaimInput.parse(await request.json()));

    return claimAnswer();
  })
);

serveApi(server);

beforeEach(() => {
  FakeXhr.sent = [];
  vi.stubGlobal("XMLHttpRequest", FakeXhr);
});

afterEach(() => {
  vi.unstubAllGlobals();
  created.length = 0;
  completed.length = 0;
  deleted.length = 0;
  bodies.length = 0;
  mismatched.clear();
  tooLarge.clear();
  claimAnswer = () =>
    HttpResponse.json(
      { data: claim({ status: "SUBMITTED" }) },
      { status: 201 }
    );
});

const renderForm = () => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <NewClaimForm onDraftSaved={() => {}} />
    </QueryClientProvider>
  );

  return userEvent.setup();
};

type User = ReturnType<typeof userEvent.setup>;

const fileOf = (name: string, type: string, size: number) => {
  const file = new File(["x"], name, { type });
  Object.defineProperty(file, "size", { value: size });

  return file;
};

const png = (name: string) => fileOf(name, "image/png", 2048);

const pick = async (user: User, ...files: File[]) => {
  await user.upload(
    screen.getByLabelText<HTMLInputElement>("Add receipt file", {
      selector: "input",
    }),
    files
  );
};

const fillClaim = async (user: User) => {
  await user.type(screen.getByLabelText("Title"), "Bangkok workshop travel");
  await user.type(screen.getByLabelText("Purpose"), "Train fares");
  await user.click(screen.getAllByLabelText("Category")[0]);
  await user.click(await screen.findByRole("option", { name: "Travel" }));
  await user.type(screen.getByLabelText("Description"), "Train");
  await user.type(screen.getByLabelText("Expense date"), "2026-11-03");
  await user.type(screen.getByLabelText("Amount"), "250.00");
  await user.type(screen.getByLabelText("Receipt reference"), "SRT-1");
};

const button = (name: string) =>
  screen.getByRole<HTMLButtonElement>("button", { name });

const isDisabled = (name: string) =>
  button(name).getAttribute("aria-disabled") === "true" ||
  button(name).disabled;

// The upload of the `index`-th picked file, once its create request answered.
const sentUpload = async (index: number) => {
  await waitFor(() => {
    expect(FakeXhr.sent.length).toBeGreaterThan(index);
  });

  return FakeXhr.sent[index];
};

const fileRow = (filename: string) =>
  screen.getByText(filename).closest("li") ?? screen.getByText(filename);

describe(
  "F11-TEST-10 (F11-AC-10): Receipt File picker on New Claim",
  { timeout: 30_000 },
  () => {
    it("rejects a GIF, an empty file, an 11 MB file, and a sixth file with no request", async () => {
      const user = renderForm();

      await pick(user, fileOf("photo.gif", "image/gif", 2048));
      await screen.findByText("File must be a JPEG, PNG, WebP, or PDF.");

      // Picking nothing clears the message.
      fireEvent.change(
        screen.getByLabelText("Add receipt file", { selector: "input" }),
        { target: { files: [] } }
      );
      await waitFor(() => {
        expect(
          screen.queryByText("File must be a JPEG, PNG, WebP, or PDF.")
        ).toBeNull();
      });

      await pick(user, fileOf("empty.png", "image/png", 0));
      await screen.findByText("File must be 10 MB or smaller and not empty.");

      await pick(user, fileOf("huge.png", "image/png", 11 * 1024 * 1024));
      await screen.findByText("File must be 10 MB or smaller and not empty.");

      expect(created).toEqual([]);
      expect(FakeXhr.sent).toEqual([]);

      await pick(
        user,
        ...["1", "2", "3", "4", "5", "6"].map((n) => png(`r${n}.png`))
      );
      await screen.findByText("A line item can have at most 5 receipt files.");
      await waitFor(() => {
        expect(created).toHaveLength(5);
      });
      expect(created.map(({ filename }) => filename)).not.toContain("r6.png");
      // A line item with 5 files hides the picker's input.
      expect(screen.queryByLabelText("Add receipt file")).toBeNull();
    });

    it("uploads to the signed URL with its signed headers and progress, and disables Submit and Save as draft until it completes", async () => {
      const user = renderForm();

      await pick(user, png("ticket.png"));
      const upload = await sentUpload(0);

      expect(created).toEqual([
        { filename: "ticket.png", contentType: "image/png", size: 2048 },
      ]);
      expect(upload.method).toBe("PUT");
      expect(upload.url).toBe(`http://bucket.test/receipts/${fileId(1)}`);
      expect(upload.headers).toEqual({
        "Content-Type": "image/png",
        "x-goog-content-length-range": "0,2048",
      });
      expect(isDisabled("Submit")).toBe(true);
      expect(isDisabled("Save as draft")).toBe(true);

      upload.progress(1024, 2048);

      const bar = await screen.findByRole("progressbar", {
        name: "Uploading ticket.png",
      });

      await waitFor(() => {
        expect(bar.getAttribute("aria-valuenow")).toBe("50");
      });

      upload.finish();
      await waitFor(() => {
        expect(completed).toEqual([fileId(1)]);
      });
      await waitFor(() => {
        expect(isDisabled("Submit")).toBe(false);
      });
      expect(screen.queryByRole("progressbar")).toBeNull();
      within(fileRow("ticket.png")).getByText("2.0 KB");
    });

    it("Cancel aborts a running upload and deletes its row; Remove deletes an uploaded file", async () => {
      const user = renderForm();

      await pick(user, png("cancel-me.png"));
      const running = await sentUpload(0);
      await user.click(button("Cancel"));

      expect(running.aborted).toBe(true);
      await waitFor(() => {
        expect(deleted).toEqual([fileId(1)]);
      });
      expect(screen.queryByText("cancel-me.png")).toBeNull();
      expect(isDisabled("Submit")).toBe(false);

      await pick(user, png("remove-me.png"));
      const uploaded = await sentUpload(1);
      uploaded.finish();
      await waitFor(() => {
        expect(completed).toEqual([fileId(2)]);
      });
      await user.click(
        within(fileRow("remove-me.png")).getByRole("button", { name: "Remove" })
      );

      await waitFor(() => {
        expect(deleted).toEqual([fileId(1), fileId(2)]);
      });
      expect(screen.queryByText("remove-me.png")).toBeNull();
    });

    it("shows why an upload failed on the line item it was picked on, and Remove deletes a refused upload's row", async () => {
      const user = renderForm();
      tooLarge.add("large.png");

      await user.click(button("Add line item"));
      await user.upload(
        screen.getAllByLabelText<HTMLInputElement>("Add receipt file", {
          selector: "input",
        })[1],
        [png("refused.png"), png("offline.png"), png("large.png")]
      );
      const refused = await sentUpload(0);
      const offline = await sentUpload(1);

      // A progress event with no total leaves the bar where it was.
      refused.upload.dispatchEvent(new ProgressEvent("progress"));
      refused.finish(403);
      offline.fail();

      await within(fileRow("refused.png")).findByText(
        "The upload failed. Try again."
      );
      await within(fileRow("offline.png")).findByText(
        "The upload failed. Try again."
      );
      await within(fileRow("large.png")).findByText(
        "The file is larger than 10 MB."
      );
      expect(completed).toEqual([]);

      await user.click(
        within(fileRow("refused.png")).getByRole("button", { name: "Remove" })
      );
      await waitFor(() => {
        expect(deleted).toEqual([refused.url.split("/").at(-1)]);
      });
      expect(screen.queryByText("refused.png")).toBeNull();
    });

    it("sends only READY ids, and keeps the files with the BR-18 message after a 422", async () => {
      const user = renderForm();
      await fillClaim(user);
      mismatched.add("zip.png");

      await pick(user, png("ticket.png"), png("zip.png"));
      const ticket = await sentUpload(0);
      ticket.finish();
      const zip = await sentUpload(1);
      zip.finish();
      await within(fileRow("zip.png")).findByText(
        "This file's content does not match its type."
      );
      await waitFor(() => {
        expect(isDisabled("Submit")).toBe(false);
      });

      claimAnswer = () =>
        HttpResponse.json(
          {
            ...problem(422, "VALIDATION_FAILED", "req-422"),
            errors: [
              {
                field: "items[0].receiptFileIds",
                rule: "BR-18",
                message:
                  "Receipt file is already attached to another line item.",
              },
            ],
          },
          { status: 422 }
        );
      await user.click(button("Submit"));

      await screen.findByText(
        "Receipt file is already attached to another line item."
      );
      expect(bodies).toHaveLength(1);
      expect(bodies[0].items[0].receiptFileIds).toEqual([fileId(1)]);
      screen.getByText("ticket.png");
      screen.getByText("zip.png");
      expect(screen.queryByText("Something went wrong.")).toBeNull();
    });
  }
);
