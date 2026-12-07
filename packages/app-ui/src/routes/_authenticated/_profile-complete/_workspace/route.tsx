import { createFileRoute, redirect } from "@tanstack/react-router";
import { Array } from "effect";
import { AtomRegistry } from "effect/reactivity";

import { appAtomRegistry } from "#atoms/app-atom-registry.ts";
import { listWorkspacesQuery } from "#atoms/workspace.ts";
import { appRuntime } from "#runtime/runtime.ts";

export const Route = createFileRoute(
  "/_authenticated/_profile-complete/_workspace"
)({
  beforeLoad: async () => {
    const workspaces = await appRuntime.runPromise(
      AtomRegistry.getResult(appAtomRegistry, listWorkspacesQuery, {
        suspendOnWaiting: true,
      })
    );

    if (Array.isReadonlyArrayEmpty(workspaces)) {
      throw redirect({
        to: "/create-workspace",
      });
    }
  },
});
