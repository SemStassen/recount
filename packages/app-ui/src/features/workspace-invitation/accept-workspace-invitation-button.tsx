import type { WorkspaceInvitationId } from "@recount/kernel";
import { Button } from "@recount/ui/button";
import { Exit } from "effect";
import { useTransition } from "react";

import { acceptWorkspaceInvitationMutation } from "#atoms/workspace-invitation.ts";
import { useExitToast } from "#hooks/use-exit-toast.ts";
import { useRunEffect } from "#hooks/use-run-effect.ts";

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
  const runEffect = useRunEffect();
  const exitToast = useExitToast();
  const [isPending, startTransition] = useTransition();

  const handleAccept = async () => {
    const exit = await runEffect(
      acceptWorkspaceInvitationMutation(invitationId)
    );

    exitToast(exit, {
      failure: "Couldn't accept invitation",
      errorMessages: {
        Forbidden:
          "Sign in with the verified email address this invitation was sent to.",
        "rpc/WorkspaceInvitationNotFoundError":
          "This invitation no longer exists.",
        "rpc/WorkspaceInvitationNotPendingError":
          "This invitation is no longer available.",
        "rpc/WorkspaceInvitationExpiredError":
          "This invitation has expired. Ask for a new invitation.",
        "rpc/WorkspaceNotFoundError":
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
      disabled={isPending}
      onClick={() => {
        if (onBeforeAccept()) {
          startTransition(handleAccept);
        }
      }}
    >
      {isPending ? "Joining…" : "Accept invitation"}
    </Button>
  );
}
