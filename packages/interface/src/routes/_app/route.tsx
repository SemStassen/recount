import { createFileRoute, redirect } from "@tanstack/react-router";
import { Effect } from "effect";
import * as AtomRegistry from "effect/unstable/reactivity/AtomRegistry";

import { appAtomRegistry } from "#/atoms/registry.ts";
import { listWorkspacesQuery } from "#/atoms/workspace-atoms.ts";

export const Route = createFileRoute("/_app")({
  beforeLoad: async ({ context: { auth }, location }) => {
    if (!auth) {
      /* oxlint-disable-next-line typescript/only-throw-error -- TanStack Router redirects are intentionally thrown. */
      throw redirect({
        to: "/login",
        search: {
          redirect: location.href,
        },
      });
    }

    if (auth.user.name === "") {
      /* oxlint-disable-next-line typescript/only-throw-error -- TanStack Router redirects are intentionally thrown. */
      throw redirect({
        to: "/user",
      });
    }

    const workspaces = await Effect.runPromise(
      AtomRegistry.getResult(appAtomRegistry, listWorkspacesQuery)
    );

    if (workspaces.length === 0) {
      /* oxlint-disable-next-line typescript/only-throw-error -- TanStack Router redirects are intentionally thrown. */
      throw redirect({
        to: "/create-workspace",
      });
    }

    return {
      auth,
      workspaces,
    };
  },
});
