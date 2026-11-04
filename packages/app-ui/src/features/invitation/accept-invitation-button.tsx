import { useAtom } from "@effect/atom-react";
import type { WorkspaceInvitationId } from "@recount/kernel";
import { Button } from "@recount/ui/button";
import { useToastManager } from "@recount/ui/toast";
import { Exit } from "effect";

import { acceptWorkspaceInvitationMutation } from "#atoms/workspace-invitations.ts";
import { failureMessage } from "#lib/failure-message.ts";

interface AcceptInvitationButtonProps {
  invitationId: WorkspaceInvitationId;
  onAccepted: (workspaceSlug: string) => Promise<void>;
  onBeforeAccept: () => Promise<boolean>;
}

export function AcceptInvitationButton({
  invitationId,
  onAccepted,
  onBeforeAccept,
}: AcceptInvitationButtonProps) {
  const toastManager = useToastManager();

  const [acceptResult, acceptInvitation] = useAtom(
    acceptWorkspaceInvitationMutation,
    { mode: "promiseExit" }
  );

  const handleAccept = async () => {
    if (!(await onBeforeAccept())) {
      return;
    }

    const exit = await acceptInvitation({ id: invitationId });

    await Exit.match(exit, {
      onSuccess: async ({ workspaceSlug }) => {
        await onAccepted(workspaceSlug);
      },
      onFailure: (cause) => {
        toastManager.add({
          type: "error",
          title: "Couldn't accept invitation",
          description: failureMessage(cause, {
            Forbidden:
              "Sign in with the verified email address this invitation was sent to.",
            "rpc/v1/WorkspaceInvitationNotFoundError":
              "This invitation no longer exists.",
            "rpc/v1/WorkspaceInvitationNotPendingError":
              "This invitation is no longer available.",
            "rpc/v1/WorkspaceInvitationExpiredError":
              "This invitation has expired. Ask for a new invitation.",
            "rpc/v1/WorkspaceNotFoundError":
              "The workspace for this invitation no longer exists.",
          }),
        });
      },
    });
  };

  return (
    <Button
      size="xl"
      disabled={acceptResult.waiting}
      onClick={() => {
        void handleAccept();
      }}
    >
      {acceptResult.waiting ? "Joining…" : "Accept invitation"}
    </Button>
  );
}
