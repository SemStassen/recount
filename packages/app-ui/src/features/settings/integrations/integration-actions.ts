import { hasPermission } from "@recount/kernel";
import type { IntegrationSummary } from "@recount/protocol/rpc";
import { Icons } from "@recount/ui/icons";
import { Effect } from "effect";

import { disconnectIntegrationMutation } from "#atoms/integration.ts";
import { defineAction } from "#lib/action.ts";
import { askConfirmation, showExitToast } from "#runtime/action-services.ts";

export const providerLabels = {
  linear: "Linear",
} satisfies Record<IntegrationSummary["provider"], string>;

export const disconnectIntegrationAction = defineAction<IntegrationSummary>({
  id: "integration.disconnect",
  label: { short: "Disconnect", full: "Disconnect integration" },
  icon: Icons.Close,
  isAvailable: (_, { self }) => hasPermission(self.role, "manageIntegrations"),
  run: Effect.fnUntraced(function* (integration) {
    const isConfirmed = yield* askConfirmation({
      title: `Disconnect ${providerLabels[integration.provider]}`,
      description:
        "Its saved credentials are deleted. Imported projects stay, and connecting again recognizes them.",
      confirmLabel: "Disconnect integration",
    });

    if (!isConfirmed) {
      return;
    }

    const exit = yield* Effect.exit(
      disconnectIntegrationMutation({ id: integration.id })
    );

    yield* showExitToast(exit, {
      failure: "Couldn't disconnect integration",
      errorMessages: {
        "rpc/IntegrationNotFoundError": "This integration no longer exists.",
      },
    });
  }),
});
