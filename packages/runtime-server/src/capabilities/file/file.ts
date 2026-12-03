import type { FileId, WorkspaceId } from "@recount/kernel";

export const fileKey = (params: { workspaceId: WorkspaceId; fileId: FileId }) =>
  `${params.workspaceId}/${params.fileId}`;
