import { Workspace } from "@recount/domain/workspace";
import { AcceptWorkspaceInvitationCommand } from "@recount/domain/workspace-invitation";
import { Schema } from "effect";
import { RpcGroup } from "effect/rpc";

import { transactionalUserActionRpc } from "./command-rpc.ts";
import { SessionRpcMiddleware } from "./middleware.ts";

export class WorkspaceInvitationRecipientRpcs extends RpcGroup.make(
  transactionalUserActionRpc(
    AcceptWorkspaceInvitationCommand,
    Schema.Struct({
      workspaceId: Workspace.fields.id,
      workspaceSlug: Workspace.fields.slug,
    })
  )
).middleware(SessionRpcMiddleware) {}
