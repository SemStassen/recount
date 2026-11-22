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

export const ActiveWorkspaceMemberView = Schema.Struct({
  ...Struct.omit(ActiveWorkspaceMember.fields, ["avatarFileId"]),
  ...WorkspaceMemberViewFields.fields,
}).annotate({ identifier: "RpcActiveWorkspaceMemberView" });

export type ActiveWorkspaceMemberView = typeof ActiveWorkspaceMemberView.Type;

export const InactiveWorkspaceMemberView = Schema.Struct({
  ...Struct.omit(InactiveWorkspaceMember.fields, ["avatarFileId"]),
  ...WorkspaceMemberViewFields.fields,
  emails: Schema.Array(EmailAddress),
}).annotate({ identifier: "RpcInactiveWorkspaceMemberView" });

export type InactiveWorkspaceMemberView =
  typeof InactiveWorkspaceMemberView.Type;

export const WorkspaceMemberView = Schema.Union([
  ActiveWorkspaceMemberView,
  InactiveWorkspaceMemberView,
]).annotate({ identifier: "RpcWorkspaceMemberView" });

export type WorkspaceMemberView = typeof WorkspaceMemberView.Type;

export class WorkspaceMemberRpcs extends RpcGroup.make(
  Rpc.make("workspace-member/get-self", {
    payload: Schema.Void,
    success: ActiveWorkspaceMemberView,
    error: Schema.Union([
      HttpApiError.Forbidden,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("workspace-member/list", {
    payload: Schema.Void,
    success: Schema.Array(WorkspaceMemberView),
    error: HttpApiError.InternalServerError,
  }),
  Rpc.make("workspace-member/change-role", {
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
  Rpc.make("workspace-member/leave", {
    payload: Schema.Void,
    success: Schema.Void,
    error: Schema.Union([
      LastWorkspaceOwnerError,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("workspace-member/suspend", {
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
