import { hasPermission } from "@recount/kernel";
import type { IntegrationSummary } from "@recount/protocol/rpc/v1";
import { Icons } from "@recount/ui/icons";

import { disconnectIntegrationMutation } from "#atoms/integrations.ts";
import { defineAction } from "#lib/action.ts";

export const providerLabels = {
  linear: "Linear",
} satisfies Record<IntegrationSummary["provider"], string>;

export const disconnectIntegration = defineAction<IntegrationSummary>({
  label: "Disconnect",
  icon: Icons.Close,
  confirm: ({ provider }) => ({
    title: `Disconnect ${providerLabels[provider]}`,
    description:
      "Its saved credentials are deleted. Imported projects stay, and connecting again recognizes them.",
    confirmLabel: "Disconnect integration",
  }),
  isAvailable: (_, { self }) => hasPermission(self.role, "manageIntegrations"),
  run: async (integration, { runMutation, exitToast }) => {
    const exit = await runMutation(disconnectIntegrationMutation, {
      id: integration.id,
    });

    exitToast(exit, {
      failure: "Couldn't disconnect integration",
      errorMessages: {
        "rpc/v1/IntegrationNotFoundError": "This integration no longer exists.",
      },
    });

    return exit;
  },
});
