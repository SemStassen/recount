import { FileId, generateUuid } from "@recount/kernel";
import { Effect, Schema } from "effect";

import { File } from "./file.ts";

export const CreateFileCommand = Schema.Struct({
  id: FileId.pipe(
    Schema.withConstructorDefault(
      Effect.sync(() => FileId.make(generateUuid()))
    )
  ),
  contentType: File.fields.contentType,
});

export type CreateFileCommand = typeof CreateFileCommand.Type;
