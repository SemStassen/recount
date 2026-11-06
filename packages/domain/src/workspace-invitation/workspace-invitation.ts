import {
  EmailAddress,
  WorkspaceId,
  WorkspaceInvitationId,
  WorkspaceInvitationStatus,
} from "@recount/kernel";
import { DateTime, Effect, Schema } from "effect";

import {
  WorkspaceInvitationExpiredError,
  WorkspaceInvitationNotPendingError,
} from "./workspace-invitation-errors.ts";

export const WorkspaceInvitation = Schema.Struct({
  id: WorkspaceInvitationId,
  workspaceId: WorkspaceId,
  email: EmailAddress,
  status: WorkspaceInvitationStatus,
  expiresAt: Schema.DateTimeUtc,
});

export type WorkspaceInvitation = typeof WorkspaceInvitation.Type;

export const PendingWorkspaceInvitation = Schema.Struct({
  ...WorkspaceInvitation.fields,
  status: WorkspaceInvitationStatus.pick(["pending"]),
});

export type PendingWorkspaceInvitation = typeof PendingWorkspaceInvitation.Type;

export const requirePendingWorkspaceInvitation = Effect.fnUntraced(function* (
  invitation: WorkspaceInvitation
): Effect.fn.Return<
  PendingWorkspaceInvitation,
  WorkspaceInvitationNotPendingError
> {
  if (invitation.status !== "pending") {
    return yield* new WorkspaceInvitationNotPendingError({
      invitationId: invitation.id,
      status: invitation.status,
    });
  }

  return PendingWorkspaceInvitation.make({
    ...invitation,
    status: invitation.status,
  });
});

/** The stored status does not change at expiry, so a pending invitation reads as expired from `expiresAt` on. */
export function workspaceInvitationStatusAt(
  invitation: {
    readonly status: WorkspaceInvitationStatus;
    readonly expiresAt: DateTime.Utc;
  },
  now: DateTime.Utc
): WorkspaceInvitationStatus | "expired" {
  return invitation.status === "pending" &&
    DateTime.isLessThanOrEqualTo(invitation.expiresAt, now)
    ? "expired"
    : invitation.status;
}

/** A pending invitation can be accepted until it expires. */
export const acceptWorkspaceInvitation = Effect.fnUntraced(function* (
  invitation: PendingWorkspaceInvitation,
  now: DateTime.Utc
): Effect.fn.Return<WorkspaceInvitation, WorkspaceInvitationExpiredError> {
  if (workspaceInvitationStatusAt(invitation, now) === "expired") {
    return yield* new WorkspaceInvitationExpiredError({
      invitationId: invitation.id,
    });
  }

  return WorkspaceInvitation.make({ ...invitation, status: "accepted" });
});

/** A pending invitation can be revoked, also after it expired. */
export function revokeWorkspaceInvitation(
  invitation: PendingWorkspaceInvitation
): WorkspaceInvitation {
  return WorkspaceInvitation.make({ ...invitation, status: "revoked" });
}
