import {
  ConnectIntegrationCommand,
  DisconnectIntegrationCommand,
  IntegrationSummary,
} from "@recount/domain/integration";
import { AuthorizationError } from "@recount/kernel";
import { Schema } from "effect";
import { Rpc, RpcGroup } from "effect/rpc";

import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";
import { workspaceActionRpc } from "./workspace-action-rpc.ts";

export class IntegrationQueryRpcs extends RpcGroup.make(
  Rpc.make("integration/list", {
    payload: Schema.Void,
    success: Schema.Array(IntegrationSummary),
    error: AuthorizationError,
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}

export class IntegrationActionRpcs extends RpcGroup.make(
  workspaceActionRpc(ConnectIntegrationCommand),
  workspaceActionRpc(DisconnectIntegrationCommand)
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
