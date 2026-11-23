import { File } from "@recount/domain/file";
import {
  anyWorkspaceMember,
  FileId,
  generateUuid,
  TaggedCommand,
} from "@recount/kernel";
import { Effect, Schema } from "effect";

export const CreateFileCommand = TaggedCommand(
  "file/CreateFile",
  {
    id: FileId.pipe(
      Schema.withConstructorDefault(
        Effect.sync(() => FileId.make(generateUuid()))
      )
    ),
    contentType: File.fields.contentType,
  },
  { access: anyWorkspaceMember, rejects: [] }
);

export type CreateFileCommand = typeof CreateFileCommand.Type;
