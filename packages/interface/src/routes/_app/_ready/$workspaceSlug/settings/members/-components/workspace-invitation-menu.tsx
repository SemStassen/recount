import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@recount/ui/menu";
import { useToastManager } from "@recount/ui/toast";
import { Exit } from "effect";

import { cancelWorkspaceInvitationMutation } from "#atoms/workspace-invitations.ts";
import type { WorkspaceInvitationView } from "#atoms/workspace-invitations.ts";
import { useWorkspaceAtomSet } from "#hooks/workspace-atoms.ts";

export function WorkspaceInvitationMenu({
  invitation,
}: {
  invitation: WorkspaceInvitationView;
}) {
  const toastManager = useToastManager();

  const cancelInvitation = useWorkspaceAtomSet(
    cancelWorkspaceInvitationMutation,
    {
      mode: "promiseExit",
    }
  );

  const handleRevoke = async () => {
    const exit = await cancelInvitation({ payload: { id: invitation.id } });

    Exit.match(exit, {
      onSuccess: () => {
        toastManager.add({
          type: "success",
          title: "Invitation revoked",
          description: `The invitation for ${invitation.email} has been revoked.`,
        });
      },
      onFailure: () => {
        toastManager.add({
          type: "error",
          title: "Couldn't revoke invitation",
          description: "Please try again.",
        });
      },
    });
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
            void handleRevoke();
          }}
        >
          Revoke invitation
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}
