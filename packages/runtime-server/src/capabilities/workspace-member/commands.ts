import { ImportedWorkspaceMember } from "@recount/domain/workspace-member";
import { UserId, WorkspaceId, WorkspaceRole } from "@recount/kernel";
import { Schema } from "effect";

export const CreateWorkspaceMemberCommand = Schema.Struct({
  workspaceId: WorkspaceId,
  userId: UserId,
  fullName: Schema.String,
  role: WorkspaceRole,
});

export type CreateWorkspaceMemberCommand =
  typeof CreateWorkspaceMemberCommand.Type;

export const ClaimImportedWorkspaceMemberCommand = Schema.Struct({
  workspaceId: WorkspaceId,
  importedWorkspaceMember: ImportedWorkspaceMember,
  userId: UserId,
  role: WorkspaceRole,
});

export type ClaimImportedWorkspaceMemberCommand =
  typeof ClaimImportedWorkspaceMemberCommand.Type;
