import type { EmailAddress } from "@recount/kernel";
import { MenuItem } from "@recount/ui/menu";
import { useToastManager } from "@recount/ui/toast";
import { Exit } from "effect";

import { sendWorkspaceInvitationMutation } from "#atoms/workspace-invitation.ts";
import type { InactiveWorkspaceMemberView } from "#atoms/workspace-member.ts";
import { RowMenu } from "#components/row-menu.tsx";
import { useExitToast } from "#hooks/use-exit-toast.ts";
import { useRunEffect } from "#hooks/use-run-effect.ts";
import { useWorkspaceId } from "#hooks/use-workspace-id.ts";
import { track } from "#runtime/runtime.ts";

interface InactiveWorkspaceMemberMenuProps {
  workspaceMember: InactiveWorkspaceMemberView;
}

export function InactiveWorkspaceMemberMenu({
  workspaceMember: { username, emails },
}: InactiveWorkspaceMemberMenuProps) {
  const workspaceId = useWorkspaceId();
  const runEffect = useRunEffect();
  const toastManager = useToastManager();
  const exitToast = useExitToast();

  const handleInvite = async (email: EmailAddress) => {
    const exit = await runEffect(
      sendWorkspaceInvitationMutation(workspaceId, email)
    );

    exitToast(exit, {
      failure: "Couldn't invite member",
      errorMessages: {
        "rpc/v1/WorkspaceInvitationAlreadyMemberError": `${username} has already joined the workspace.`,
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
    <RowMenu label={`Member actions for ${username}`}>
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
    </RowMenu>
  );
}
