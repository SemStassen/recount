import {
  ActiveWorkspaceMember,
  ChangeWorkspaceMemberRoleCommand,
  InactiveWorkspaceMember,
  LeaveWorkspaceCommand,
  SuspendWorkspaceMemberCommand,
} from "@recount/domain/workspace-member";
import {
  AuthorizationError,
  EmailAddress,
  HttpUrlString,
} from "@recount/kernel";
import { Schema, Struct } from "effect";
import { Rpc, RpcGroup } from "effect/rpc";

import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";
import { serverOnlyCommandRpc } from "./server-only-command-rpc.ts";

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

export class WorkspaceMemberQueryRpcs extends RpcGroup.make(
  Rpc.make("workspace-member/get-self", {
    payload: Schema.Void,
    success: ActiveWorkspaceMemberView,
    error: AuthorizationError,
  }),
  Rpc.make("workspace-member/list", {
    payload: Schema.Void,
    success: Schema.Array(WorkspaceMemberView),
    error: AuthorizationError,
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}

export class WorkspaceMemberServerOnlyCommandRpcs extends RpcGroup.make(
  serverOnlyCommandRpc(ChangeWorkspaceMemberRoleCommand),
  serverOnlyCommandRpc(LeaveWorkspaceCommand),
  serverOnlyCommandRpc(SuspendWorkspaceMemberCommand)
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
