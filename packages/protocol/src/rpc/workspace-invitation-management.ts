import {
  ResendWorkspaceInvitationCommand,
  RevokeWorkspaceInvitationCommand,
  SendWorkspaceInvitationCommand,
  WorkspaceInvitation,
} from "@recount/domain/workspace-invitation";
import { AuthorizationError } from "@recount/kernel";
import { Schema } from "effect";
import { Rpc, RpcGroup } from "effect/rpc";

import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";
import { serverOnlyCommandRpc } from "./server-only-command-rpc.ts";

export const WorkspaceInvitationView = Schema.Struct({
  ...WorkspaceInvitation.fields,
  createdAt: Schema.DateTimeUtc,
}).annotate({ identifier: "WorkspaceInvitationView" });

export type WorkspaceInvitationView = typeof WorkspaceInvitationView.Type;

export class WorkspaceInvitationManagementQueryRpcs extends RpcGroup.make(
  Rpc.make("workspace-invitation/list-pending", {
    payload: Schema.Void,
    success: Schema.Array(WorkspaceInvitationView),
    error: AuthorizationError,
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}

export class WorkspaceInvitationManagementServerOnlyCommandRpcs extends RpcGroup.make(
  serverOnlyCommandRpc(SendWorkspaceInvitationCommand),
  serverOnlyCommandRpc(ResendWorkspaceInvitationCommand),
  serverOnlyCommandRpc(RevokeWorkspaceInvitationCommand)
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
