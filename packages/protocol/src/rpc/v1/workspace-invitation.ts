import {
  WorkspaceId,
  WorkspaceInvitationId,
  EmailAddress,
  WorkspaceMemberId,
} from "@recount/kernel";
import { Schema } from "effect";

export const WorkspaceInvitationStatus = Schema.Literals([
  "pending",
  "accepted",
  "revoked",
]);

export const WorkspaceInvitation = Schema.Struct({
  id: WorkspaceInvitationId,
  workspaceId: WorkspaceId,
  email: EmailAddress,
  importedWorkspaceMemberId: Schema.NullOr(WorkspaceMemberId),
  status: WorkspaceInvitationStatus,
  expiresAt: Schema.DateTimeUtc,
});

export type WorkspaceInvitation = typeof WorkspaceInvitation.Type;
