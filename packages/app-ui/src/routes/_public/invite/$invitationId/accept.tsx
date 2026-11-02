import { WorkspaceInvitationId } from "@recount/kernel";
import { createFileRoute, notFound, redirect } from "@tanstack/react-router";
import { Effect, Option, Schema } from "effect";
import { AtomRegistry } from "effect/reactivity";

import { appAtomRegistry } from "#atoms/registry.ts";
import { getWorkspaceInvitationQuery } from "#atoms/workspace-invitations.ts";
import { listWorkspacesQuery } from "#atoms/workspaces.ts";
import { appRuntime } from "#runtime/runtime.ts";

import { AcceptInvitationPage } from "./-components/accept-invitation-page.tsx";

export const Route = createFileRoute("/invite/$invitationId/accept")({
  params: {
    parse: (params) =>
      Schema.decodeOption(
        Schema.Struct({ invitationId: WorkspaceInvitationId })
      )(params).pipe(Option.getOrThrowWith(() => notFound())),
  },
  loader: async ({ params, context: { auth } }) => {
    const invitation = await appRuntime.runPromise(
      AtomRegistry.getResult(
        appAtomRegistry,
        getWorkspaceInvitationQuery({ id: params.invitationId }),
        { suspendOnWaiting: true }
      ).pipe(
        // The page renders typed query failures from the same subscribed atom.
        Effect.orElseSucceed(() => null)
      )
    );

    if (
      invitation?.status !== "accepted" ||
      auth == null ||
      auth.user.email !== invitation.email ||
      !auth.user.emailVerified
    ) {
      return;
    }

    const workspaces = await appRuntime.runPromise(
      AtomRegistry.getResult(appAtomRegistry, listWorkspacesQuery, {
        suspendOnWaiting: true,
      })
    );

    const workspace = workspaces.find(
      (entry) => entry.id === invitation.workspaceId
    );

    if (workspace != null) {
      /* oxlint-disable-next-line typescript/only-throw-error -- TanStack Router redirects are intentionally thrown. */
      throw redirect({
        to: "/$workspaceSlug",
        params: { workspaceSlug: workspace.slug },
        replace: true,
      });
    }
  },
  component: RouteComponent,
});

function RouteComponent() {
  const navigate = Route.useNavigate();

  return (
    <AcceptInvitationPage
      onAccepted={async (workspaceSlug) => {
        await navigate({
          to: "/$workspaceSlug",
          params: { workspaceSlug },
        });
      }}
    />
  );
}
