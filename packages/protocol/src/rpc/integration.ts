import {
  ConnectIntegrationCommand,
  DisconnectIntegrationCommand,
  IntegrationSummary,
} from "@recount/domain/integration";
import { AuthorizationError } from "@recount/kernel";
import { Schema } from "effect";
import { Rpc, RpcGroup } from "effect/rpc";

import { workspaceActionRpc } from "./command-rpc.ts";
import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

export class IntegrationRpcs extends RpcGroup.make(
  workspaceActionRpc(ConnectIntegrationCommand),
  workspaceActionRpc(DisconnectIntegrationCommand),
  Rpc.make("integration/list", {
    payload: Schema.Void,
    success: Schema.Array(IntegrationSummary),
    error: AuthorizationError,
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
