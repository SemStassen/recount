import { createFileRoute } from "@tanstack/react-router";
import { AtomRegistry } from "effect/reactivity";

import { getViewableBillingQuery } from "#atoms/billing.ts";
import { appAtomRegistry } from "#atoms/registry.ts";
import { ReportsPage } from "#features/reports/reports-page.tsx";
import { appRuntime } from "#runtime/runtime.ts";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/_app/reports/"
)({
  loader: async ({ context: { workspaceId } }) => {
    await appRuntime.runPromise(
      AtomRegistry.getResult(
        appAtomRegistry,
        getViewableBillingQuery(workspaceId),
        { suspendOnWaiting: true }
      )
    );
  },
  component: ReportsPage,
});
