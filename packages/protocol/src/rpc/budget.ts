import { ProjectBurn, RetainerPeriod } from "@recount/domain/budget";
import { AuthorizationError } from "@recount/kernel";
import { Schema } from "effect";
import { Rpc, RpcGroup } from "effect/rpc";

import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

export class BudgetRpcs extends RpcGroup.make(
  Rpc.make("budget/list-project-burns", {
    payload: Schema.Void,
    success: Schema.Array(ProjectBurn),
    error: AuthorizationError,
  }),
  Rpc.make("budget/list-retainer-periods", {
    payload: Schema.Void,
    success: Schema.Array(RetainerPeriod),
    error: AuthorizationError,
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
