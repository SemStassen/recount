import {
  ResendWorkspaceInvitationCommand,
  RevokeWorkspaceInvitationCommand,
} from "@recount/domain/workspace-invitation";
import type { WorkspaceInvitation } from "@recount/domain/workspace-invitation";
import { canRunCommand } from "@recount/kernel";
import { Icons } from "@recount/ui/icons";

import { defineAction } from "#action/action.ts";
import type { Action } from "#action/action.ts";
import { mutateWorkspace } from "#command/command-client.ts";
import { withExitToast } from "#runtime/with-exit-toast.ts";

const workspaceInvitationFailureMessages = {
  "workspace-invitation/WorkspaceInvitationNotFoundError":
    "This invitation no longer exists.",
  "workspace-invitation/WorkspaceInvitationNotPendingError":
    "This invitation was already accepted or revoked.",
} as const;

const resendWorkspaceInvitationAction = defineAction<WorkspaceInvitation>({
  id: "workspace-invitation.resend",
  label: { short: "Resend", full: "Resend invitation" },
  icon: Icons.Rotate,
  isAvailable: (_, selfWorkspaceMember) =>
    canRunCommand(selfWorkspaceMember.role, ResendWorkspaceInvitationCommand),
  run: (invitation) =>
    withExitToast(
      mutateWorkspace(
        ResendWorkspaceInvitationCommand.make({
          workspaceInvitationId: invitation.id,
        })
      ),
      {
        success: `Invitation sent to ${invitation.email} again`,
        failure: "Couldn't resend invitation",
        errorMessages: workspaceInvitationFailureMessages,
      }
    ),
});

const revokeWorkspaceInvitationAction = defineAction<WorkspaceInvitation>({
  id: "workspace-invitation.revoke",
  label: { short: "Revoke", full: "Revoke invitation" },
  icon: Icons.Close,
  isAvailable: (_, selfWorkspaceMember) =>
    canRunCommand(selfWorkspaceMember.role, RevokeWorkspaceInvitationCommand),
  confirmation: (invitation) => ({
    title: `Revoke invitation for ${invitation.email}`,
    description:
      "The invitation link stops working. To invite them again, send a new invitation.",
    confirmLabel: "Revoke invitation",
  }),
  run: (invitation) =>
    withExitToast(
      mutateWorkspace(
        RevokeWorkspaceInvitationCommand.make({
          workspaceInvitationId: invitation.id,
        })
      ),
      {
        success: `Invitation for ${invitation.email} revoked`,
        failure: "Couldn't revoke invitation",
        errorMessages: workspaceInvitationFailureMessages,
      }
    ),
});

export const workspaceInvitationActions: ReadonlyArray<
  Action<WorkspaceInvitation>
> = [resendWorkspaceInvitationAction, revokeWorkspaceInvitationAction];
