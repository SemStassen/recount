import { IntegrationId } from "@recount/kernel";
import * as S from "effect/Schema";
import { HttpApiError } from "effect/unstable/httpapi";
import { Rpc, RpcGroup } from "effect/unstable/rpc";

import { IntegrationNotFoundError } from "./errors.ts";
import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

const IntegrationSummary = S.Struct({
  id: IntegrationId,
  provider: S.Literal("linear"),
}).annotate({ identifier: "RpcV1IntegrationSummary" });

const CreateIntegrationInput = S.Union([
  S.Struct({
    provider: S.Literal("linear"),
    credentials: S.Struct({
      apiKey: S.NonEmptyString,
    }),
  }),
]);

export class IntegrationRpcs extends RpcGroup.make(
  Rpc.make("v1/integration/create", {
    payload: CreateIntegrationInput,
    success: IntegrationSummary,
    error: S.Union([HttpApiError.BadRequest, HttpApiError.InternalServerError]),
  }),
  Rpc.make("v1/integration/delete", {
    payload: S.Struct({ id: IntegrationId }),
    success: S.Void,
    error: S.Union([
      IntegrationNotFoundError,
      HttpApiError.BadRequest,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("v1/integration/list", {
    payload: S.Void,
    success: S.Array(IntegrationSummary),
    error: S.Union([HttpApiError.BadRequest, HttpApiError.InternalServerError]),
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
