import {
  ActiveWorkspaceMember,
  ChangeWorkspaceMemberRoleCommand,
  InactiveWorkspaceMember,
  LeaveWorkspaceCommand,
  SuspendWorkspaceMemberCommand,
} from "@recount/domain/workspace-member";
import { EmailAddress, HttpUrlString } from "@recount/kernel";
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
  Rpc.make(ChangeWorkspaceMemberRoleCommand.tag, {
    payload: ChangeWorkspaceMemberRoleCommand,
    success: Schema.Void,
    error: ChangeWorkspaceMemberRoleCommand.error,
  }),
  Rpc.make(LeaveWorkspaceCommand.tag, {
    payload: LeaveWorkspaceCommand,
    success: Schema.Void,
    error: LeaveWorkspaceCommand.error,
  }),
  Rpc.make(SuspendWorkspaceMemberCommand.tag, {
    payload: SuspendWorkspaceMemberCommand,
    success: Schema.Void,
    error: SuspendWorkspaceMemberCommand.error,
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
