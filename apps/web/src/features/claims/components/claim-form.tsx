import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Grid } from "@astryxdesign/core/Grid";
import { HStack, VStack } from "@astryxdesign/core/Layout";
import { Link } from "@astryxdesign/core/Link";
import { Heading, Text } from "@astryxdesign/core/Text";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";

import { PageHeader } from "#/components/page-header";
import type { PickedReceiptFile } from "#/features/claims/receipt-files";
import {
  attachedReceiptFile,
  maxReceiptFiles,
  putReceiptFile,
  receiptFileProblem,
  receiptMessages,
} from "#/features/claims/receipt-files";
import {
  completeReceiptFile,
  createReceiptFile,
  deleteReceiptFile,
} from "#/lib/api/sdk.gen";
import type { Claim, ClaimInput } from "#/lib/api/types.gen";
import { zClaimInput, zLineItemInput } from "#/lib/api/zod.gen";
import { contractField } from "#/lib/contract";
import { useAppForm } from "#/lib/form";
import { formatBaht, parseSatang } from "#/lib/format";
import { categoryLabels } from "#/lib/labels";
import { isProblem, problemFieldErrors } from "#/lib/problem";

import { ReceiptFilePicker } from "./receipt-file-picker";

// BR-05: a claim has 1 to 20 line items (F-02 §2.1).
const maxLineItems = 20;

const categoryOptions = Object.entries(categoryLabels).map(
  ([value, label]) => ({ value, label })
);

interface FormItem {
  category: string;
  description: string;
  expenseDate: string;
  amount: string;
  receiptRef: string;
  receiptFiles: PickedReceiptFile[];
}

const emptyItem: FormItem = {
  category: "",
  description: "",
  expenseDate: "",
  amount: "",
  receiptRef: "",
  receiptFiles: [],
};

type ClaimValues = Pick<Claim, "title" | "purpose" | "items">;

// The form keeps every value as text, and each line item's Receipt Files as picker rows.
const formValues = (claim?: ClaimValues) =>
  claim === undefined
    ? { title: "", purpose: "", items: [emptyItem] }
    : {
        title: claim.title,
        purpose: claim.purpose,
        items: claim.items.map((item): FormItem => ({
          category: item.category,
          description: item.description,
          expenseDate: item.expenseDate,
          amount: item.amount,
          receiptRef: item.receiptRef,
          receiptFiles: item.receiptFiles.map(attachedReceiptFile),
        })),
      };

// Only `READY` files go into the body (F-11 §2.1).
const readyIds = (files: PickedReceiptFile[]) =>
  files.flatMap((file) =>
    file.status === "ready" && file.id !== undefined ? [file.id] : []
  );

// The server names a line item's Receipt File errors after `receiptFileIds`; the form keeps them under its picker.
const formFieldErrors = (problem: Parameters<typeof problemFieldErrors>[0]) =>
  Object.fromEntries(
    Object.entries(problemFieldErrors(problem)).map(([name, error]) => [
      name.replace(/\.receiptFileIds$/u, ".receiptFiles"),
      error,
    ])
  );

// The shape checks of the generated schema, with the contract's field messages (F-02 §1.4). The form keeps every value
// as text, so each field is checked by the schema of the same field.
const claimSchema = z.object({
  title: contractField(zClaimInput.shape.title),
  purpose: contractField(zClaimInput.shape.purpose),
  items: z.array(
    z.object({
      category: contractField(zLineItemInput.shape.category),
      description: contractField(zLineItemInput.shape.description),
      expenseDate: contractField(zLineItemInput.shape.expenseDate),
      amount: contractField(zLineItemInput.shape.amount),
      receiptRef: contractField(zLineItemInput.shape.receiptRef),
      receiptFiles: z.array(z.custom<PickedReceiptFile>()),
    })
  ),
});

// BR-06: a claim total is at most 50,000.00 THB (F-02 §2.1).
const maxTotalSatang = 5_000_000;

