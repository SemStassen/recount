import {
  WorkspaceId,
  WorkspaceInvitationId,
  EmailAddress,
  WorkspaceInvitationStatus,
} from "@recount/kernel";
import { Schema } from "effect";

export const WorkspaceInvitation = Schema.Struct({
  id: WorkspaceInvitationId,
  workspaceId: WorkspaceId,
  email: EmailAddress,
  status: WorkspaceInvitationStatus,
  expiresAt: Schema.DateTimeUtc,
});

export type WorkspaceInvitation = typeof WorkspaceInvitation.Type;
