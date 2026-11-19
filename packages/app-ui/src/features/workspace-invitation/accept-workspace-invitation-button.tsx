import { useAtom } from "@effect/atom-react";
import type { WorkspaceInvitationId } from "@recount/kernel";
import { Button } from "@recount/ui/button";
import { Exit } from "effect";

import { acceptWorkspaceInvitationMutation } from "#atoms/workspace-invitation.ts";
import { useExitToast } from "#hooks/use-exit-toast.ts";

interface AcceptWorkspaceInvitationButtonProps {
  invitationId: WorkspaceInvitationId;
  onAccepted: (workspaceSlug: string) => void;
  onBeforeAccept: () => boolean;
}

export function AcceptWorkspaceInvitationButton({
  invitationId,
  onAccepted,
  onBeforeAccept,
}: AcceptWorkspaceInvitationButtonProps) {
  const exitToast = useExitToast();

  const [acceptResult, acceptInvitation] = useAtom(
    acceptWorkspaceInvitationMutation,
    { mode: "promiseExit" }
  );

  const handleAccept = async () => {
    if (!onBeforeAccept()) {
      return;
    }

    const exit = await acceptInvitation({ id: invitationId });

    exitToast(exit, {
      failure: "Couldn't accept invitation",
      errorMessages: {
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
      },
    });

    if (Exit.isSuccess(exit)) {
      onAccepted(exit.value.workspaceSlug);
    }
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
