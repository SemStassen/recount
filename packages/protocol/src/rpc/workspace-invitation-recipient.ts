import { Workspace } from "@recount/domain/workspace";
import { AcceptWorkspaceInvitationCommand } from "@recount/domain/workspace-invitation";
import { Schema } from "effect";
import { Rpc, RpcGroup } from "effect/rpc";

import { SessionRpcMiddleware } from "./middleware.ts";

export class WorkspaceInvitationRecipientRpcs extends RpcGroup.make(
  Rpc.make(AcceptWorkspaceInvitationCommand.tag, {
    payload: AcceptWorkspaceInvitationCommand,
    success: Schema.Struct({
      workspaceId: Workspace.fields.id,
      workspaceSlug: Workspace.fields.slug,
    }),
    error: AcceptWorkspaceInvitationCommand.error,
  })
).middleware(SessionRpcMiddleware) {}
