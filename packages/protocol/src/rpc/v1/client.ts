import { Client } from "@recount/domain/client";
import { ClientId } from "@recount/kernel";
import { Schema } from "effect";
import { HttpApiError } from "effect/http-api";
import { Rpc, RpcGroup } from "effect/rpc";

import { ClientNotFoundError } from "./errors.ts";
import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

const RpcV1Client = Client.annotate({ identifier: "RpcV1Client" });

export class ClientRpcs extends RpcGroup.make(
  Rpc.make("v1/client/get", {
    payload: Schema.Struct({ id: ClientId }),
    success: RpcV1Client,
    error: Schema.Union([
      ClientNotFoundError,
      HttpApiError.BadRequest,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("v1/client/list", {
    payload: Schema.Void,
    success: Schema.Array(RpcV1Client),
    error: Schema.Union([
      HttpApiError.BadRequest,
      HttpApiError.InternalServerError,
    ]),
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
