import { IntegrationId, IntegrationCredentialsId } from "@recount/kernel";
import { Schema } from "effect";

import { LinearCredentials } from "./providers/linear/linear-credentials.ts";

export const IntegrationProvider = Schema.Literals(["linear"]);

export type IntegrationProvider = typeof IntegrationProvider.Type;

/** A workspace's authenticated connection to an external provider account. */
export const Integration = Schema.Struct({
  id: IntegrationId,
  provider: IntegrationProvider,
});

export type Integration = typeof Integration.Type;

export const ProviderCredentials = Schema.Union([LinearCredentials]);

export type ProviderCredentials = typeof ProviderCredentials.Type;

export const IntegrationCredentials = Schema.Struct({
  id: IntegrationCredentialsId,
  integrationId: IntegrationId,
  credentials: ProviderCredentials,
});

export type IntegrationCredentials = typeof IntegrationCredentials.Type;
