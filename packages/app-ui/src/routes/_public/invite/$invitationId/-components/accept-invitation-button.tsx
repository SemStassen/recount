import { useAtom } from "@effect/atom-react";
import type { WorkspaceInvitationId } from "@recount/kernel";
import { Button } from "@recount/ui/button";
import { useToastManager } from "@recount/ui/toast";
import { Cause, Exit, Match, Option } from "effect";

import { acceptWorkspaceInvitationMutation } from "#atoms/workspace-invitations.ts";

export function AcceptInvitationButton({
  invitationId,
  onAccepted,
  onBeforeAccept,
}: {
  invitationId: WorkspaceInvitationId;
  onAccepted: (workspaceSlug: string) => Promise<void>;
  onBeforeAccept: () => Promise<boolean>;
}) {
  const toastManager = useToastManager();

  const [acceptResult, acceptInvitation] = useAtom(
    acceptWorkspaceInvitationMutation,
    { mode: "promiseExit" }
  );

  const handleAccept = async () => {
    if (!(await onBeforeAccept())) {
      return;
    }

    const exit = await acceptInvitation({ payload: { id: invitationId } });

    await Exit.match(exit, {
      onSuccess: async ({ workspaceSlug }) => {
        await onAccepted(workspaceSlug);
      },
      onFailure: (cause) => {
        toastManager.add({
          type: "error",
          title: "Couldn't accept invitation",
          description: Cause.findErrorOption(cause).pipe(
            Option.flatMap((error) =>
              Match.value(error).pipe(
                Match.tag(
                  "Forbidden",
                  () =>
                    "Sign in with the verified email address this invitation was sent to."
                ),
                Match.tag(
                  "rpc/v1/WorkspaceInvitationNotFoundError",
                  () => "This invitation no longer exists."
                ),
                Match.tag(
                  "rpc/v1/WorkspaceInvitationNotPendingError",
                  () => "This invitation is no longer available."
                ),
                Match.tag(
                  "rpc/v1/WorkspaceInvitationExpiredError",
                  () => "This invitation has expired. Ask for a new invitation."
                ),
                Match.option
              )
            ),
            Option.getOrElse(() => "Please try again.")
          ),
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
