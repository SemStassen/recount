import { createUploadMutation } from "#atoms/uploads.ts";

import { useWorkspaceAtomSet } from "./workspace-atoms.ts";

interface UploadableFile {
  readonly blob: Blob;
  readonly contentType: "image/png" | "image/webp";
}

/** Uploads a file straight to storage and resolves with its key. */
export function useUploadFile() {
  const createUpload = useWorkspaceAtomSet(createUploadMutation, {
    mode: "promise",
  });

  return async ({ blob, contentType }: UploadableFile) => {
    const { key, uploadUrl } = await createUpload({ contentType });

    const response = await fetch(uploadUrl, {
      method: "PUT",
      body: blob,
      headers: { "content-type": contentType },
    });

    if (!response.ok) {
      throw new Error(`Upload failed with status ${response.status}`);
    }

    return key;
  };
}
