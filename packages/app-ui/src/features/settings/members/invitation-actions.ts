import { hasPermission } from "@recount/kernel";
import { Icons } from "@recount/ui/icons";

import {
  resendWorkspaceInvitationMutation,
  revokeWorkspaceInvitationMutation,
} from "#atoms/workspace-invitation.ts";
import type { WorkspaceInvitationView } from "#atoms/workspace-invitation.ts";
import { defineAction } from "#lib/action.ts";
import type { Action } from "#lib/action.ts";

const invitationFailureMessages = {
  "rpc/v1/WorkspaceInvitationNotFoundError":
    "This invitation no longer exists.",
  "rpc/v1/WorkspaceInvitationNotPendingError":
    "This invitation was already accepted or revoked.",
} as const;

const resendInvitation = defineAction<WorkspaceInvitationView>({
  id: "invitation.resend",
  label: "Resend invitation",
  icon: Icons.Rotate,
  isAvailable: (_, { self }) =>
    hasPermission(self.role, "manageWorkspaceMembers"),
  run: async (invitation, { runMutation, exitToast }) => {
    const exit = await runMutation(resendWorkspaceInvitationMutation, {
      id: invitation.id,
    });

    exitToast(exit, {
      success: `Invitation sent to ${invitation.email} again`,
      failure: "Couldn't resend invitation",
      errorMessages: invitationFailureMessages,
    });

    return exit;
  },
});

const revokeInvitation = defineAction<WorkspaceInvitationView>({
  id: "invitation.revoke",
  label: "Revoke invitation",
  icon: Icons.Close,
  isAvailable: (_, { self }) =>
    hasPermission(self.role, "manageWorkspaceMembers"),
  run: async (invitation, { runMutation, exitToast }) => {
    const exit = await runMutation(revokeWorkspaceInvitationMutation, {
      id: invitation.id,
    });

    exitToast(exit, {
      success: `Invitation for ${invitation.email} revoked`,
      failure: "Couldn't revoke invitation",
      errorMessages: invitationFailureMessages,
    });

    return exit;
  },
});

/** Every action on one pending invitation, in the order the members table shows them. */
export const invitationActions: ReadonlyArray<Action<WorkspaceInvitationView>> =
  [resendInvitation, revokeInvitation];
