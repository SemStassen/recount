import {
  WorkspaceInvitation,
  WorkspaceInvitationAlreadyMemberError,
  WorkspaceInvitationNotFoundError,
  WorkspaceInvitationNotPendingError,
} from "@recount/domain/workspace-invitation";
import {
  EmailAddress,
  WorkspaceInvitationId,
  AuthorizationError,
} from "@recount/kernel";
import { Schema } from "effect";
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
    payload: Schema.Struct({ email: EmailAddress }),
    success: WorkspaceInvitation,
    error: Schema.Union([
      WorkspaceInvitationAlreadyMemberError,
      AuthorizationError,
    ]),
  }),
  Rpc.make("workspace-invitation/resend", {
    payload: Schema.Struct({ id: WorkspaceInvitationId }),
    success: WorkspaceInvitation,
    error: Schema.Union([
      WorkspaceInvitationNotFoundError,
      WorkspaceInvitationNotPendingError,
      AuthorizationError,
    ]),
  }),
  Rpc.make("workspace-invitation/revoke", {
    payload: Schema.Struct({ id: WorkspaceInvitationId }),
    success: WorkspaceInvitation,
    error: Schema.Union([
      WorkspaceInvitationNotFoundError,
      WorkspaceInvitationNotPendingError,
      AuthorizationError,
    ]),
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
