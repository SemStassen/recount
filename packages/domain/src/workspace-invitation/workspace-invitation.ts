import {
  EmailAddress,
  WorkspaceId,
  WorkspaceInvitationId,
} from "@recount/kernel";
import { DateTime, Effect, Schema } from "effect";

import {
  WorkspaceInvitationExpiredError,
  WorkspaceInvitationNotPendingError,
} from "./workspace-invitation-errors.ts";
import { WorkspaceInvitationStatus } from "./workspace-invitation-status.ts";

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

/** An invitation is valid for seven days after it is sent. */
export function makePendingWorkspaceInvitation(
  invitation: Pick<WorkspaceInvitation, "id" | "workspaceId" | "email">,
  now: DateTime.Utc
): PendingWorkspaceInvitation {
  return PendingWorkspaceInvitation.make({
    ...invitation,
    status: "pending",
    expiresAt: expiresAtFrom(now),
  });
}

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

  return PendingWorkspaceInvitation.make({ ...invitation, status: "pending" });
});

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

/** Resending keeps the link and restarts its seven days, also after it expired. */
export function resendWorkspaceInvitation(
  invitation: PendingWorkspaceInvitation,
  now: DateTime.Utc
): PendingWorkspaceInvitation {
  return PendingWorkspaceInvitation.make({
    ...invitation,
    expiresAt: expiresAtFrom(now),
  });
}

/** A pending invitation can be revoked, also after it expired. */
export function revokeWorkspaceInvitation(
  invitation: PendingWorkspaceInvitation
): WorkspaceInvitation {
  return WorkspaceInvitation.make({ ...invitation, status: "revoked" });
}

function expiresAtFrom(sentAt: DateTime.Utc): DateTime.Utc {
  return DateTime.add(sentAt, { days: 7 });
}
