import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@recount/ui/menu";
import { useToastManager } from "@recount/ui/toast";
import { Exit } from "effect";

import {
  resendWorkspaceInvitationMutation,
  revokeWorkspaceInvitationMutation,
} from "#atoms/workspace-invitations.ts";
import type { WorkspaceInvitationView } from "#atoms/workspace-invitations.ts";
import { useExitToast } from "#hooks/use-exit-toast.ts";
import { useWorkspaceAtomSet } from "#hooks/workspace-atoms.ts";

interface WorkspaceInvitationMenuProps {
  invitation: WorkspaceInvitationView;
}

export function WorkspaceInvitationMenu({
  invitation,
}: WorkspaceInvitationMenuProps) {
  const toastManager = useToastManager();
  const exitToast = useExitToast();

  const resendInvitation = useWorkspaceAtomSet(
    resendWorkspaceInvitationMutation,
    {
      mode: "promiseExit",
    }
  );

  const revokeInvitation = useWorkspaceAtomSet(
    revokeWorkspaceInvitationMutation,
    {
      mode: "promiseExit",
    }
  );

  const handleResend = async () => {
    const exit = await resendInvitation({ id: invitation.id });

    exitToast(exit, {
      failure: "Couldn't resend invitation",
      errorMessages: {
        "rpc/v1/WorkspaceInvitationNotFoundError":
          "This invitation no longer exists.",
        "rpc/v1/WorkspaceInvitationNotPendingError":
          "This invitation was already accepted or revoked.",
      },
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
    const exit = await revokeInvitation({ id: invitation.id });

    exitToast(exit, {
      failure: "Couldn't revoke invitation",
      errorMessages: {
        "rpc/v1/WorkspaceInvitationNotFoundError":
          "This invitation no longer exists.",
        "rpc/v1/WorkspaceInvitationNotPendingError":
          "This invitation was already accepted or revoked.",
      },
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
          onClick={() => {
            void handleResend();
          }}
        >
          Resend invitation
        </MenuItem>
        <MenuItem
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
