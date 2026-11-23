import {
  IntegrationProvider,
  ProviderCredentialsRejectedError,
} from "@recount/domain/connector";
import { IntegrationNotFoundError } from "@recount/domain/integration";
import { IntegrationId, AuthorizationError } from "@recount/kernel";
import { Schema } from "effect";
import { HttpApiError } from "effect/http-api";
import { Rpc, RpcGroup } from "effect/rpc";

import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

export const IntegrationSummary = Schema.Struct({
  id: IntegrationId,
  provider: IntegrationProvider.pick(["linear"]),
}).annotate({ identifier: "RpcIntegrationSummary" });

export type IntegrationSummary = typeof IntegrationSummary.Type;

export const IntegrationCredentials = Schema.Struct({
  provider: IntegrationSummary.fields.provider,
  secrets: Schema.Struct({
    apiKey: Schema.RedactedFromValue(Schema.NonEmptyString),
  }),
});

export class IntegrationRpcs extends RpcGroup.make(
  Rpc.make("integration/connect", {
    payload: Schema.Struct({
      credentials: IntegrationCredentials,
    }),
    success: IntegrationSummary,
    error: Schema.Union([
      HttpApiError.BadRequest,
      ProviderCredentialsRejectedError,
      AuthorizationError,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("integration/disconnect", {
    payload: Schema.Struct({ id: IntegrationId }),
    success: Schema.Void,
    error: Schema.Union([
      IntegrationNotFoundError,
      HttpApiError.BadRequest,
      AuthorizationError,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("integration/list", {
    payload: Schema.Void,
    success: Schema.Array(IntegrationSummary),
    error: Schema.Union([AuthorizationError, HttpApiError.InternalServerError]),
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
