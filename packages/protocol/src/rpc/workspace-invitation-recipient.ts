import { Workspace, WorkspaceNotFoundError } from "@recount/domain/workspace";
import {
  AcceptWorkspaceInvitationCommand,
  WorkspaceInvitationNotFoundError,
  WorkspaceInvitationNotPendingError,
  WorkspaceInvitationExpiredError,
} from "@recount/domain/workspace-invitation";
import { AuthorizationError } from "@recount/kernel";
import { Schema } from "effect";
import { Rpc, RpcGroup } from "effect/rpc";

import { SessionRpcMiddleware } from "./middleware.ts";

export class WorkspaceInvitationRecipientRpcs extends RpcGroup.make(
  Rpc.make("workspace-invitation/accept", {
    payload: AcceptWorkspaceInvitationCommand,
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
    ]),
  })
).middleware(SessionRpcMiddleware) {}
