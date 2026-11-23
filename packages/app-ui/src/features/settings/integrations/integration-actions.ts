import { hasPermission } from "@recount/kernel";
import type { IntegrationSummary } from "@recount/protocol/rpc";
import { Icons } from "@recount/ui/icons";
import { Effect } from "effect";

import { disconnectIntegrationMutation } from "#atoms/integration.ts";
import { defineAction } from "#lib/action.ts";
import type { ActionViewer } from "#lib/action.ts";
import { confirm, toastExit } from "#runtime/action-services.ts";

export const providerLabels = {
  linear: "Linear",
} satisfies Record<IntegrationSummary["provider"], string>;

export const disconnectIntegration = defineAction<IntegrationSummary>({
  id: "integration.disconnect",
  label: { short: "Disconnect", full: "Disconnect integration" },
  icon: Icons.Close,
  isAvailable: (_, { self }) => hasPermission(self.role, "manageIntegrations"),
  run: Effect.fnUntraced(function* (
    integration: IntegrationSummary,
    { workspace }: ActionViewer
  ) {
    const isConfirmed = yield* confirm({
      title: `Disconnect ${providerLabels[integration.provider]}`,
      description:
        "Its saved credentials are deleted. Imported projects stay, and connecting again recognizes them.",
      confirmLabel: "Disconnect integration",
    });

    if (!isConfirmed) {
      return;
    }

    const exit = yield* Effect.exit(
      disconnectIntegrationMutation(workspace.id, { id: integration.id })
    );

    yield* toastExit(exit, {
      failure: "Couldn't disconnect integration",
      errorMessages: {
        "rpc/IntegrationNotFoundError": "This integration no longer exists.",
      },
    });
  }),
});
