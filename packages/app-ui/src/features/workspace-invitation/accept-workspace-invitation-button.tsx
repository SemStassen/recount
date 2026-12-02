import type { WorkspaceInvitationId } from "@recount/kernel";
import { Effect, Schema } from "effect";

import { acceptWorkspaceInvitationRequest } from "#atoms/workspace-invitation.ts";
import { useUserForm } from "#components/app-form.tsx";
import { navigateTo, withExitToast } from "#runtime/ui-services.ts";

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
  const form = useUserForm({
    schema: AcceptWorkspaceInvitationForm,
    defaultValues: {},
    onSubmit: () => {
      if (!hasFullName) {
        return navigateTo({ to: "/user", search: { redirect: returnTo } });
      }

      return withExitToast(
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
      ).pipe(
        Effect.flatMap(({ workspaceSlug }) =>
          navigateTo({
            to: "/$workspaceSlug",
            params: { workspaceSlug },
          })
        )
      );
    },
  });

  return (
    <form.AppForm>
      <form.Form>
        <form.SubmitButton size="xl">Accept invitation</form.SubmitButton>
      </form.Form>
    </form.AppForm>
  );
}
