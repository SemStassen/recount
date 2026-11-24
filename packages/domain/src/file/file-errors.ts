import { FileId } from "@recount/kernel";
import { Schema } from "effect";

export class FileAlreadyExistsError extends Schema.TaggedError<FileAlreadyExistsError>()(
  "file/FileAlreadyExistsError",
  { fileId: FileId }
) {}
