import { createFileRoute, redirect } from "@tanstack/react-router";
import { Array, Option } from "effect";
import { AtomRegistry } from "effect/reactivity";

import { appAtomRegistry } from "#atoms/app-atom-registry.ts";
import { listWorkspacesQuery } from "#atoms/workspace.ts";
import { appRuntime } from "#runtime/runtime.ts";

export const Route = createFileRoute(
  "/_authenticated/_profile-complete/_workspace/"
)({
  beforeLoad: async ({ context: { auth } }) => {
    const workspaces = await appRuntime.runPromise(
      AtomRegistry.getResult(appAtomRegistry, listWorkspacesQuery, {
        suspendOnWaiting: true,
      })
    );

    // The layout route already redirected when there is no Workspace.
    const workspace = Array.findFirst(
      workspaces,
      ({ id }) => id === auth.session.lastActiveWorkspaceId
    ).pipe(
      Option.orElse(() => Array.head(workspaces)),
      Option.getOrThrow
    );

    throw redirect({
      to: "/$workspaceSlug",
      params: {
        workspaceSlug: workspace.slug,
      },
    });
  },
});
