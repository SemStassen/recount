import { ProjectId, SpendId, WorkspaceMemberId } from "@recount/kernel";
import { Schema } from "effect";
import { HttpApiError } from "effect/http-api";
import { Rpc, RpcGroup } from "effect/rpc";

import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

const ProjectCost = Schema.Struct({
  projectId: ProjectId,
  budget: Schema.NullOr(
    Schema.Struct({
      amount: Schema.BigDecimal,
      health: Schema.Literals(["onTrack", "nearlySpent", "overspent"]),
    })
  ),
  timeCost: Schema.BigDecimal,
  uncostedDuration: Schema.DurationFromMillis,
  spend: Schema.BigDecimal,
  estimatedSpend: Schema.BigDecimal,
  spent: Schema.BigDecimal,
}).annotate({ identifier: "RpcV1ProjectCost" });

const SpendTarget = Schema.Union([
  Schema.TaggedStruct("Project", { projectId: ProjectId }),
  Schema.TaggedStruct("WorkspaceMember", {
    workspaceMemberId: WorkspaceMemberId,
  }),
]);

const Spend = Schema.Struct({
  id: SpendId,
  target: SpendTarget,
  period: Schema.Struct({
    start: Schema.DateTimeUtc,
    end: Schema.DateTimeUtc,
  }),
  amount: Schema.BigDecimal,
  vendor: Schema.String,
  note: Schema.String,
  allocation: Schema.Struct({
    shares: Schema.Array(
      Schema.Struct({
        projectId: ProjectId,
        amount: Schema.BigDecimal,
        isEstimate: Schema.Boolean,
      })
    ),
    unassigned: Schema.BigDecimal,
  }),
}).annotate({ identifier: "RpcV1Spend" });

export class BudgetRpcs extends RpcGroup.make(
  /** What each Project with time, Spend or a Project Budget has burned. */
  Rpc.make("v1/budget/list-project-costs", {
    payload: Schema.Void,
    success: Schema.Array(ProjectCost),
    error: Schema.Union([
      HttpApiError.BadRequest,
      HttpApiError.Forbidden,
      HttpApiError.InternalServerError,
    ]),
  }),
  /** Every Spend, latest period first, with how it splits across Projects. */
  Rpc.make("v1/budget/list-spends", {
    payload: Schema.Void,
    success: Schema.Array(Spend),
    error: Schema.Union([
      HttpApiError.BadRequest,
      HttpApiError.Forbidden,
      HttpApiError.InternalServerError,
    ]),
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
