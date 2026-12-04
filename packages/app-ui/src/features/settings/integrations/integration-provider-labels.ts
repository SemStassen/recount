import type { IntegrationSummary } from "@recount/domain/integration";

export const integrationProviderLabels = {
  linear: "Linear",
} satisfies Record<IntegrationSummary["provider"], string>;
