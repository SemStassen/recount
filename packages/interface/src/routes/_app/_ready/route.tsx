import { createFileRoute, redirect } from "@tanstack/react-router";
import { Array } from "effect";
import { AtomRegistry } from "effect/reactivity";

import { appAtomRegistry } from "#atoms/registry.ts";
import { listWorkspacesQuery } from "#atoms/workspaces.ts";
import { appRuntime } from "#lib/services/runtime.ts";

export const Route = createFileRoute("/_app/_ready")({
  beforeLoad: async ({ context: { auth } }) => {
    if (auth.user.name === "") {
      /* oxlint-disable-next-line typescript/only-throw-error -- TanStack Router redirects are intentionally thrown. */
      throw redirect({
        to: "/user",
      });
    }

    const workspaces = await appRuntime.runPromise(
      AtomRegistry.getResult(appAtomRegistry, listWorkspacesQuery, {
        suspendOnWaiting: true,
      })
    );

    if (Array.isReadonlyArrayNonEmpty(workspaces)) {
      return {
        workspaces,
      };
    }

    /* oxlint-disable-next-line typescript/only-throw-error -- TanStack Router redirects are intentionally thrown. */
    throw redirect({
      to: "/create-workspace",
    });
  },
});
