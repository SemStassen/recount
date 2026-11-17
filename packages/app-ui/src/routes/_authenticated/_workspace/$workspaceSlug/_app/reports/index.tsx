import { createFileRoute } from "@tanstack/react-router";
import { AtomRegistry } from "effect/reactivity";

import { appAtomRegistry } from "#atoms/registry.ts";
import { getViewableProjectBurnsQuery } from "#features/budgets/project-burns-state.ts";
import { ReportsPage } from "#features/reports/reports-page.tsx";
import { appRuntime } from "#runtime/runtime.ts";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/_app/reports/"
)({
  loader: async ({ context: { workspaceId } }) => {
    await appRuntime.runPromise(
      AtomRegistry.getResult(
        appAtomRegistry,
        getViewableProjectBurnsQuery(workspaceId),
        { suspendOnWaiting: true }
      )
    );
  },
  component: ReportsPage,
});
