import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@recount/ui/menu";
import { useToastManager } from "@recount/ui/toast";
import { Exit } from "effect";

import { revokeWorkspaceInvitationMutation } from "#atoms/workspace-invitations.ts";
import type { WorkspaceInvitationView } from "#atoms/workspace-invitations.ts";
import { useExitToast } from "#hooks/use-exit-toast.ts";
import { useWorkspacePermission } from "#hooks/use-workspace-permission.ts";
import { useWorkspaceAtomSet } from "#hooks/workspace-atoms.ts";

interface WorkspaceInvitationMenuProps {
  invitation: WorkspaceInvitationView;
}

export function WorkspaceInvitationMenu({
  invitation,
}: WorkspaceInvitationMenuProps) {
  const canManageMembers = useWorkspacePermission("manageMembers");
  const toastManager = useToastManager();
  const exitToast = useExitToast();

  const revokeInvitation = useWorkspaceAtomSet(
    revokeWorkspaceInvitationMutation,
    {
      mode: "promiseExit",
    }
  );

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

  if (!canManageMembers) {
    return null;
  }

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
            void handleRevoke();
          }}
        >
          Revoke invitation
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}
