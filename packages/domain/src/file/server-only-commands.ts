import {
  anyWorkspaceMember,
  FileId,
  generateUuid,
  HttpUrlString,
  WorkspaceCommand,
} from "@recount/kernel";
import { Effect, Schema } from "effect";

import { File } from "./file.ts";

const FileUpload = Schema.Struct({ signedUploadUrl: HttpUrlString });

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
    lane: "server-only",
    access: anyWorkspaceMember,
    rejects: [],
    success: FileUpload,
  }
);

export type CreateFileCommand = typeof CreateFileCommand.Type;
