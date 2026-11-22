import { Client } from "@recount/domain/client";
import { ClientId } from "@recount/kernel";
import { Schema } from "effect";
import { HttpApiError } from "effect/http-api";
import { Rpc, RpcGroup } from "effect/rpc";

import { ClientNotFoundError } from "./errors.ts";
import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

const RpcClient = Client.annotate({ identifier: "RpcClient" });

export class ClientRpcs extends RpcGroup.make(
  Rpc.make("client/get", {
    payload: Schema.Struct({ id: ClientId }),
    success: RpcClient,
    error: Schema.Union([
      ClientNotFoundError,
      HttpApiError.BadRequest,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("client/list", {
    payload: Schema.Void,
    success: Schema.Array(RpcClient),
    error: Schema.Union([
      HttpApiError.BadRequest,
      HttpApiError.InternalServerError,
    ]),
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
