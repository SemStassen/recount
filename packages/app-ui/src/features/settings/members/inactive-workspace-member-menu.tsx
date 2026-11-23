import type { EmailAddress } from "@recount/kernel";
import type { InactiveWorkspaceMemberView } from "@recount/protocol/rpc";
import { MenuItem } from "@recount/ui/menu";
import { useToastManager } from "@recount/ui/toast";
import { Exit } from "effect";
import { useTransition } from "react";

import { sendWorkspaceInvitationMutation } from "#atoms/workspace-invitation.ts";
import { RowMenu } from "#components/row-menu.tsx";
import { useExitToast } from "#hooks/use-exit-toast.ts";
import { useRunWorkspaceEffect } from "#hooks/use-run-workspace-effect.ts";
import { track } from "#runtime/runtime.ts";

interface InactiveWorkspaceMemberMenuProps {
  workspaceMember: InactiveWorkspaceMemberView;
}

export function InactiveWorkspaceMemberMenu({
  workspaceMember: { username, emails },
}: InactiveWorkspaceMemberMenuProps) {
  const runWorkspaceEffect = useRunWorkspaceEffect();
  const toastManager = useToastManager();
  const exitToast = useExitToast();
  const [isPending, startTransition] = useTransition();

  const handleInvite = (email: EmailAddress) => {
    startTransition(async () => {
      const exit = await runWorkspaceEffect(
        sendWorkspaceInvitationMutation({ email })
      );

      exitToast(exit, {
        failure: "Couldn't invite member",
        errorMessages: {
          "rpc/WorkspaceInvitationAlreadyMemberError": `${username} has already joined the workspace.`,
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
    });
  };

  if (emails.length === 0) {
    return null;
  }

  return (
    <RowMenu label={`Member actions for ${username}`} isPending={isPending}>
      {emails.map((email) => (
        <MenuItem
          key={email}
          onClick={() => {
            handleInvite(email);
          }}
        >
          Invite {email}
        </MenuItem>
      ))}
    </RowMenu>
  );
}
