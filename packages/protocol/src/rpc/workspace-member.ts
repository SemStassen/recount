import {
  ActiveWorkspaceMember,
  InactiveWorkspaceMember,
  LastWorkspaceOwnerError,
  WorkspaceMemberNotFoundError,
} from "@recount/domain/workspace-member";
import {
  EmailAddress,
  HttpUrlString,
  WorkspaceMemberId,
  WorkspaceRole,
  AuthorizationError,
} from "@recount/kernel";
import { Schema, Struct } from "effect";
import { Rpc, RpcGroup } from "effect/rpc";

import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

const WorkspaceMemberViewFields = Schema.Struct({
  avatarUrl: Schema.NullOr(HttpUrlString),
  createdAt: Schema.DateTimeUtc,
});

export const ActiveWorkspaceMemberView = Schema.Struct({
  ...Struct.omit(ActiveWorkspaceMember.fields, ["avatarFileId"]),
  ...WorkspaceMemberViewFields.fields,
}).annotate({ identifier: "ActiveWorkspaceMemberView" });

export type ActiveWorkspaceMemberView = typeof ActiveWorkspaceMemberView.Type;

export const InactiveWorkspaceMemberView = Schema.Struct({
  ...Struct.omit(InactiveWorkspaceMember.fields, ["avatarFileId"]),
  ...WorkspaceMemberViewFields.fields,
  emails: Schema.Array(EmailAddress),
}).annotate({ identifier: "InactiveWorkspaceMemberView" });

export type InactiveWorkspaceMemberView =
  typeof InactiveWorkspaceMemberView.Type;

export const WorkspaceMemberView = Schema.Union([
  ActiveWorkspaceMemberView,
  InactiveWorkspaceMemberView,
]).pipe(
  Schema.annotate({ identifier: "WorkspaceMemberView" }),
  Schema.toTaggedUnion("status")
);

export type WorkspaceMemberView = typeof WorkspaceMemberView.Type;

export class WorkspaceMemberRpcs extends RpcGroup.make(
  Rpc.make("workspace-member/get-self", {
    payload: Schema.Void,
    success: ActiveWorkspaceMemberView,
  }),
  Rpc.make("workspace-member/list", {
    payload: Schema.Void,
    success: Schema.Array(WorkspaceMemberView),
  }),
  Rpc.make("workspace-member/change-role", {
    payload: Schema.Struct({
      workspaceMemberId: WorkspaceMemberId,
      role: WorkspaceRole,
    }),
    success: Schema.Void,
    error: Schema.Union([
      WorkspaceMemberNotFoundError,
      LastWorkspaceOwnerError,
      AuthorizationError,
    ]),
  }),
  Rpc.make("workspace-member/leave", {
    payload: Schema.Void,
    success: Schema.Void,
    error: LastWorkspaceOwnerError,
  }),
  Rpc.make("workspace-member/suspend", {
    payload: Schema.Struct({ workspaceMemberId: WorkspaceMemberId }),
    success: Schema.Void,
    error: Schema.Union([WorkspaceMemberNotFoundError, AuthorizationError]),
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
