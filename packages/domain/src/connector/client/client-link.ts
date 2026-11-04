import { ClientId, ExternalClientId, ExternalScopeId } from "@recount/kernel";
import { Schema } from "effect";

import { IntegrationProvider } from "../integration-provider.ts";

export const ClientLink = Schema.Struct({
  clientId: ClientId,
  provider: IntegrationProvider,
  externalScopeId: ExternalScopeId,
  externalClientId: ExternalClientId,
});

export type ClientLink = typeof ClientLink.Type;
