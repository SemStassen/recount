import {
  ResendWorkspaceInvitationCommand,
  RevokeWorkspaceInvitationCommand,
  SendWorkspaceInvitationCommand,
  WorkspaceInvitation,
} from "@recount/domain/workspace-invitation";
import { AuthorizationError } from "@recount/kernel";
import { Schema } from "effect";
import { Rpc, RpcGroup } from "effect/rpc";

import { commandRpc } from "./command-rpc.ts";
import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

export const WorkspaceInvitationView = Schema.Struct({
  ...WorkspaceInvitation.fields,
  createdAt: Schema.DateTimeUtc,
}).annotate({ identifier: "WorkspaceInvitationView" });

export type WorkspaceInvitationView = typeof WorkspaceInvitationView.Type;

export class WorkspaceInvitationManagementRpcs extends RpcGroup.make(
  Rpc.make("workspace-invitation/list-pending", {
    payload: Schema.Void,
    success: Schema.Array(WorkspaceInvitationView),
    error: AuthorizationError,
  }),
  commandRpc(SendWorkspaceInvitationCommand, WorkspaceInvitation),
  commandRpc(ResendWorkspaceInvitationCommand, WorkspaceInvitation),
  commandRpc(RevokeWorkspaceInvitationCommand, WorkspaceInvitation)
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
