import { SpendAllocation } from "@recount/domain/spend";
import { AuthorizationError } from "@recount/kernel";
import { Schema } from "effect";
import { Rpc, RpcGroup } from "effect/rpc";

import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

export class SpendRpcs extends RpcGroup.make(
  Rpc.make("spend/list", {
    payload: Schema.Void,
    success: Schema.Array(SpendAllocation),
    error: AuthorizationError,
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
