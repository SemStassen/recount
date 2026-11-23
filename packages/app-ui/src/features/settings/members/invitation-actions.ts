import { hasPermission } from "@recount/kernel";
import type { WorkspaceInvitationView } from "@recount/protocol/rpc";
import { Icons } from "@recount/ui/icons";
import { Effect } from "effect";

import {
  resendWorkspaceInvitationMutation,
  revokeWorkspaceInvitationMutation,
} from "#atoms/workspace-invitation.ts";
import { defineAction } from "#lib/action.ts";
import type { Action } from "#lib/action.ts";
import { askConfirmation, showExitToast } from "#runtime/action-services.ts";

const invitationFailureMessages = {
  "rpc/WorkspaceInvitationNotFoundError": "This invitation no longer exists.",
  "rpc/WorkspaceInvitationNotPendingError":
    "This invitation was already accepted or revoked.",
} as const;

const resendInvitationAction = defineAction<WorkspaceInvitationView>({
  id: "invitation.resend",
  label: { short: "Resend", full: "Resend invitation" },
  icon: Icons.Rotate,
  isAvailable: (_, { self }) =>
    hasPermission(self.role, "manageWorkspaceMembers"),
  run: Effect.fnUntraced(function* (invitation) {
    const exit = yield* Effect.exit(
      resendWorkspaceInvitationMutation({ id: invitation.id })
    );

    yield* showExitToast(exit, {
      success: `Invitation sent to ${invitation.email} again`,
      failure: "Couldn't resend invitation",
      errorMessages: invitationFailureMessages,
    });
  }),
});

const revokeInvitationAction = defineAction<WorkspaceInvitationView>({
  id: "invitation.revoke",
  label: { short: "Revoke", full: "Revoke invitation" },
  icon: Icons.Close,
  isAvailable: (_, { self }) =>
    hasPermission(self.role, "manageWorkspaceMembers"),
  run: Effect.fnUntraced(function* (invitation) {
    const isConfirmed = yield* askConfirmation({
      title: `Revoke invitation for ${invitation.email}`,
      description:
        "The invitation link stops working. To invite them again, send a new invitation.",
      confirmLabel: "Revoke invitation",
    });

    if (!isConfirmed) {
      return;
    }

    const exit = yield* Effect.exit(
      revokeWorkspaceInvitationMutation({ id: invitation.id })
    );

    yield* showExitToast(exit, {
      success: `Invitation for ${invitation.email} revoked`,
      failure: "Couldn't revoke invitation",
      errorMessages: invitationFailureMessages,
    });
  }),
});

export const invitationActions: ReadonlyArray<Action<WorkspaceInvitationView>> =
  [resendInvitationAction, revokeInvitationAction];
