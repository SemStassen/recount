import { createFileRoute, redirect } from "@tanstack/react-router";
import { Array, Option } from "effect";
import { AtomRegistry } from "effect/reactivity";

import { appAtomRegistry } from "#atoms/registry.ts";
import { listWorkspacesQuery } from "#atoms/workspaces.ts";
import { appRuntime } from "#runtime/runtime.ts";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/"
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

    /* oxlint-disable-next-line typescript/only-throw-error -- TanStack Router redirects are intentionally thrown. */
    throw redirect({
      to: "/$workspaceSlug",
      params: {
        workspaceSlug: workspace.slug,
      },
    });
  },
});
