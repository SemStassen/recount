import { hasPermission } from "@recount/kernel";
import type { WorkspaceInvitationView } from "@recount/protocol/rpc";
import { Icons } from "@recount/ui/icons";
import { Effect } from "effect";

import {
  resendWorkspaceInvitationMutation,
  revokeWorkspaceInvitationMutation,
} from "#atoms/workspace-invitation.ts";
import { defineAction } from "#lib/action.ts";
import type { Action, ActionViewer } from "#lib/action.ts";
import { confirm, toastExit } from "#runtime/action-services.ts";

const invitationFailureMessages = {
  "rpc/WorkspaceInvitationNotFoundError": "This invitation no longer exists.",
  "rpc/WorkspaceInvitationNotPendingError":
    "This invitation was already accepted or revoked.",
} as const;

const resendInvitation = defineAction<WorkspaceInvitationView>({
  id: "invitation.resend",
  label: { short: "Resend", full: "Resend invitation" },
  icon: Icons.Rotate,
  isAvailable: (_, { self }) =>
    hasPermission(self.role, "manageWorkspaceMembers"),
  run: Effect.fnUntraced(function* (
    invitation: WorkspaceInvitationView,
    { workspace }: ActionViewer
  ) {
    const exit = yield* Effect.exit(
      resendWorkspaceInvitationMutation(workspace.id, { id: invitation.id })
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
  label: { short: "Revoke", full: "Revoke invitation" },
  icon: Icons.Close,
  isAvailable: (_, { self }) =>
    hasPermission(self.role, "manageWorkspaceMembers"),
  run: Effect.fnUntraced(function* (
    invitation: WorkspaceInvitationView,
    { workspace }: ActionViewer
  ) {
    const isConfirmed = yield* confirm({
      title: `Revoke invitation for ${invitation.email}`,
      description:
        "The invitation link stops working. To invite them again, send a new invitation.",
      confirmLabel: "Revoke invitation",
    });

    if (!isConfirmed) {
      return;
    }

    const exit = yield* Effect.exit(
      revokeWorkspaceInvitationMutation(workspace.id, { id: invitation.id })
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
