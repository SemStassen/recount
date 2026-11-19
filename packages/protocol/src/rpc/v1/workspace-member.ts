import {
  ActiveWorkspaceMember,
  InactiveWorkspaceMember,
} from "@recount/domain/workspace-member";
import {
  EmailAddress,
  HttpUrlString,
  WorkspaceMemberId,
  WorkspaceRole,
} from "@recount/kernel";
import { Schema, Struct } from "effect";
import { HttpApiError } from "effect/http-api";
import { Rpc, RpcGroup } from "effect/rpc";

import {
  LastWorkspaceOwnerError,
  WorkspaceMemberNotFoundError,
} from "./errors.ts";
import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

const WorkspaceMemberViewFields = Schema.Struct({
  avatarUrl: Schema.NullOr(HttpUrlString),
  createdAt: Schema.DateTimeUtc,
});

const RpcV1ActiveWorkspaceMember = Schema.Struct({
  ...Struct.omit(ActiveWorkspaceMember.fields, ["avatarFileId"]),
  ...WorkspaceMemberViewFields.fields,
}).annotate({ identifier: "RpcV1ActiveWorkspaceMember" });

const RpcV1InactiveWorkspaceMember = Schema.Struct({
  ...Struct.omit(InactiveWorkspaceMember.fields, ["avatarFileId"]),
  ...WorkspaceMemberViewFields.fields,
  emails: Schema.Array(EmailAddress),
}).annotate({ identifier: "RpcV1InactiveWorkspaceMember" });

const RpcV1WorkspaceMember = Schema.Union([
  RpcV1ActiveWorkspaceMember,
  RpcV1InactiveWorkspaceMember,
]).annotate({ identifier: "RpcV1WorkspaceMember" });

export class WorkspaceMemberRpcs extends RpcGroup.make(
  Rpc.make("v1/workspace-member/get-self", {
    payload: Schema.Void,
    success: RpcV1ActiveWorkspaceMember,
    error: Schema.Union([
      HttpApiError.Forbidden,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("v1/workspace-member/list", {
    payload: Schema.Void,
    success: Schema.Array(RpcV1WorkspaceMember),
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