// The sum of the amounts typed so far that are in the right format. It is display only and never sent (BR-08).
const runningTotal = (items: { amount: string }[]) =>
  items.reduce((sum, { amount }) => sum + (parseSatang(amount) ?? 0), 0);

type SubmitIntent = "primary" | "draft";

const isUploading = (items: FormItem[]) =>
  items.some(({ receiptFiles }) =>
    receiptFiles.some((file) => file.status === "uploading")
  );

// A submit error on the picker is the message of a server field error.
const zFieldError = z.object({ message: z.string() });

const firstError = (errors: unknown[]) =>
  zFieldError.safeParse(errors[0]).data?.message;

interface ClaimFormProps {
  initialValues?: ClaimValues;
  cancelHref?: string;
  error: unknown;
  onSave: (body: ClaimInput, intent: SubmitIntent) => Promise<void>;
}

export const ClaimForm = ({
  initialValues,
  cancelHref,
  error,
  onSave,
}: ClaimFormProps) => {
  const [intent, setIntent] = useState<SubmitIntent>("primary");
  const editing = cancelHref !== undefined;

  // The running uploads, by picker row key, so Cancel can abort one.
  const uploads = useRef(new Map<string, AbortController>());

  useEffect(() => {
    const running = uploads.current;

    return () => {
      for (const upload of running.values()) {
        upload.abort();
      }
    };
  }, []);

  const form = useAppForm({
    defaultValues: formValues(initialValues),
    validators: { onSubmit: claimSchema },
    onSubmitMeta: { intent },
    // Awaiting the request keeps `isSubmitting` true until it settles, so `submit` ignores clicks in the meantime.
    onSubmit: async ({ value, meta }) => {
      try {
        // The submit validator has checked the values, so this parse returns them in the API's types.
        const body = claimSchema.parse(value);

        await onSave(
          {
            ...body,
            items: body.items.map(({ receiptFiles, ...item }) => ({
              ...item,
              receiptFileIds: readyIds(receiptFiles),
            })),
          },
          meta.intent
        );
      } catch (error_) {
        if (isProblem(error_)) {
          // Each server error goes under its input, as `items[1].expenseDate`; the values stay as typed.
          form.setErrorMap({
            onSubmit: { fields: formFieldErrors(error_) },
          });
        }
      }
    },
  });

  // Updates one picker row wherever it is, since rows above it may be removed while it uploads. `null` drops it.
  const patchFile = (key: string, patch: Partial<PickedReceiptFile> | null) => {
    form.setFieldValue("items", (items) =>
      items.map((item) => ({
        ...item,
        receiptFiles:
          patch === null
            ? item.receiptFiles.filter((file) => file.key !== key)
            : item.receiptFiles.map((file) =>
                file.key === key ? { ...file, ...patch } : file
              ),
      }))
    );
  };

  const findFile = (key: string) =>
    form
      .getFieldValue("items")
      .flatMap((item) => item.receiptFiles)
      .find((file) => file.key === key);

  // Creates the row, sends the bytes to the signed URL, then asks the server to check them (F-11 §1.2).
  const upload = async (key: string, file: File) => {
    const controller = new AbortController();
    const { signal } = controller;
    uploads.current.set(key, controller);

    try {
      const created = await createReceiptFile({
        body: { filename: file.name, contentType: file.type, size: file.size },
        signal,
        throwOnError: true,
      });

      const { id, uploadUrl, uploadHeaders } = created.data.data;
      patchFile(key, { id });

      await putReceiptFile({
        url: uploadUrl,
        headers: uploadHeaders,
        file,
        signal,
        onProgress: (progress) => {
          patchFile(key, { progress });
        },
      });
      await completeReceiptFile({ path: { id }, signal, throwOnError: true });
      patchFile(key, { status: "ready", progress: 1 });
      uploads.current.delete(key);
    } catch (error_) {
      uploads.current.delete(key);

      if (signal.aborted) {
        return;
      }

      // A failed create or complete leaves no row on the server; a failed `PUT` leaves one for Remove to delete.
      patchFile(
        key,
        isProblem(error_)
          ? {
              status: "failed",
              id: undefined,
              error: error_.errors?.[0]?.message ?? error_.title,
            }
          : { status: "failed", error: receiptMessages.failed }
      );
    }
  };

  // Starts uploading the files that pass the client checks, and returns the message for the first one that does not.
  const addFiles = (index: number, files: File[]) => {
    const count = form.getFieldValue("items")[index].receiptFiles.length;
    const accepted: File[] = [];
    let problem: string | null = null;

    for (const file of files) {
      const fileProblem =
        receiptFileProblem(file) ??
        (count + accepted.length >= maxReceiptFiles
          ? receiptMessages.count
          : null);

      if (fileProblem === null) {
        accepted.push(file);
      } else {
        problem ??= fileProblem;
      }
    }

    const picked = accepted.map((file) => ({
      file,
      row: {
        key: crypto.randomUUID(),
        filename: file.name,
        size: file.size,
        status: "uploading" as const,
        progress: 0,
        attached: false,
      },
    }));

    form.setFieldValue("items", (items) =>
      items.map((item, itemIndex) =>
        itemIndex === index
          ? {
              ...item,
              receiptFiles: [
                ...item.receiptFiles,
                ...picked.map(({ row }) => row),
              ],
            }
          : item
      )
    );

    for (const { file, row } of picked) {
      void upload(row.key, file);
    }

    return problem;
  };

  // Remove drops an attached file from the form only; saving detaches it (F-11 §2.3). A file uploaded in this form is
  // deleted at once.
  const removeFile = (key: string) => {
    const file = findFile(key);
    patchFile(key, null);

    if (file?.id !== undefined && !file.attached) {
      void deleteReceiptFile({ path: { id: file.id } });
    }
  };

  const cancelFile = (key: string) => {
    uploads.current.get(key)?.abort();
    removeFile(key);
  };

  const submit = (nextIntent: SubmitIntent) => {
    // F02-AC-13: a second click lands before the busy Submit renders. `handleSubmit` sets `isSubmitting` before it
    // awaits anything, so this check stops a double-click from sending the claim twice. Nothing is sent while a
    // Receipt File uploads (F-11 §2.1).
    if (form.state.isSubmitting || isUploading(form.state.values.items)) {
      return;
    }

    setIntent(nextIntent);

    // Earlier server errors would keep the form from submitting; the server answers again for these values.
    form.setErrorMap({ onSubmit: { fields: {} } });
    void form.handleSubmit({ intent: nextIntent });
  };

  const problem = isProblem(error) ? error : null;
  const fieldErrors = problem === null ? {} : formFieldErrors(problem);

  // `items` (the count) and `total` have no input of their own, so their messages show above Submit.
  const claimErrors = (total: number) =>
    ["items", "total"].flatMap((name) =>
      // The total message goes once the running total is back within BR-06.
      name in fieldErrors && (name !== "total" || total > maxTotalSatang)
        ? [fieldErrors[name].message]
        : []
    );

  const hasFieldErrors = Object.keys(fieldErrors).length > 0;

  return (
    <VStack
      as="form"
      gap={4}
      hAlign="stretch"
      onSubmit={(event) => {
        event.preventDefault();
        submit("primary");
      }}
    >
      <PageHeader
        description="Add one line item for each paid expense, with its receipt reference."
        title={editing ? "Edit Claim" : "New Claim"}
      />

      <form.AppField name="title">
        {(field) => <field.TextField label="Title" />}
      </form.AppField>

      <form.AppField name="purpose">
        {(field) => <field.TextAreaField label="Purpose" />}
      </form.AppField>

      <Heading level={2}>Line items</Heading>

      <form.Field mode="array" name="items">
        {(items) => (
          <VStack gap={4} hAlign="stretch">
            {items.state.value.map((_, index) => (
              // Rows have no id of their own, and removing one re-reads every value by position. Each field has a grid
              // track of its own, so an error under one field does not move the others.
              // oxlint-disable-next-line react/no-array-index-key
              <VStack gap={2} hAlign="stretch" key={index}>
                <Grid align="start" columns={{ minWidth: 160, max: 6 }} gap={2}>
                  <form.AppField name={`items[${index}].category`}>
                    {(field) => (
                      <field.SelectField
                        label="Category"
                        options={categoryOptions}
                        placeholder="Choose a category"
                      />
                    )}
                  </form.AppField>
                  <form.AppField name={`items[${index}].description`}>
                    {(field) => <field.TextField label="Description" />}
                  </form.AppField>
                  <form.AppField name={`items[${index}].expenseDate`}>
                    {(field) => <field.DateField label="Expense date" />}
                  </form.AppField>
                  <form.AppField name={`items[${index}].amount`}>
                    {(field) => (
                      <field.TextField
                        inputMode="decimal"
                        label="Amount"
                        placeholder="1250.00"
                      />
                    )}
                  </form.AppField>
                  <form.AppField name={`items[${index}].receiptRef`}>
                    {(field) => <field.TextField label="Receipt reference" />}
                  </form.AppField>
                  <HStack>
                    <Button
                      isDisabled={items.state.value.length === 1}
                      label="Remove"
                      onClick={() => {
                        items.removeValue(index);
                      }}
                      variant="ghost"
                    />
                  </HStack>
                </Grid>
                <form.Field name={`items[${index}].receiptFiles`}>
                  {(field) => (
                    <ReceiptFilePicker
                      error={firstError(field.state.meta.errors)}
                      files={field.state.value}
                      onAdd={(files) => addFiles(index, files)}
                      onCancel={cancelFile}
                      onRemove={removeFile}
                    />
                  )}
                </form.Field>
              </VStack>
            ))}
            <HStack>
              <Button
                isDisabled={items.state.value.length >= maxLineItems}
                label="Add line item"
                onClick={() => {
                  items.pushValue(emptyItem);
                }}
              />
            </HStack>
          </VStack>
        )}
      </form.Field>

      <form.Subscribe selector={(state) => runningTotal(state.values.items)}>
        {(total) => (
          <>
            <Text
              type="body"
              weight="bold"
            >{`Total ${formatBaht(total)}`}</Text>
            {claimErrors(total).map((message) => (
              <Banner key={message} status="error" title={message} />
            ))}
          </>
        )}
      </form.Subscribe>

      {error !== null && !hasFieldErrors ? (
        <Banner
          description={
            problem === null ? undefined : `Request ID: ${problem.requestId}`
          }
          endContent={
            <Button
              label="Try again"
              onClick={() => {
                submit(intent);
              }}
              size="sm"
            />
          }
          status="error"
          title="Something went wrong."
        />
      ) : null}

      <form.Subscribe
        selector={(state) => ({
          isSubmitting: state.isSubmitting,
          busy: state.isSubmitting || isUploading(state.values.items),
        })}
      >
        {({ isSubmitting, busy }) => (
          <HStack>
            <Button
              isDisabled={busy}
              isLoading={isSubmitting && intent === "primary"}
              label={editing ? "Save changes" : "Submit"}
              type="submit"
              variant="primary"
            />
            {editing ? (
              <Link href={cancelHref}>Cancel</Link>
            ) : (
              <Button
                isDisabled={busy}
                isLoading={isSubmitting && intent === "draft"}
                label="Save as draft"
                onClick={() => {
                  submit("draft");
                }}
                variant="secondary"
              />
            )}
          </HStack>
        )}
      </form.Subscribe>
    </VStack>
  );
};
