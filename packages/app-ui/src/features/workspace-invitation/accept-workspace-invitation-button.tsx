import type { WorkspaceInvitationId } from "@recount/kernel";
import { Effect, Exit, Schema } from "effect";

import { acceptWorkspaceInvitationMutation } from "#atoms/workspace-invitation.ts";
import { useAppForm } from "#components/app-form.tsx";
import { navigateTo, showExitToast } from "#runtime/action-services.ts";

const AcceptWorkspaceInvitationForm = Schema.Struct({});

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
  const form = useAppForm({
    outsideWorkspace: true,
    schema: AcceptWorkspaceInvitationForm,
    defaultValues: {},
    onSubmit: Effect.fnUntraced(function* () {
      if (!hasFullName) {
        yield* navigateTo({ to: "/user", search: { redirect: returnTo } });

        return;
      }

      const exit = yield* Effect.exit(
        acceptWorkspaceInvitationMutation({
          workspaceInvitationId: invitationId,
        })
      );

      yield* showExitToast(exit, {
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
        yield* navigateTo({
          to: "/$workspaceSlug",
          params: { workspaceSlug: exit.value.workspaceSlug },
        });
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
