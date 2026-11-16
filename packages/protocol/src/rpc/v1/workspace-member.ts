import {
  EmailAddress,
  HttpUrlString,
  UserId,
  WorkspaceMemberId,
} from "@recount/kernel";
import { Schema } from "effect";
import { HttpApiError } from "effect/http-api";
import { Rpc, RpcGroup } from "effect/rpc";

import {
  LastWorkspaceOwnerError,
  WorkspaceMemberNotFoundError,
} from "./errors.ts";
import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

const WorkspaceRole = Schema.Literals(["owner", "admin", "member"]);

const WorkspaceMemberFields = Schema.Struct({
  id: WorkspaceMemberId,
  username: Schema.String,
  avatarUrl: Schema.NullOr(HttpUrlString),
  createdAt: Schema.DateTimeUtc,
});

const ActiveWorkspaceMember = Schema.Struct({
  status: Schema.Literal("active"),
  ...WorkspaceMemberFields.fields,
  userId: UserId,
  role: WorkspaceRole,
}).annotate({ identifier: "RpcV1ActiveWorkspaceMember" });

const InactiveWorkspaceMember = Schema.Struct({
  status: Schema.Literal("inactive"),
  ...WorkspaceMemberFields.fields,
  userId: Schema.NullOr(UserId),
  role: Schema.Null,
  emails: Schema.Array(EmailAddress),
}).annotate({ identifier: "RpcV1InactiveWorkspaceMember" });

const WorkspaceMember = Schema.Union([
  ActiveWorkspaceMember,
  InactiveWorkspaceMember,
]).annotate({ identifier: "RpcV1WorkspaceMember" });

export class WorkspaceMemberRpcs extends RpcGroup.make(
  Rpc.make("v1/workspace-member/get-self", {
    payload: Schema.Void,
    success: ActiveWorkspaceMember,
    error: Schema.Union([
      HttpApiError.Forbidden,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("v1/workspace-member/list", {
    payload: Schema.Void,
    success: Schema.Array(WorkspaceMember),
    error: HttpApiError.InternalServerError,
  }),
  Rpc.make("v1/workspace-member/change-role", {
    payload: Schema.Struct({
      workspaceMemberId: WorkspaceMemberId,
      role: WorkspaceRole,
    }),
    success: Schema.Void,
    error: Schema.Union([
      HttpApiError.BadRequest,
      WorkspaceMemberNotFoundError,
      LastWorkspaceOwnerError,
      HttpApiError.Forbidden,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("v1/workspace-member/leave", {
    payload: Schema.Void,
    success: Schema.Void,
    error: Schema.Union([
      LastWorkspaceOwnerError,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("v1/workspace-member/suspend", {
    payload: Schema.Struct({ workspaceMemberId: WorkspaceMemberId }),
    success: Schema.Void,
    error: Schema.Union([
      HttpApiError.BadRequest,
      WorkspaceMemberNotFoundError,
      HttpApiError.Forbidden,
      HttpApiError.InternalServerError,
    ]),
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
