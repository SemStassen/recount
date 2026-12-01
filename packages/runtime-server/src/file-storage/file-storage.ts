import { Context } from "effect";
import type { DateTime, Effect, Option } from "effect";

interface StoredFile {
  readonly bytes: Uint8Array;
  readonly contentType: string;
}

/** Storage failures are defects. */
interface FileStorageShape {
  /** Returns a presigned `PUT` URL for this content type and its expiration time. */
  readonly createSignedUploadUrl: (params: {
    key: string;
    contentType: string;
  }) => Effect.Effect<{
    readonly signedUploadUrl: string;
    readonly expiresAt: DateTime.Utc;
  }>;
  readonly get: (key: string) => Effect.Effect<Option.Option<StoredFile>>;
}

export class FileStorage extends Context.Service<
  FileStorage,
  FileStorageShape
>()("@recount/runtime-server/FileStorage") {}
