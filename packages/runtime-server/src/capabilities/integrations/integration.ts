import { IntegrationProvider } from "@recount/domain/integrations";
import { IntegrationId } from "@recount/kernel";
import { Schema } from "effect";

export const Integration = Schema.Struct({
  id: IntegrationId,
  provider: IntegrationProvider,
});

export type Integration = typeof Integration.Type;
