import { IntegrationId } from "@recount/kernel";
import { Schema } from "effect";
import { HttpApiError } from "effect/http-api";
import { Rpc, RpcGroup } from "effect/rpc";

import { IntegrationNotFoundError } from "./errors.ts";
import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

export const IntegrationProvider = Schema.Literals([
  "linear",
  "float",
  "early",
  "toggl",
  "harvest",
]);

export type IntegrationProvider = typeof IntegrationProvider.Type;

export const IntegrationSummary = Schema.Struct({
  id: IntegrationId,
  provider: IntegrationProvider.pick(["linear"]),
}).annotate({ identifier: "RpcV1IntegrationSummary" });

export type IntegrationSummary = typeof IntegrationSummary.Type;

/** What a Connected Integration needs to read an account. */
export const IntegrationCredentials = Schema.Struct({
  provider: IntegrationSummary.fields.provider,
  secrets: Schema.Struct({
    apiKey: Schema.RedactedFromValue(Schema.NonEmptyString),
  }),
});

export class IntegrationRpcs extends RpcGroup.make(
  Rpc.make("v1/integration/create", {
    payload: Schema.Struct({
      credentials: IntegrationCredentials,
    }),
    success: IntegrationSummary,
    error: Schema.Union([
      HttpApiError.BadRequest,
      HttpApiError.Forbidden,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("v1/integration/delete", {
    payload: Schema.Struct({ id: IntegrationId }),
    success: Schema.Void,
    error: Schema.Union([
      IntegrationNotFoundError,
      HttpApiError.BadRequest,
      HttpApiError.Forbidden,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("v1/integration/list", {
    payload: Schema.Void,
    success: Schema.Array(IntegrationSummary),
    error: Schema.Union([
      HttpApiError.BadRequest,
      HttpApiError.Forbidden,
      HttpApiError.InternalServerError,
    ]),
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
