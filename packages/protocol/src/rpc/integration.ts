import { IntegrationProvider } from "@recount/domain/connector";
import { AuthorizationError, IntegrationId } from "@recount/kernel";
import { Schema } from "effect";
import { Rpc, RpcGroup } from "effect/rpc";

import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

export const IntegrationSummary = Schema.Struct({
  id: IntegrationId,
  provider: IntegrationProvider.pick(["linear"]),
}).annotate({ identifier: "IntegrationSummary" });

export type IntegrationSummary = typeof IntegrationSummary.Type;

export class IntegrationRpcs extends RpcGroup.make(
  Rpc.make("integration/list", {
    payload: Schema.Void,
    success: Schema.Array(IntegrationSummary),
    error: AuthorizationError,
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
