import { ClientId, ProjectId, WorkspaceMemberId } from "@recount/kernel";
import { Schema } from "effect";
import { HttpApiError } from "effect/http-api";
import { Rpc, RpcGroup } from "effect/rpc";

import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

const Currency = Schema.String.check(Schema.isPattern(/^[A-Z]{3}$/u));

const HourlyRateTarget = Schema.Union([
  Schema.TaggedStruct("Workspace", {}),
  Schema.TaggedStruct("Client", { clientId: ClientId }),
  Schema.TaggedStruct("Project", { projectId: ProjectId }),
]);

const HourlyRate = Schema.Struct({
  target: HourlyRateTarget,
  amount: Schema.BigDecimal,
}).annotate({ identifier: "RpcV1HourlyRate" });

const CostRateTarget = Schema.Union([
  Schema.TaggedStruct("Workspace", {}),
  Schema.TaggedStruct("WorkspaceMember", {
    workspaceMemberId: WorkspaceMemberId,
  }),
]);

const CostRate = Schema.Struct({
  target: CostRateTarget,
  amount: Schema.BigDecimal,
}).annotate({ identifier: "RpcV1CostRate" });

const ProjectBudget = Schema.Struct({
  projectId: ProjectId,
  amount: Schema.BigDecimal,
}).annotate({ identifier: "RpcV1ProjectBudget" });

const ProjectMemberTime = Schema.Struct({
  projectId: ProjectId,
  workspaceMemberId: WorkspaceMemberId,
  duration: Schema.DurationFromMillis,
}).annotate({ identifier: "RpcV1ProjectMemberTime" });

const BillingSettings = Schema.Struct({
  currency: Currency,
}).annotate({ identifier: "RpcV1BillingSettings" });

export class BillingRpcs extends RpcGroup.make(
  Rpc.make("v1/billing/get", {
    payload: Schema.Void,
    success: Schema.Struct({
      settings: BillingSettings,
      hourlyRates: Schema.Array(HourlyRate),
      costRates: Schema.Array(CostRate),
      projectBudgets: Schema.Array(ProjectBudget),
    }),
    error: Schema.Union([
      HttpApiError.BadRequest,
      HttpApiError.Forbidden,
      HttpApiError.InternalServerError,
    ]),
  }),
  /** The tracked time of every Workspace Member on each Project. */
  Rpc.make("v1/billing/list-project-time", {
    payload: Schema.Void,
    success: Schema.Array(ProjectMemberTime),
    error: Schema.Union([
      HttpApiError.BadRequest,
      HttpApiError.Forbidden,
      HttpApiError.InternalServerError,
    ]),
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
