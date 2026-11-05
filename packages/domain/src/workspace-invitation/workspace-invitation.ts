import {
  EmailAddress,
  WorkspaceId,
  WorkspaceInvitationId,
} from "@recount/kernel";
import type { DateTime } from "effect";
import { Effect, Schema } from "effect";

import {
  WorkspaceInvitationExpiredError,
  WorkspaceInvitationNotPendingError,
} from "./workspace-invitation-errors.ts";
import {
  WorkspaceInvitationStatus,
  workspaceInvitationStatusAt,
} from "./workspace-invitation-status.ts";

export const WorkspaceInvitation = Schema.Struct({
  id: WorkspaceInvitationId,
  workspaceId: WorkspaceId,
  email: EmailAddress,
  status: WorkspaceInvitationStatus,
  expiresAt: Schema.DateTimeUtc,
});

export type WorkspaceInvitation = typeof WorkspaceInvitation.Type;

/** Only a pending invitation that has not expired can be accepted. */
export const acceptWorkspaceInvitation = Effect.fnUntraced(function* (
  invitation: WorkspaceInvitation,
  now: DateTime.Utc
): Effect.fn.Return<
  WorkspaceInvitation,
  WorkspaceInvitationExpiredError | WorkspaceInvitationNotPendingError
> {
  const status = workspaceInvitationStatusAt(invitation, now);

  if (status === "expired") {
    return yield* new WorkspaceInvitationExpiredError({
      invitationId: invitation.id,
    });
  }

  if (status !== "pending") {
    return yield* new WorkspaceInvitationNotPendingError({
      invitationId: invitation.id,
      status,
    });
  }

  return WorkspaceInvitation.make({ ...invitation, status: "accepted" });
});

/** A pending invitation can be revoked, also after it expired. */
export const revokeWorkspaceInvitation = Effect.fnUntraced(function* (
  invitation: WorkspaceInvitation
): Effect.fn.Return<WorkspaceInvitation, WorkspaceInvitationNotPendingError> {
  if (invitation.status !== "pending") {
    return yield* new WorkspaceInvitationNotPendingError({
      invitationId: invitation.id,
      status: invitation.status,
    });
  }

  return WorkspaceInvitation.make({ ...invitation, status: "revoked" });
});
