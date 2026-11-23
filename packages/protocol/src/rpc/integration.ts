import {
  IntegrationProvider,
  LinearCredentials,
  ProviderCredentialsRejectedError,
} from "@recount/domain/connector";
import {
  DisconnectIntegrationCommand,
  IntegrationNotFoundError,
} from "@recount/domain/integration";
import { IntegrationId, AuthorizationError } from "@recount/kernel";
import { Schema } from "effect";
import { Rpc, RpcGroup } from "effect/rpc";

import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

export const IntegrationSummary = Schema.Struct({
  id: IntegrationId,
  provider: IntegrationProvider.pick(["linear"]),
}).annotate({ identifier: "RpcIntegrationSummary" });

export type IntegrationSummary = typeof IntegrationSummary.Type;

export class IntegrationRpcs extends RpcGroup.make(
  Rpc.make("integration/connect", {
    payload: Schema.Struct({
      credentials: LinearCredentials,
    }),
    success: IntegrationSummary,
    error: Schema.Union([ProviderCredentialsRejectedError, AuthorizationError]),
  }),
  Rpc.make("integration/disconnect", {
    payload: DisconnectIntegrationCommand.fields.input,
    success: Schema.Void,
    error: Schema.Union([IntegrationNotFoundError, AuthorizationError]),
  }),
  Rpc.make("integration/list", {
    payload: Schema.Void,
    success: Schema.Array(IntegrationSummary),
    error: AuthorizationError,
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
