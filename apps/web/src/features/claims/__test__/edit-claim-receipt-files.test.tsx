import { screen, waitFor, within } from "@testing-library/react";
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

import { apiUrl, renderAt, serveApi } from "#/__test__/support";
import type { ClaimInput } from "#/lib/api/types.gen";
import { zClaimInput, zReceiptFileInput } from "#/lib/api/zod.gen";

import { FakeXhr } from "./fake-xhr";
import { claim, requester } from "./fixtures";

const kept = "0192f1c4-0000-7000-8000-0000000000a1";
const dropped = "0192f1c4-0000-7000-8000-0000000000a2";

const base = claim();
const [first, second] = base.items;

const draft = claim({
  status: "DRAFT",
  assignedReviewer: null,
  firstSubmittedAt: null,
  submittedAt: null,
  decidedAt: null,
  history: [],
  allowedActions: ["edit", "delete", "submit"],
  items: [
    {
      ...first,
      receiptFiles: [
        {
          id: kept,
          filename: "train-ticket.png",
          contentType: "image/png",
          size: 2048,
        },
        {
          id: dropped,
          filename: "old-invoice.pdf",
          contentType: "application/pdf",
          size: 512,
        },
      ],
    },
    second,
  ],
});

const path = `/claims/${draft.id}`;
const slow = { timeout: 10_000 };

const fileId = (index: number) =>
  `0192f1c4-0000-7000-8000-${String(index).padStart(12, "0")}`;

let createdCount = 0;
const deleted: string[] = [];
const bodies: ClaimInput[] = [];

const server = setupServer(
  http.get(`${apiUrl}/auth/me`, () => HttpResponse.json({ data: requester })),
  http.get(`${apiUrl}${path}`, () => HttpResponse.json({ data: draft })),
  http.put(`${apiUrl}${path}`, async ({ request }) => {
    bodies.push(zClaimInput.parse(await request.json()));

    return HttpResponse.json({ data: draft });
  }),
  http.post(`${apiUrl}/receipt-files`, async ({ request }) => {
    const input = zReceiptFileInput.parse(await request.json());
    createdCount += 1;
    const id = fileId(createdCount);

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
  http.post(`${apiUrl}/receipt-files/:id/complete`, ({ params }) =>
    HttpResponse.json({
      data: {
        id: String(params.id),
        filename: "new.png",
        contentType: "image/png",
        size: 2048,
      },
    })
  ),
  http.delete(`${apiUrl}/receipt-files/:id`, ({ params }) => {
    deleted.push(String(params.id));

    return new HttpResponse(null, { status: 204 });
  })
);

serveApi(server);

beforeEach(() => {
  FakeXhr.sent = [];
  vi.stubGlobal("XMLHttpRequest", FakeXhr);
});

afterEach(() => {
  vi.unstubAllGlobals();
  createdCount = 0;
  deleted.length = 0;
  bodies.length = 0;
});

const png = (name: string) => new File(["x"], name, { type: "image/png" });

const fileRow = (filename: string) =>
  screen.getByText(filename).closest("li") ?? screen.getByText(filename);

// Picks a file on line 1 and lets its upload finish.
const addFile = async (
  user: ReturnType<typeof renderAt>["user"],
  name: string,
  index: number
) => {
  await user.upload(
    screen.getAllByLabelText<HTMLInputElement>("Add receipt file", {
      selector: "input",
    })[0],
    png(name)
  );
  await waitFor(() => {
    expect(FakeXhr.sent.length).toBeGreaterThan(index);
  });
  FakeXhr.sent[index].finish();
  await waitFor(() => {
    expect(within(fileRow(name)).queryByRole("progressbar")).toBeNull();
  });
};

describe("F11-TEST-21 (F11-AC-19): Receipt Files on Edit Claim", () => {
  it("shows the attached files, removes one on save only, deletes an added-and-removed file at once, and saves the kept and the last new ID", async () => {
    const { user } = renderAt(`${path}/edit`);

    await screen.findByLabelText("Title", {}, slow);
    screen.getByText("train-ticket.png");
    screen.getByText("old-invoice.pdf");
    expect(screen.queryByRole("progressbar")).toBeNull();

    await user.click(
      within(fileRow("old-invoice.pdf")).getByRole("button", {
        name: "Remove",
      })
    );
    expect(screen.queryByText("old-invoice.pdf")).toBeNull();

    await addFile(user, "mistake.png", 0);
    await user.click(
      within(fileRow("mistake.png")).getByRole("button", { name: "Remove" })
    );
    await waitFor(() => {
      expect(deleted).toEqual([fileId(1)]);
    });

    await addFile(user, "hotel.png", 1);
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() => {
      expect(bodies).toHaveLength(1);
    });
    expect(bodies[0].items[0].receiptFileIds).toEqual([kept, fileId(2)]);
    expect(bodies[0].items[1].receiptFileIds ?? []).toEqual([]);
    expect(deleted).toEqual([fileId(1)]);
  }, 30_000);
});
