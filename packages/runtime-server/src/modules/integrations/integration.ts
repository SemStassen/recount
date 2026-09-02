import { IntegrationId, IntegrationCredentialsId } from "@recount/kernel";
import * as S from "effect/Schema";

import { LinearCredentials } from "./providers/linear/linear-credentials.ts";

export const IntegrationProvider = S.Literals(["linear"]);
export type IntegrationProvider = typeof IntegrationProvider.Type;

/** A workspace's authenticated connection to an external provider account. */
export const Integration = S.Struct({
  id: IntegrationId,
  provider: IntegrationProvider,
});
export type Integration = typeof Integration.Type;

export const ProviderCredentials = S.Union([LinearCredentials]);
export type ProviderCredentials = typeof ProviderCredentials.Type;

export const IntegrationCredentials = S.Struct({
  id: IntegrationCredentialsId,
  integrationId: IntegrationId,
  credentials: ProviderCredentials,
});
export type IntegrationCredentials = typeof IntegrationCredentials.Type;
