import { ProjectBurn, RetainerPeriod } from "@recount/domain/budget";
import { AuthorizationError } from "@recount/kernel";
import { Schema } from "effect";
import { Rpc, RpcGroup } from "effect/rpc";

import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

const BudgetView = Schema.Struct({
  projectBurns: Schema.Array(ProjectBurn),
  retainerPeriods: Schema.Array(RetainerPeriod),
}).annotate({ identifier: "BudgetView" });

export class BudgetRpcs extends RpcGroup.make(
  Rpc.make("budget/get", {
    payload: Schema.Void,
    success: BudgetView,
    error: AuthorizationError,
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
