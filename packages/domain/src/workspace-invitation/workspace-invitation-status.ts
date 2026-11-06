import { DateTime, Schema } from "effect";

export const WorkspaceInvitationStatus = Schema.Literals([
  "pending",
  "accepted",
  "revoked",
]);

export type WorkspaceInvitationStatus = typeof WorkspaceInvitationStatus.Type;

/** The status a reader sees: the stored status, or expired. */
export const CurrentWorkspaceInvitationStatus = Schema.Literals([
  ...WorkspaceInvitationStatus.literals,
  "expired",
]);

export type CurrentWorkspaceInvitationStatus =
  typeof CurrentWorkspaceInvitationStatus.Type;

/** The stored status does not change at expiry, so a pending invitation reads as expired from `expiresAt` on. */
export function workspaceInvitationStatusAt(
  invitation: {
    readonly status: WorkspaceInvitationStatus;
    readonly expiresAt: DateTime.Utc;
  },
  now: DateTime.Utc
): CurrentWorkspaceInvitationStatus {
  return invitation.status === "pending" &&
    DateTime.isLessThanOrEqualTo(invitation.expiresAt, now)
    ? "expired"
    : invitation.status;
}
