import { WorkspaceId, WorkspaceInvitationId } from "@recount/kernel";
import { Schema } from "effect";
import { HttpApiError } from "effect/http-api";
import { Rpc, RpcGroup } from "effect/rpc";

import {
  WorkspaceNotFoundError,
  WorkspaceInvitationNotFoundError,
  WorkspaceInvitationNotPendingError,
  WorkspaceInvitationExpiredError,
} from "./errors.ts";
import { SessionRpcMiddleware } from "./middleware.ts";

export class WorkspaceInvitationRecipientRpcs extends RpcGroup.make(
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
