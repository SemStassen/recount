import { IntegrationId } from "@recount/kernel";
import { Schema } from "effect";

import { IntegrationProvider } from "#connector";

export const IntegrationSummary = Schema.Struct({
  id: IntegrationId,
  provider: IntegrationProvider.pick(["linear"]),
}).annotate({ identifier: "IntegrationSummary" });

export type IntegrationSummary = typeof IntegrationSummary.Type;
