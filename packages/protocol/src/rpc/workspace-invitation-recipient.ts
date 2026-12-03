import { Workspace, WorkspaceNotFoundError } from "@recount/domain/workspace";
import {
  WorkspaceInvitationExpiredError,
  WorkspaceInvitationNotFoundError,
  WorkspaceInvitationNotPendingError,
} from "@recount/domain/workspace-invitation";
import {
  AuthorizationError,
  WorkspaceBusyError,
  WorkspaceInvitationId,
} from "@recount/kernel";
import { Schema } from "effect";
import { Rpc, RpcGroup } from "effect/rpc";

import { SessionRpcMiddleware } from "./middleware.ts";

export class WorkspaceInvitationRecipientRpcs extends RpcGroup.make(
  Rpc.make("workspace-invitation/accept", {
    payload: Schema.Struct({ workspaceInvitationId: WorkspaceInvitationId }),
    success: Schema.Struct({
      workspaceId: Workspace.fields.id,
      workspaceSlug: Workspace.fields.slug,
    }),
    error: Schema.Union([
      AuthorizationError,
      WorkspaceNotFoundError,
      WorkspaceInvitationNotFoundError,
      WorkspaceInvitationNotPendingError,
      WorkspaceInvitationExpiredError,
      WorkspaceBusyError,
    ]),
  })
).middleware(SessionRpcMiddleware) {}
