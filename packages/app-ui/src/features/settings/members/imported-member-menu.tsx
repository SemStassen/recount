import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@recount/ui/menu";
import { useToastManager } from "@recount/ui/toast";
import { Exit } from "effect";

import { inviteWorkspaceMemberMutation } from "#atoms/workspace-invitations.ts";
import type { WorkspaceMemberView } from "#atoms/workspace-members.ts";
import { useExitToast } from "#hooks/use-exit-toast.ts";
import { useWorkspaceAtomSet } from "#hooks/workspace-atoms.ts";
import { track } from "#runtime/runtime.ts";

interface ImportedMemberMenuProps {
  member: Extract<WorkspaceMemberView, { status: "imported" }>;
}

export function ImportedMemberMenu({ member }: ImportedMemberMenuProps) {
  const toastManager = useToastManager();
  const exitToast = useExitToast();

  const inviteMember = useWorkspaceAtomSet(inviteWorkspaceMemberMutation, {
    mode: "promiseExit",
  });

  const handleInvite = async () => {
    const exit = await inviteMember({ email: member.email });

    exitToast(exit, {
      failure: "Couldn't invite member",
      errorMessages: {
        "rpc/v1/WorkspaceInvitationAlreadyMemberError": `${member.username} has already joined the workspace.`,
      },
    });

    if (Exit.isSuccess(exit)) {
      track({ name: "member_invited" });
      toastManager.add({
        type: "success",
        title: "Invitation created",
        description: `An invitation for ${member.email} has been created. Accepting it gives ${member.username} their imported time.`,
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
            aria-label={`Member actions for ${member.username}`}
          >
            <Icons.DotsVertical aria-hidden="true" />
          </Button>
        }
      />
      <MenuContent align="end">
        <MenuItem
          onClick={() => {
            void handleInvite();
          }}
        >
          Invite
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}
