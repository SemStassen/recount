import { ClientId } from "@recount/kernel";
import { Schema } from "effect";
import { HttpApiError } from "effect/http-api";
import { Rpc, RpcGroup } from "effect/rpc";

import { ClientInUseError, ClientNotFoundError } from "./errors.ts";
import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

const Client = Schema.Struct({
  id: ClientId,
  name: Schema.String,
  hourlyRate: Schema.NullOr(Schema.BigDecimal),
  archivedAt: Schema.NullOr(Schema.DateTimeUtc),
}).annotate({ identifier: "RpcV1Client" });

export class ClientRpcs extends RpcGroup.make(
  Rpc.make("v1/client/create", {
    payload: Schema.Struct({
      id: Schema.optionalKey(ClientId),
      name: Schema.String,
    }),
    success: Client,
    error: Schema.Union([
      HttpApiError.BadRequest,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("v1/client/update", {
    payload: Schema.Struct({
      id: ClientId,
      patch: Schema.Struct({
        name: Schema.optionalKey(Schema.String),
        hourlyRate: Schema.optionalKey(Schema.NullOr(Schema.BigDecimal)),
      }),
    }),
    success: Client,
    error: Schema.Union([
      ClientNotFoundError,
      HttpApiError.BadRequest,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("v1/client/archive", {
    payload: Schema.Struct({ id: ClientId }),
    success: Client,
    error: Schema.Union([
      ClientNotFoundError,
      HttpApiError.BadRequest,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("v1/client/unarchive", {
    payload: Schema.Struct({ id: ClientId }),
    success: Client,
    error: Schema.Union([
      ClientNotFoundError,
      HttpApiError.BadRequest,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("v1/client/delete", {
    payload: Schema.Struct({ id: ClientId }),
    success: Schema.Void,
    error: Schema.Union([
      ClientInUseError,
      ClientNotFoundError,
      HttpApiError.BadRequest,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("v1/client/get", {
    payload: Schema.Struct({ id: ClientId }),
    success: Client,
    error: Schema.Union([
      ClientNotFoundError,
      HttpApiError.BadRequest,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("v1/client/list", {
    payload: Schema.Void,
    success: Schema.Array(Client),
    error: Schema.Union([
      HttpApiError.BadRequest,
      HttpApiError.InternalServerError,
    ]),
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
