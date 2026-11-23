import { ProjectBurn } from "@recount/domain/budget";
import { AuthorizationError } from "@recount/kernel";
import { Schema } from "effect";
import { Rpc, RpcGroup } from "effect/rpc";

import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

const RpcProjectBurn = ProjectBurn.annotate({
  identifier: "RpcProjectBurn",
});

export class BudgetRpcs extends RpcGroup.make(
  Rpc.make("budget/list-project-burns", {
    payload: Schema.Void,
    success: Schema.Array(RpcProjectBurn),
    error: AuthorizationError,
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
