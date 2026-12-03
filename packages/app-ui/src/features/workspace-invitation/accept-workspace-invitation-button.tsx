import type { WorkspaceInvitationId } from "@recount/kernel";
import { Button } from "@recount/ui/button";
import { Effect } from "effect";

import { acceptWorkspaceInvitationRequest } from "#atoms/workspace-invitation.ts";
import { navigateTo } from "#runtime/ui-services.ts";
import { usePendingRunner, useUserRunner } from "#runtime/use-runner.ts";
import { withExitToast } from "#runtime/with-exit-toast.ts";

const acceptWorkspaceInvitation = Effect.fnUntraced(function* (
  invitationId: WorkspaceInvitationId,
  hasFullName: boolean,
  returnTo: string
) {
  if (!hasFullName) {
    yield* navigateTo({ to: "/user", search: { redirect: returnTo } });

    return;
  }

  const { workspaceSlug } = yield* withExitToast(
    acceptWorkspaceInvitationRequest({
      workspaceInvitationId: invitationId,
    }),
    {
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
    }
  );

  yield* navigateTo({
    to: "/$workspaceSlug",
    params: { workspaceSlug },
  });
});

interface AcceptWorkspaceInvitationButtonProps {
  invitationId: WorkspaceInvitationId;
  hasFullName: boolean;
  returnTo: string;
}

export function AcceptWorkspaceInvitationButton({
  invitationId,
  hasFullName,
  returnTo,
}: AcceptWorkspaceInvitationButtonProps) {
  const [runEffect, isPending] = usePendingRunner(useUserRunner());

  return (
    <Button
      size="xl"
      disabled={isPending}
      aria-busy={isPending}
      onClick={() => {
        void runEffect(
          acceptWorkspaceInvitation(invitationId, hasFullName, returnTo)
        );
      }}
    >
      Accept invitation
    </Button>
  );
}
