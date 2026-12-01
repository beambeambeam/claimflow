import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { FileInput } from "@astryxdesign/core/FileInput";
import { VStack } from "@astryxdesign/core/Layout";
import { List, ListItem } from "@astryxdesign/core/List";
import { ProgressBar } from "@astryxdesign/core/ProgressBar";
import { Text } from "@astryxdesign/core/Text";
import { useState } from "react";

import type { PickedReceiptFile } from "#/features/claims/receipt-files";
import {
  formatFileSize,
  maxReceiptFiles,
} from "#/features/claims/receipt-files";

const FileDetails = ({ file }: { file: PickedReceiptFile }) => (
  <VStack gap={1} hAlign="stretch">
    <Text type="body" color="secondary">
      {formatFileSize(file.size)}
    </Text>
    {file.status === "uploading" ? (
      <ProgressBar
        isLabelHidden
        label={`Uploading ${file.filename}`}
        value={Math.round(file.progress * 100)}
      />
    ) : null}
    {file.error === undefined ? null : (
      <Text role="alert" type="body">
        {file.error}
      </Text>
    )}
  </VStack>
);

interface ReceiptFilePickerProps {
  files: PickedReceiptFile[];
  // The BR-18 error of the line item, from a 422.
  error?: string;
  // Starts uploading the files that pass the client checks, and returns the message for those that do not.
  onAdd: (files: File[]) => string | null;
  onCancel: (key: string) => void;
  onRemove: (key: string) => void;
}

// The Receipt File picker of one line item (F-11 §2.1).
export const ReceiptFilePicker = ({
  files,
  error,
  onAdd,
  onCancel,
  onRemove,
}: ReceiptFilePickerProps) => {
  const [notice, setNotice] = useState<string | null>(null);
  const message = notice ?? error;

  return (
    <VStack gap={2} hAlign="stretch">
      {files.length > 0 ? (
        <List aria-label="Receipt files" hasDividers>
          {files.map((file) => (
            <ListItem
              description={<FileDetails file={file} />}
              endContent={
                file.status === "uploading" ? (
                  <Button
                    label="Cancel"
                    onClick={() => {
                      onCancel(file.key);
                    }}
                    size="sm"
                    variant="ghost"
                  />
                ) : (
                  <Button
                    label="Remove"
                    onClick={() => {
                      onRemove(file.key);
                    }}
                    size="sm"
                    variant="ghost"
                  />
                )
              }
              itemKey={file.key}
              key={file.key}
              label={file.filename}
            />
          ))}
        </List>
      ) : null}
      {files.length < maxReceiptFiles ? (
        <FileInput
          description="JPEG, PNG, WebP, or PDF, up to 10 MB."
          isMultiple
          label="Add receipt file"
          mode="dropzone"
          onChange={(picked) => {
            const list = picked === null ? [] : [picked].flat();
            setNotice(list.length === 0 ? null : onAdd(list));
          }}
          value={[]}
        />
      ) : null}
      {message === undefined || message === null ? null : (
        <Banner role="alert" status="error" title={message} />
      )}
    </VStack>
  );
};
