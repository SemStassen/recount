import { createFileRoute } from "@tanstack/react-router";
import { AtomRegistry } from "effect/reactivity";

import { getViewableBillingQuery } from "#atoms/billing.ts";
import { appAtomRegistry } from "#atoms/registry.ts";
import { requireWorkspacePermission } from "#lib/workspace-permission.ts";
import { appRuntime } from "#runtime/runtime.ts";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/_app/projects"
)({
  beforeLoad: requireWorkspacePermission("manageProjects"),
  loader: async ({ context: { workspaceId } }) => {
    await appRuntime.runPromise(
      AtomRegistry.getResult(
        appAtomRegistry,
        getViewableBillingQuery(workspaceId),
        { suspendOnWaiting: true }
      )
    );
  },
});
