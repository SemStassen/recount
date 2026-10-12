import {
  EmailAddress,
  WorkspaceId,
  WorkspaceInvitationId,
} from "@recount/kernel";
import type { DateTime } from "effect";
import { Schema } from "effect";

export const WorkspaceInvitationStatus = Schema.Literals([
  "pending",
  "accepted",
  "cancelled",
]);

export const WorkspaceInvitation = Schema.Struct({
  id: WorkspaceInvitationId,
  workspaceId: WorkspaceId,
  email: EmailAddress,
  status: WorkspaceInvitationStatus,
  expiresAt: Schema.DateTimeUtc,
});

export type WorkspaceInvitation = typeof WorkspaceInvitation.Type;

export const isWorkspaceInvitationExpired = (
  invitation: WorkspaceInvitation,
  now: DateTime.Utc
) => invitation.expiresAt.epochMilliseconds <= now.epochMilliseconds;
