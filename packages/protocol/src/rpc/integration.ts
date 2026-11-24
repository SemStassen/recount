import { IntegrationProvider } from "@recount/domain/connector";
import {
  ConnectIntegrationCommand,
  DisconnectIntegrationCommand,
} from "@recount/domain/integration";
import {
  AuthorizationError,
  commandRejections,
  IntegrationId,
} from "@recount/kernel";
import { Schema, Struct } from "effect";
import { Rpc, RpcGroup } from "effect/rpc";

import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

export const IntegrationSummary = Schema.Struct({
  id: IntegrationId,
  provider: IntegrationProvider.pick(["linear"]),
}).annotate({ identifier: "IntegrationSummary" });

export type IntegrationSummary = typeof IntegrationSummary.Type;

export class IntegrationRpcs extends RpcGroup.make(
  Rpc.make("integration/connect", {
    payload: Schema.Struct(
      Struct.omit(ConnectIntegrationCommand.fields.input.fields, ["id"])
    ),
    success: IntegrationSummary,
    error: Schema.Union(commandRejections(ConnectIntegrationCommand)),
  }),
  Rpc.make("integration/disconnect", {
    payload: DisconnectIntegrationCommand.fields.input,
    success: Schema.Void,
    error: Schema.Union(commandRejections(DisconnectIntegrationCommand)),
  }),
  Rpc.make("integration/list", {
    payload: Schema.Void,
    success: Schema.Array(IntegrationSummary),
    error: AuthorizationError,
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
