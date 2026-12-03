import {
  EmailAddress,
  WorkspaceId,
  WorkspaceInvitationId,
  WorkspaceMemberId,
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
  /** Accepting claims this Inactive Workspace Member, with its history. */
  inactiveWorkspaceMemberId: Schema.NullOr(WorkspaceMemberId).pipe(
    Schema.withConstructorDefault(Effect.succeed(null))
  ),
  status: WorkspaceInvitationStatus,
  expiresAt: Schema.DateTimeUtc,
}).annotate({ identifier: "WorkspaceInvitation" });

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
      workspaceInvitationId: invitation.id,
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
  if (
    invitation.status === "pending" &&
    DateTime.isLessThanOrEqualTo(invitation.expiresAt, now)
  ) {
    return "expired";
  }

  return invitation.status;
}

export function workspaceInvitationExpiresAt(
  sentAt: DateTime.Utc
): DateTime.Utc {
  return DateTime.add(sentAt, { days: 7 });
}

export const markWorkspaceInvitationAccepted = Effect.fnUntraced(function* (
  invitation: PendingWorkspaceInvitation,
  now: DateTime.Utc
): Effect.fn.Return<WorkspaceInvitation, WorkspaceInvitationExpiredError> {
  if (workspaceInvitationStatusAt(invitation, now) === "expired") {
    return yield* new WorkspaceInvitationExpiredError({
      workspaceInvitationId: invitation.id,
    });
  }

  return WorkspaceInvitation.make({ ...invitation, status: "accepted" });
});

/** A pending invitation can be revoked, also after it expired. */
export function markWorkspaceInvitationRevoked(
  invitation: PendingWorkspaceInvitation
): WorkspaceInvitation {
  return WorkspaceInvitation.make({ ...invitation, status: "revoked" });
}
