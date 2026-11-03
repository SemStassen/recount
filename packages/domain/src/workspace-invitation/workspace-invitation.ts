import {
  EmailAddress,
  WorkspaceId,
  WorkspaceInvitationId,
} from "@recount/kernel";
import { DateTime, Schema } from "effect";

export const WorkspaceInvitationStatus = Schema.Literals([
  "pending",
  "accepted",
  "revoked",
]);

export type WorkspaceInvitationStatus = typeof WorkspaceInvitationStatus.Type;

export const WorkspaceInvitation = Schema.Struct({
  id: WorkspaceInvitationId,
  workspaceId: WorkspaceId,
  email: EmailAddress,
  status: WorkspaceInvitationStatus,
  expiresAt: Schema.DateTimeUtc,
});

export type WorkspaceInvitation = typeof WorkspaceInvitation.Type;

/** The stored status does not change at expiry, so a pending invitation reads as expired from `expiresAt` on. */
export function workspaceInvitationStatusAt(
  invitation: Pick<WorkspaceInvitation, "status" | "expiresAt">,
  now: DateTime.Utc
): WorkspaceInvitationStatus | "expired" {
  return invitation.status === "pending" &&
    DateTime.isLessThanOrEqualTo(invitation.expiresAt, now)
    ? "expired"
    : invitation.status;
}
