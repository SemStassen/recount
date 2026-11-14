import { ProjectId, SpendId, WorkspaceMemberId } from "@recount/kernel";
import { Schema } from "effect";
import { HttpApiError } from "effect/http-api";
import { Rpc, RpcGroup } from "effect/rpc";

import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

const SpendTarget = Schema.Union([
  Schema.TaggedStruct("Project", { projectId: ProjectId }),
  Schema.TaggedStruct("WorkspaceMember", {
    workspaceMemberId: WorkspaceMemberId,
  }),
]);

const ProjectTime = Schema.Struct({
  projectId: ProjectId,
  duration: Schema.DurationFromMillis,
});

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
  memberTime: Schema.Array(ProjectTime),
}).annotate({ identifier: "RpcV1Spend" });

export class SpendRpcs extends RpcGroup.make(
  /** Lists every Spend, latest period first, with the time that splits a Workspace Member's Spend. */
  Rpc.make("v1/spend/list", {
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
