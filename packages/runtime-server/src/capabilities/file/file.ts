import type { WorkspaceId } from "@recount/kernel";
import { FileId } from "@recount/kernel";
import { Schema } from "effect";

export const File = Schema.Struct({
  id: FileId,
  contentType: Schema.Literals(["image/png", "image/webp"]),
});

export type File = typeof File.Type;

export const fileKey = (params: { workspaceId: WorkspaceId; fileId: FileId }) =>
  `${params.workspaceId}/${params.fileId}`;
