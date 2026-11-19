import { EmailAddress, WorkspaceInvitationId } from "@recount/kernel";
import { Schema } from "effect";
import { HttpApiError } from "effect/http-api";
import { Rpc, RpcGroup } from "effect/rpc";

import {
  WorkspaceInvitationAlreadyMemberError,
  WorkspaceInvitationNotFoundError,
  WorkspaceInvitationNotPendingError,
} from "./errors.ts";
import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";
import { RpcV1WorkspaceInvitation } from "./workspace-invitation.ts";

export class WorkspaceInvitationManagementRpcs extends RpcGroup.make(
  Rpc.make("v1/workspace-invitation/list-pending", {
    payload: Schema.Void,
    success: Schema.Array(
      Schema.Struct({
        ...RpcV1WorkspaceInvitation.fields,
        createdAt: Schema.DateTimeUtc,
      })
    ),
    error: Schema.Union([
      HttpApiError.Forbidden,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("v1/workspace-invitation/send", {
    payload: Schema.Struct({ email: EmailAddress }),
    success: RpcV1WorkspaceInvitation,
    error: Schema.Union([
      HttpApiError.BadRequest,
      WorkspaceInvitationAlreadyMemberError,
      HttpApiError.Forbidden,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("v1/workspace-invitation/resend", {
    payload: Schema.Struct({ id: WorkspaceInvitationId }),
    success: RpcV1WorkspaceInvitation,
    error: Schema.Union([
      HttpApiError.BadRequest,
      WorkspaceInvitationNotFoundError,
      WorkspaceInvitationNotPendingError,
      HttpApiError.Forbidden,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("v1/workspace-invitation/revoke", {
    payload: Schema.Struct({ id: WorkspaceInvitationId }),
    success: RpcV1WorkspaceInvitation,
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
