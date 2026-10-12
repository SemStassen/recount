import {
  WorkspaceId,
  WorkspaceInvitationId,
  EmailAddress,
} from "@recount/kernel";
import { Schema } from "effect";
import { HttpApiError } from "effect/http-api";
import { Rpc, RpcGroup } from "effect/rpc";

import {
  WorkspaceNotFoundError,
  WorkspaceInvitationNotFoundError,
  WorkspaceInvitationNotPendingError,
  WorkspaceInvitationExpiredError,
  WorkspaceInvitationAlreadyMemberError,
} from "./errors.ts";
import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

const WorkspaceInvitation = Schema.Struct({
  id: WorkspaceInvitationId,
  workspaceId: WorkspaceId,
  email: EmailAddress,
  status: Schema.Literals(["pending", "accepted", "cancelled"]),
  expiresAt: Schema.DateTimeUtc,
});

export class WorkspaceInvitationManagementRpcs extends RpcGroup.make(
  Rpc.make("v1/workspace-invitation/list-pending", {
    payload: Schema.Void,
    success: Schema.Array(
      Schema.Struct({
        ...WorkspaceInvitation.fields,
        createdAt: Schema.DateTimeUtc,
      })
    ),
    error: HttpApiError.InternalServerError,
  }),
  Rpc.make("v1/workspace-invitation/invite", {
    payload: Schema.Struct({ email: EmailAddress }),
    success: WorkspaceInvitation,
    error: Schema.Union([
      HttpApiError.BadRequest,
      WorkspaceInvitationAlreadyMemberError,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("v1/workspace-invitation/cancel", {
    payload: Schema.Struct({ id: WorkspaceInvitationId }),
    success: Schema.Void,
    error: Schema.Union([
      HttpApiError.BadRequest,
      WorkspaceInvitationNotFoundError,
      WorkspaceInvitationNotPendingError,
      HttpApiError.InternalServerError,
    ]),
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}

export class WorkspaceInvitationRecipientRpcs extends RpcGroup.make(
  Rpc.make("v1/workspace-invitation/get", {
    payload: Schema.Struct({ id: WorkspaceInvitationId }),
    success: Schema.Struct({
      ...WorkspaceInvitation.fields,
      workspaceName: Schema.String,
    }),
    error: Schema.Union([
      HttpApiError.InternalServerError,
      WorkspaceInvitationNotFoundError,
    ]),
  }),
  Rpc.make("v1/workspace-invitation/accept", {
    payload: Schema.Struct({ id: WorkspaceInvitationId }),
    success: Schema.Struct({
      workspaceId: WorkspaceId,
      workspaceSlug: Schema.String,
    }),
    error: Schema.Union([
      HttpApiError.Forbidden,
      HttpApiError.InternalServerError,
      HttpApiError.BadRequest,
      WorkspaceNotFoundError,
      WorkspaceInvitationNotFoundError,
      WorkspaceInvitationNotPendingError,
      WorkspaceInvitationExpiredError,
    ]),
  })
).middleware(SessionRpcMiddleware) {}
