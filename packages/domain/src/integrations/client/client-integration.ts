import {
  ClientId,
  ExternalClientId,
  ExternalScopeId,
  IntegrationProvider,
} from "@recount/kernel";
import { Schema } from "effect";

export const ClientIntegration = Schema.Struct({
  clientId: ClientId,
  provider: IntegrationProvider,
  externalScopeId: ExternalScopeId,
  externalClientId: ExternalClientId,
});

export type ClientIntegration = typeof ClientIntegration.Type;
