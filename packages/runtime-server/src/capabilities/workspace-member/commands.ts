import {
  UserId,
  WorkspaceId,
  WorkspaceMemberId,
  WorkspaceRole,
} from "@recount/kernel";
import { Schema } from "effect";

export const CreateWorkspaceMemberCommand = Schema.Struct({
  workspaceId: WorkspaceId,
  userId: UserId,
  fullName: Schema.String,
  role: WorkspaceRole,
});

export type CreateWorkspaceMemberCommand =
  typeof CreateWorkspaceMemberCommand.Type;

export const AdmitWorkspaceMemberCommand = Schema.Struct({
  ...CreateWorkspaceMemberCommand.fields,
  /** The Imported Member that the User claims, while it is still Imported. */
  importedWorkspaceMemberId: Schema.NullOr(WorkspaceMemberId),
});

export type AdmitWorkspaceMemberCommand =
  typeof AdmitWorkspaceMemberCommand.Type;
