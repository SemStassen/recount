import { WorkspaceInvitationId } from "@recount/kernel";
import { createFileRoute, notFound, redirect } from "@tanstack/react-router";
import { Effect, Option, Schema } from "effect";
import { AtomRegistry } from "effect/reactivity";

import { appAtomRegistry } from "#atoms/app-atom-registry.ts";
import { getWorkspaceInvitationQuery } from "#atoms/workspace-invitation.ts";
import { listWorkspacesQuery } from "#atoms/workspace.ts";
import { AcceptWorkspaceInvitationPage } from "#features/workspace-invitation/accept-workspace-invitation-page.tsx";
import { appRuntime } from "#runtime/runtime.ts";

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
        getWorkspaceInvitationQuery({
          workspaceInvitationId: params.invitationId,
        }),
        { suspendOnWaiting: true }
      ).pipe(
        // The page renders typed query failures from the same subscribed atom.
        Effect.orElseSucceed(() => null)
      )
    );

    if (
      invitation?.status !== "accepted" ||
      !auth ||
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

    if (workspace) {
      throw redirect({
        to: "/$workspaceSlug",
        params: { workspaceSlug: workspace.slug },
        replace: true,
      });
    }
  },
  component: AcceptWorkspaceInvitationPage,
});
