import type { WorkspaceInvitationId } from "@recount/kernel";
import { Effect, Exit, Schema } from "effect";

import { acceptWorkspaceInvitationMutation } from "#atoms/workspace-invitation.ts";
import { useAppForm } from "#components/app-form.tsx";
import { showExitToast } from "#runtime/action-services.ts";

const AcceptWorkspaceInvitationForm = Schema.Struct({});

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
  const form = useAppForm({
    outsideWorkspace: true,
    schema: AcceptWorkspaceInvitationForm,
    defaultValues: {},
    onSubmit: Effect.fnUntraced(function* () {
      if (!onBeforeAccept()) {
        return;
      }

      const exit = yield* Effect.exit(
        acceptWorkspaceInvitationMutation({ id: invitationId })
      );

      yield* showExitToast(exit, {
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
    }),
  });

  return (
    <form.AppForm>
      <form.Form>
        <form.SubmitButton size="xl">Accept invitation</form.SubmitButton>
      </form.Form>
    </form.AppForm>
  );
}
