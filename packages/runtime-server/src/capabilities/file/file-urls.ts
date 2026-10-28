import type { FileId, WorkspaceId } from "@recount/kernel";
import { Context, Layer } from "effect";

import { fileKey } from "./file.ts";

interface FileUrlsShape {
  /** Returns the public URL that serves a File. */
  readonly make: (params: {
    workspaceId: WorkspaceId;
    fileId: FileId;
  }) => string;
}

export class FileUrls extends Context.Service<FileUrls, FileUrlsShape>()(
  "@recount/runtime-server/FileUrls"
) {
  static readonly layer = (baseUrl: string) =>
    Layer.succeed(
      FileUrls,
      FileUrls.of({ make: (params) => `${baseUrl}/${fileKey(params)}` })
    );
}
