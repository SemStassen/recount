import {
  WorkspaceInvitationAlreadyMemberError,
  WorkspaceInvitationNotFoundError,
  WorkspaceInvitationNotPendingError,
} from "@recount/domain/workspace-invitation";
import { EmailAddress, WorkspaceInvitationId } from "@recount/kernel";
import { Schema } from "effect";
import { HttpApiError } from "effect/http-api";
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
    error: Schema.Union([
      HttpApiError.Forbidden,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("workspace-invitation/send", {
    payload: Schema.Struct({ email: EmailAddress }),
    success: RpcWorkspaceInvitation,
    error: Schema.Union([
      HttpApiError.BadRequest,
      WorkspaceInvitationAlreadyMemberError,
      HttpApiError.Forbidden,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("workspace-invitation/resend", {
    payload: Schema.Struct({ id: WorkspaceInvitationId }),
    success: RpcWorkspaceInvitation,
    error: Schema.Union([
      HttpApiError.BadRequest,
      WorkspaceInvitationNotFoundError,
      WorkspaceInvitationNotPendingError,
      HttpApiError.Forbidden,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("workspace-invitation/revoke", {
    payload: Schema.Struct({ id: WorkspaceInvitationId }),
    success: RpcWorkspaceInvitation,
    error: Schema.Union([
      HttpApiError.BadRequest,
      WorkspaceInvitationNotFoundError,
      WorkspaceInvitationNotPendingError,
      HttpApiError.Forbidden,
      HttpApiError.InternalServerError,
    ]),
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
