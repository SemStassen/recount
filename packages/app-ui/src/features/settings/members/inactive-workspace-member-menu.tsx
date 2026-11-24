import { SendWorkspaceInvitationCommand } from "@recount/domain/workspace-invitation";
import type { EmailAddress } from "@recount/kernel";
import type { InactiveWorkspaceMemberView } from "@recount/protocol/rpc";
import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@recount/ui/menu";
import { useToastManager } from "@recount/ui/toast";
import { Exit } from "effect";

import { sendWorkspaceInvitationMutation } from "#atoms/workspace-invitation.ts";
import { useExitToast } from "#hooks/use-exit-toast.ts";
import { useWorkspaceAtomSet } from "#hooks/use-workspace-atom.ts";
import { track } from "#runtime/runtime.ts";

interface InactiveWorkspaceMemberMenuProps {
  workspaceMember: InactiveWorkspaceMemberView;
}

export function InactiveWorkspaceMemberMenu({
  workspaceMember: { username, emails },
}: InactiveWorkspaceMemberMenuProps) {
  const toastManager = useToastManager();
  const exitToast = useExitToast();

  const sendInvitation = useWorkspaceAtomSet(sendWorkspaceInvitationMutation, {
    mode: "promiseExit",
  });

  const handleInvite = async (email: EmailAddress) => {
    const exit = await sendInvitation(
      SendWorkspaceInvitationCommand.make({ email })
    );

    exitToast(exit, {
      failure: "Couldn't invite member",
      errorMessages: {
        "workspace-invitation/WorkspaceInvitationAlreadyMemberError": `${username} has already joined the workspace.`,
      },
    });

    if (Exit.isSuccess(exit)) {
      track({ name: "member_invited" });
      toastManager.add({
        type: "success",
        title: "Invitation sent",
        description: `An invitation for ${email} has been created. They'll join as ${username}.`,
      });
    }
  };

  if (emails.length === 0) {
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
            aria-label={`Member actions for ${username}`}
          >
            <Icons.DotsVertical aria-hidden="true" />
          </Button>
        }
      />
      <MenuContent align="end">
        {emails.map((email) => (
          <MenuItem
            key={email}
            onClick={() => {
              void handleInvite(email);
            }}
          >
            Invite {email}
          </MenuItem>
        ))}
      </MenuContent>
    </Menu>
  );
}
