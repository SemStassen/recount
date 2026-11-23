import {
  ResendWorkspaceInvitationCommand,
  RevokeWorkspaceInvitationCommand,
  WorkspaceInvitationAlreadyMemberError,
  WorkspaceInvitationNotFoundError,
  WorkspaceInvitationNotPendingError,
} from "@recount/domain/workspace-invitation";
import { EmailAddress, AuthorizationError } from "@recount/kernel";
import { Schema } from "effect";
import { Rpc, RpcGroup } from "effect/rpc";

import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";
import { RpcWorkspaceInvitation } from "./workspace-invitation.ts";

export const WorkspaceInvitationView = Schema.Struct({
  ...RpcWorkspaceInvitation.fields,
  createdAt: Schema.DateTimeUtc,
}).annotate({ identifier: "RpcWorkspaceInvitationView" });

export type WorkspaceInvitationView = typeof WorkspaceInvitationView.Type;

export class WorkspaceInvitationManagementRpcs extends RpcGroup.make(
  Rpc.make("workspace-invitation/list-pending", {
    payload: Schema.Void,
    success: Schema.Array(WorkspaceInvitationView),
    error: AuthorizationError,
  }),
  Rpc.make("workspace-invitation/send", {
    payload: Schema.Struct({ email: EmailAddress }),
    success: RpcWorkspaceInvitation,
    error: Schema.Union([
      WorkspaceInvitationAlreadyMemberError,
      AuthorizationError,
    ]),
  }),
  Rpc.make("workspace-invitation/resend", {
    payload: ResendWorkspaceInvitationCommand.fields.input,
    success: RpcWorkspaceInvitation,
    error: Schema.Union([
      WorkspaceInvitationNotFoundError,
      WorkspaceInvitationNotPendingError,
      AuthorizationError,
    ]),
  }),
  Rpc.make("workspace-invitation/revoke", {
    payload: RevokeWorkspaceInvitationCommand.fields.input,
    success: RpcWorkspaceInvitation,
    error: Schema.Union([
      WorkspaceInvitationNotFoundError,
      WorkspaceInvitationNotPendingError,
      AuthorizationError,
    ]),
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
