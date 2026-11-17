import { createFileRoute } from "@tanstack/react-router";
import { Effect } from "effect";
import { AtomRegistry } from "effect/reactivity";

import { appAtomRegistry } from "#atoms/registry.ts";
import { listWorkspaceMembersQuery } from "#atoms/workspace-members.ts";
import { SpendPage } from "#features/spend/spend-page.tsx";
import { getViewableSpendsQuery } from "#features/spend/spends-state.ts";
import { requireWorkspacePermission } from "#lib/workspace-permission.ts";
import { appRuntime } from "#runtime/runtime.ts";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/_app/spend/"
)({
  beforeLoad: requireWorkspacePermission("manageBilling"),
  loader: async ({ context: { workspaceId } }) => {
    await appRuntime.runPromise(
      Effect.all(
        [
          AtomRegistry.getResult(
            appAtomRegistry,
            getViewableSpendsQuery(workspaceId),
            { suspendOnWaiting: true }
          ),
          AtomRegistry.getResult(
            appAtomRegistry,
            listWorkspaceMembersQuery(workspaceId),
            { suspendOnWaiting: true }
          ),
        ],
        { concurrency: "unbounded", discard: true }
      )
    );
  },
  component: SpendPage,
});
