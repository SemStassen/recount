import { HttpUrlString, UserId, WorkspaceMemberId } from "@recount/kernel";
import { Schema } from "effect";
import { HttpApiError } from "effect/http-api";
import { Rpc, RpcGroup } from "effect/rpc";

import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

const WorkspaceRole = Schema.Literals(["owner", "admin", "member"]);

const workspaceMemberFields = {
  id: WorkspaceMemberId,
  role: WorkspaceRole,
  username: Schema.String,
  avatarUrl: Schema.NullOr(HttpUrlString),
  createdAt: Schema.DateTimeUtc,
};

// An Imported Member's email stays on the server: Members do not see each other's emails.
const WorkspaceMember = Schema.Union([
  Schema.Struct({
    status: Schema.Literal("active"),
    ...workspaceMemberFields,
    userId: UserId,
  }),
  Schema.Struct({
    status: Schema.Literal("imported"),
    ...workspaceMemberFields,
  }),
]).annotate({ identifier: "RpcV1WorkspaceMember" });

export class WorkspaceMemberRpcs extends RpcGroup.make(
  Rpc.make("v1/workspace-member/get-self", {
    payload: Schema.Void,
    success: WorkspaceMember,
    error: Schema.Union([
      HttpApiError.Forbidden,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("v1/workspace-member/list", {
    payload: Schema.Void,
    success: Schema.Array(WorkspaceMember),
    error: HttpApiError.InternalServerError,
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
