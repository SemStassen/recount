import { createFileRoute, redirect } from "@tanstack/react-router";
import * as AtomRegistry from "effect/unstable/reactivity/AtomRegistry";

import { appAtomRegistry } from "#/atoms/registry.ts";
import { listWorkspacesQuery } from "#/atoms/workspace-atoms.ts";
import { appRuntime } from "#/lib/services/runtime.ts";

export const Route = createFileRoute("/_app/_ready")({
  beforeLoad: async ({ context: { auth } }) => {
    if (auth.user.name === "") {
      /* oxlint-disable-next-line typescript/only-throw-error -- TanStack Router redirects are intentionally thrown. */
      throw redirect({
        to: "/user",
      });
    }

    const workspaces = await appRuntime.runPromise(
      AtomRegistry.getResult(appAtomRegistry, listWorkspacesQuery)
    );

    if (workspaces.length === 0) {
      /* oxlint-disable-next-line typescript/only-throw-error -- TanStack Router redirects are intentionally thrown. */
      throw redirect({
        to: "/create-workspace",
      });
    }

    return {
      workspaces,
    };
  },
});
