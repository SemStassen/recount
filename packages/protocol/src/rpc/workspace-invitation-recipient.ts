import { Workspace, WorkspaceNotFoundError } from "@recount/domain/workspace";
import {
  WorkspaceInvitationNotFoundError,
  WorkspaceInvitationNotPendingError,
  WorkspaceInvitationExpiredError,
} from "@recount/domain/workspace-invitation";
import { WorkspaceInvitationId, AuthorizationError } from "@recount/kernel";
import { Schema } from "effect";
import { HttpApiError } from "effect/http-api";
import { Rpc, RpcGroup } from "effect/rpc";

import { SessionRpcMiddleware } from "./middleware.ts";

export class WorkspaceInvitationRecipientRpcs extends RpcGroup.make(
  Rpc.make("workspace-invitation/accept", {
    payload: Schema.Struct({ id: WorkspaceInvitationId }),
    success: Schema.Struct({
      workspaceId: Workspace.fields.id,
      workspaceSlug: Workspace.fields.slug,
    }),
    error: Schema.Union([
      AuthorizationError,
      HttpApiError.InternalServerError,
      HttpApiError.BadRequest,
      WorkspaceNotFoundError,
      WorkspaceInvitationNotFoundError,
      WorkspaceInvitationNotPendingError,
      WorkspaceInvitationExpiredError,
    ]),
  })
).middleware(SessionRpcMiddleware) {}
