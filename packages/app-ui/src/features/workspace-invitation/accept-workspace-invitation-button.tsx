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

    const exit = await acceptInvitation({
      workspaceInvitationId: invitationId,
    });

    exitToast(exit, {
      failure: "Couldn't accept invitation",
      errorMessages: {
        "authorization/AuthorizationError":
          "Sign in with the verified email address this invitation was sent to.",
        "workspace-invitation/WorkspaceInvitationNotFoundError":
          "This invitation no longer exists.",
        "workspace-invitation/WorkspaceInvitationNotPendingError":
          "This invitation is no longer available.",
        "workspace-invitation/WorkspaceInvitationExpiredError":
          "This invitation has expired. Ask for a new invitation.",
        "workspace/WorkspaceNotFoundError":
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
