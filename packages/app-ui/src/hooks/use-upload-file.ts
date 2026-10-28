import { createFileMutation } from "#atoms/files.ts";

import { useWorkspaceAtomSet } from "./workspace-atoms.ts";

interface UploadableFile {
  readonly blob: Blob;
  readonly contentType: "image/png" | "image/webp";
}

/** Records a file, uploads it straight to storage, and resolves with its id. */
export function useUploadFile() {
  const createFile = useWorkspaceAtomSet(createFileMutation, {
    mode: "promise",
  });

  return async ({ blob, contentType }: UploadableFile) => {
    const { id, signedUploadUrl } = await createFile({ contentType });

    const response = await fetch(signedUploadUrl, {
      method: "PUT",
      body: blob,
      headers: { "content-type": contentType },
    });

    if (!response.ok) {
      throw new Error(`Upload failed with status ${response.status}`);
    }

    return id;
  };
}
