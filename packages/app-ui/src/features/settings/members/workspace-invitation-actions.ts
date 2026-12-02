import {
  ResendWorkspaceInvitationCommand,
  RevokeWorkspaceInvitationCommand,
} from "@recount/domain/workspace-invitation";
import type { WorkspaceInvitation } from "@recount/domain/workspace-invitation";
import { mayRunCommand } from "@recount/kernel";
import { Icons } from "@recount/ui/icons";
import { Effect } from "effect";

import { defineAction } from "#action/action.ts";
import type { Action } from "#action/action.ts";
import { mutateWorkspace } from "#command/command-client.ts";
import { askConfirmation, showExitToast } from "#runtime/ui-services.ts";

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
  isAvailable: (_, { self }) =>
    mayRunCommand(self.role, ResendWorkspaceInvitationCommand),
  run: Effect.fnUntraced(function* (invitation) {
    const exit = yield* Effect.exit(
      mutateWorkspace(
        ResendWorkspaceInvitationCommand.make({
          workspaceInvitationId: invitation.id,
        })
      )
    );

    yield* showExitToast(exit, {
      success: `Invitation sent to ${invitation.email} again`,
      failure: "Couldn't resend invitation",
      errorMessages: workspaceInvitationFailureMessages,
    });
  }),
});

const revokeWorkspaceInvitationAction = defineAction<WorkspaceInvitation>({
  id: "workspace-invitation.revoke",
  label: { short: "Revoke", full: "Revoke invitation" },
  icon: Icons.Close,
  isAvailable: (_, { self }) =>
    mayRunCommand(self.role, RevokeWorkspaceInvitationCommand),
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
      mutateWorkspace(
        RevokeWorkspaceInvitationCommand.make({
          workspaceInvitationId: invitation.id,
        })
      )
    );

    yield* showExitToast(exit, {
      success: `Invitation for ${invitation.email} revoked`,
      failure: "Couldn't revoke invitation",
      errorMessages: workspaceInvitationFailureMessages,
    });
  }),
});

export const workspaceInvitationActions: ReadonlyArray<
  Action<WorkspaceInvitation>
> = [resendWorkspaceInvitationAction, revokeWorkspaceInvitationAction];
