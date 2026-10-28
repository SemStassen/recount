import { Context } from "effect";
import type { Effect, Option } from "effect";

export interface StoredFile {
  readonly bytes: Uint8Array;
  readonly contentType: string;
}

/** Storage failures are defects. */
interface FileStorageShape {
  /** Returns a URL that accepts one `PUT` of a file with this content type. */
  readonly createSignedUploadUrl: (params: {
    key: string;
    contentType: string;
  }) => Effect.Effect<string>;
  readonly get: (key: string) => Effect.Effect<Option.Option<StoredFile>>;
}

export class FileStorage extends Context.Service<
  FileStorage,
  FileStorageShape
>()("@recount/runtime-server/FileStorage") {}
