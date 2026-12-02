import type { ReceiptFile } from "#/lib/api/types.gen";
import { zReceiptFileContentType } from "#/lib/api/zod.gen";

// The client checks of the Receipt File picker (F-11 §2.1). They are for fast feedback only; the server checks again.
const maxReceiptSize = 10 * 1024 * 1024;

export const maxReceiptFiles = 5;

export const receiptMessages = {
  type: "File must be a JPEG, PNG, WebP, or PDF.",
  size: "File must be 10 MB or smaller and not empty.",
  count: "A line item can have at most 5 receipt files.",
  failed: "The upload failed. Try again.",
};

// The message for a file the browser must not upload, or null when it passes the client checks.
export const receiptFileProblem = (file: File) => {
  if (!zReceiptFileContentType.safeParse(file.type).success) {
    return receiptMessages.type;
  }

  if (file.size === 0 || file.size > maxReceiptSize) {
    return receiptMessages.size;
  }

  return null;
};

// A Receipt File on the form. `id` is set once the server created the row; `attached` marks a file the loaded claim
// already has, which Remove only drops from the form.
export interface PickedReceiptFile {
  key: string;
  id?: string;
  filename: string;
  size: number;
  status: "uploading" | "ready" | "failed";
  progress: number;
  attached: boolean;
  error?: string;
}

export const attachedReceiptFile = (file: ReceiptFile): PickedReceiptFile => ({
  key: file.id,
  id: file.id,
  filename: file.filename,
  size: file.size,
  status: "ready",
  progress: 1,
  attached: true,
});

// "512 B", "12.3 KB", "2.4 MB".
export const formatFileSize = (bytes: number) => {
  if (bytes < 1024) {
    return `${bytes} B`;
  }

  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }

  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

export const receiptContentHref = (id: string) =>
  `/api/v1/receipt-files/${id}/content`;

// Sends the file to its presigned URL. `fetch` reports no upload progress, so this uses XMLHttpRequest (F-11 §2.1).
export const putReceiptFile = async ({
  url,
  headers,
  file,
  signal,
  onProgress,
}: {
  url: string;
  headers: Record<string, string>;
  file: File;
  signal: AbortSignal;
  onProgress: (fraction: number) => void;
}) => {
  // XMLHttpRequest reports its end through events, so a promise wraps it.
  // oxlint-disable-next-line promise/avoid-new
  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();

    xhr.open("PUT", url);

    for (const [name, value] of Object.entries(headers)) {
      xhr.setRequestHeader(name, value);
    }

    xhr.upload.addEventListener("progress", (event) => {
      if (event.lengthComputable) {
        onProgress(event.loaded / event.total);
      }
    });
    xhr.addEventListener("load", () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve();
      } else {
        reject(new Error(`Upload answered ${xhr.status}`));
      }
    });
    xhr.addEventListener("error", () => {
      reject(new Error("Upload failed"));
    });
    xhr.addEventListener("abort", () => {
      reject(new DOMException("Upload cancelled", "AbortError"));
    });
    signal.addEventListener(
      "abort",
      () => {
        xhr.abort();
      },
      { once: true }
    );

    xhr.send(file);
  });
};
