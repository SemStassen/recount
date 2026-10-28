import { Context } from "effect";
import type { Effect, Option } from "effect";

export interface StoredFile {
  readonly bytes: Uint8Array;
  readonly contentType: string;
}

/** Storage failures are defects. */
interface FileStorageShape {
  readonly put: (key: string, file: StoredFile) => Effect.Effect<void>;
  readonly get: (key: string) => Effect.Effect<Option.Option<StoredFile>>;
  readonly delete: (key: string) => Effect.Effect<void>;
}

export class FileStorage extends Context.Service<
  FileStorage,
  FileStorageShape
>()("@recount/runtime-server/FileStorage") {}
