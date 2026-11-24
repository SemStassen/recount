import {
  anyWorkspaceMember,
  FileId,
  generateUuid,
  WorkspaceCommand,
} from "@recount/kernel";
import { Effect, Schema } from "effect";

import { FileAlreadyExistsError } from "./file-errors.ts";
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
  { access: anyWorkspaceMember, rejects: [FileAlreadyExistsError] }
);

export type CreateFileCommand = typeof CreateFileCommand.Type;
