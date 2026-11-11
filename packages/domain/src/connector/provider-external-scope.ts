import { ExternalScopeId } from "@recount/kernel";
import { Schema } from "effect";

import { IntegrationProvider } from "./integration-provider.ts";

/** Names one External Scope across providers: a Toggl workspace, a Harvest account. */
export const ProviderExternalScope = Schema.Struct({
  provider: IntegrationProvider,
  externalScopeId: ExternalScopeId,
});

export type ProviderExternalScope = typeof ProviderExternalScope.Type;
