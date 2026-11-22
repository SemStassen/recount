import { hasPermission } from "@recount/kernel";
import { Icons } from "@recount/ui/icons";
import { Effect } from "effect";

import {
  resendWorkspaceInvitationMutation,
  revokeWorkspaceInvitationMutation,
} from "#atoms/workspace-invitation.ts";
import type { WorkspaceInvitationView } from "#atoms/workspace-invitation.ts";
import { defineAction } from "#lib/action.ts";
import type { Action, ActionViewer } from "#lib/action.ts";
import { toastExit } from "#runtime/action-services.ts";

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
  run: Effect.fnUntraced(function* (
    invitation: WorkspaceInvitationView,
    { workspace }: ActionViewer
  ) {
    const exit = yield* Effect.exit(
      resendWorkspaceInvitationMutation(workspace.id, invitation.id)
    );

    yield* toastExit(exit, {
      success: `Invitation sent to ${invitation.email} again`,
      failure: "Couldn't resend invitation",
      errorMessages: invitationFailureMessages,
    });
  }),
});

const revokeInvitation = defineAction<WorkspaceInvitationView>({
  id: "invitation.revoke",
  label: "Revoke invitation",
  icon: Icons.Close,
  isAvailable: (_, { self }) =>
    hasPermission(self.role, "manageWorkspaceMembers"),
  run: Effect.fnUntraced(function* (
    invitation: WorkspaceInvitationView,
    { workspace }: ActionViewer
  ) {
    const exit = yield* Effect.exit(
      revokeWorkspaceInvitationMutation(workspace.id, invitation.id)
    );

    yield* toastExit(exit, {
      success: `Invitation for ${invitation.email} revoked`,
      failure: "Couldn't revoke invitation",
      errorMessages: invitationFailureMessages,
    });
  }),
});

export const invitationActions: ReadonlyArray<Action<WorkspaceInvitationView>> =
  [resendInvitation, revokeInvitation];
