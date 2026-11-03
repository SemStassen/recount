import { HttpUrlString } from "@recount/kernel";
import type { FileId, WorkspaceId } from "@recount/kernel";
import { Context, Effect, Layer, Schema } from "effect";

import { fileKey } from "./file.ts";

const FileUrlsOptions = Schema.Struct({
  baseUrl: HttpUrlString,
});

export type FileUrlsOptions = typeof FileUrlsOptions.Encoded;

interface FileUrlsShape {
  /** Returns the public URL that serves a File. */
  readonly make: (params: {
    workspaceId: WorkspaceId;
    fileId: FileId;
  }) => string;
}

export class FileUrls extends Context.Service<FileUrls, FileUrlsShape>()(
  "@recount/runtime-server/file/FileUrls"
) {
  static readonly layer = (options: FileUrlsOptions) =>
    Layer.effect(
      FileUrls,
      Effect.gen(function* () {
        const config = yield* Schema.decodeEffect(FileUrlsOptions)(options);

        return FileUrls.of({
          make: (params) => `${config.baseUrl}/${fileKey(params)}`,
        });
      })
    );
}
