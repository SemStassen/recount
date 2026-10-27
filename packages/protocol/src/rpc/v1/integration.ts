import { IntegrationId } from "@recount/kernel";
import { Schema } from "effect";
import { HttpApiError } from "effect/http-api";
import { Rpc, RpcGroup } from "effect/rpc";

import { IntegrationNotFoundError } from "./errors.ts";
import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

export const IntegrationProvider = Schema.Literals(["linear", "float"]);

export const IntegrationSummary = Schema.Struct({
  id: IntegrationId,
  provider: IntegrationProvider,
}).annotate({ identifier: "RpcV1IntegrationSummary" });

const CreateIntegrationInput = Schema.Struct({
  provider: IntegrationProvider,
  credentials: Schema.Struct({
    apiKey: Schema.NonEmptyString,
  }),
});

export const ImportProjectsResult = Schema.Struct({
  imported: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
  skipped: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
});

export class IntegrationRpcs extends RpcGroup.make(
  Rpc.make("v1/integration/create", {
    payload: CreateIntegrationInput,
    success: IntegrationSummary,
    error: Schema.Union([
      HttpApiError.BadRequest,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("v1/integration/delete", {
    payload: Schema.Struct({ id: IntegrationId }),
    success: Schema.Void,
    error: Schema.Union([
      IntegrationNotFoundError,
      HttpApiError.BadRequest,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("v1/integration/importProjects", {
    payload: Schema.Struct({ id: IntegrationId }),
    success: ImportProjectsResult,
    error: Schema.Union([
      IntegrationNotFoundError,
      HttpApiError.BadRequest,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("v1/integration/list", {
    payload: Schema.Void,
    success: Schema.Array(IntegrationSummary),
    error: Schema.Union([
      HttpApiError.BadRequest,
      HttpApiError.InternalServerError,
    ]),
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
