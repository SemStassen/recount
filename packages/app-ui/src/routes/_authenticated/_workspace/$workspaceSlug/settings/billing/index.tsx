import { createFileRoute } from "@tanstack/react-router";
import { AtomRegistry } from "effect/reactivity";

import { getBillingQuery } from "#atoms/billing.ts";
import { appAtomRegistry } from "#atoms/registry.ts";
import { BillingSettingsPage } from "#features/settings/billing/billing-settings-page.tsx";
import { requireWorkspacePermission } from "#lib/workspace-permission.ts";
import { appRuntime } from "#runtime/runtime.ts";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/settings/billing/"
)({
  beforeLoad: requireWorkspacePermission("manageBilling"),
  loader: async ({ context: { workspaceId } }) => {
    await appRuntime.runPromise(
      AtomRegistry.getResult(appAtomRegistry, getBillingQuery(workspaceId), {
        suspendOnWaiting: true,
      })
    );
  },
  component: BillingSettingsPage,
});
