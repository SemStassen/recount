import { Client, ClientNotFoundError } from "@recount/domain/client";
import { AuthorizationError, ClientId } from "@recount/kernel";
import { Schema } from "effect";
import { Rpc, RpcGroup } from "effect/rpc";

import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

export class ClientRpcs extends RpcGroup.make(
  Rpc.make("client/get", {
    payload: Schema.Struct({ id: ClientId }),
    success: Client,
    error: Schema.Union([AuthorizationError, ClientNotFoundError]),
  }),
  Rpc.make("client/list", {
    payload: Schema.Void,
    success: Schema.Array(Client),
    error: AuthorizationError,
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
