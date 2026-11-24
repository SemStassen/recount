import {
  ResendWorkspaceInvitationCommand,
  RevokeWorkspaceInvitationCommand,
  SendWorkspaceInvitationCommand,
  WorkspaceInvitation,
} from "@recount/domain/workspace-invitation";
import { AuthorizationError, commandRejections } from "@recount/kernel";
import { Schema, Struct } from "effect";
import { Rpc, RpcGroup } from "effect/rpc";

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
  Rpc.make("workspace-invitation/send", {
    payload: Schema.Struct(
      Struct.omit(SendWorkspaceInvitationCommand.fields.input.fields, ["id"])
    ),
    success: WorkspaceInvitation,
    error: Schema.Union(commandRejections(SendWorkspaceInvitationCommand)),
  }),
  Rpc.make("workspace-invitation/resend", {
    payload: ResendWorkspaceInvitationCommand.fields.input,
    success: WorkspaceInvitation,
    error: Schema.Union(commandRejections(ResendWorkspaceInvitationCommand)),
  }),
  Rpc.make("workspace-invitation/revoke", {
    payload: RevokeWorkspaceInvitationCommand.fields.input,
    success: WorkspaceInvitation,
    error: Schema.Union(commandRejections(RevokeWorkspaceInvitationCommand)),
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
