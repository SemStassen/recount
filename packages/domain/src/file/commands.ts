import {
  FileId,
  generateUuid,
  HttpUrlString,
  WorkspaceCommand,
} from "@recount/kernel";
import { Effect, Schema } from "effect";

import { File } from "./file.ts";

export const CreateFileCommand = WorkspaceCommand(
  "file/CreateFile",
  {
    fileId: FileId.pipe(
      Schema.withConstructorDefault(
        Effect.sync(() => FileId.make(generateUuid()))
      )
    ),
    contentType: File.fields.contentType,
  },
  {
    access: [],
    rejects: [],
    success: Schema.Struct({ signedUploadUrl: HttpUrlString }),
  }
);

export type CreateFileCommand = typeof CreateFileCommand.Type;
