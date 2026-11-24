import type { WorkspaceInvitationView } from "@recount/protocol/rpc/workspace-invitation-management";
import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@recount/ui/menu";
import { useToastManager } from "@recount/ui/toast";
import { Exit } from "effect";

import {
  resendWorkspaceInvitationMutation,
  revokeWorkspaceInvitationMutation,
} from "#atoms/workspace-invitation.ts";
import { useExitToast } from "#hooks/use-exit-toast.ts";
import { useWorkspaceAtom } from "#hooks/use-workspace-atom.ts";

interface WorkspaceInvitationMenuProps {
  invitation: WorkspaceInvitationView;
}

const invitationFailureMessages = {
  "workspace-invitation/WorkspaceInvitationNotFoundError":
    "This invitation no longer exists.",
  "workspace-invitation/WorkspaceInvitationNotPendingError":
    "This invitation was already accepted or revoked.",
} as const;

export function WorkspaceInvitationMenu({
  invitation,
}: WorkspaceInvitationMenuProps) {
  const toastManager = useToastManager();
  const exitToast = useExitToast();

  const [resendResult, resendInvitation] = useWorkspaceAtom(
    resendWorkspaceInvitationMutation,
    {
      mode: "promiseExit",
    }
  );

  const [revokeResult, revokeInvitation] = useWorkspaceAtom(
    revokeWorkspaceInvitationMutation,
    {
      mode: "promiseExit",
    }
  );

  const isPending = resendResult.waiting || revokeResult.waiting;

  const handleResend = async () => {
    if (isPending) {
      return;
    }

    const exit = await resendInvitation({
      workspaceInvitationId: invitation.id,
    });

    exitToast(exit, {
      failure: "Couldn't resend invitation",
      errorMessages: invitationFailureMessages,
    });

    if (Exit.isSuccess(exit)) {
      toastManager.add({
        type: "success",
        title: "Invitation resent",
        description: `The invitation was sent to ${invitation.email} again.`,
      });
    }
  };

  const handleRevoke = async () => {
    if (isPending) {
      return;
    }

    const exit = await revokeInvitation({
      workspaceInvitationId: invitation.id,
    });

    exitToast(exit, {
      failure: "Couldn't revoke invitation",
      errorMessages: invitationFailureMessages,
    });

    if (Exit.isSuccess(exit)) {
      toastManager.add({
        type: "success",
        title: "Invitation revoked",
        description: `The invitation for ${invitation.email} has been revoked.`,
      });
    }
  };

  return (
    <Menu>
      <MenuTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label={`Invitation actions for ${invitation.email}`}
          >
            <Icons.DotsVertical aria-hidden="true" />
          </Button>
        }
      />
      <MenuContent align="end">
        <MenuItem
          disabled={isPending}
          onClick={() => {
            void handleResend();
          }}
        >
          Resend invitation
        </MenuItem>
        <MenuItem
          disabled={isPending}
          onClick={() => {
            void handleRevoke();
          }}
        >
          Revoke invitation
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}
