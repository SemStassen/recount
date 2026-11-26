import { AcceptWorkspaceInvitationCommand } from "@recount/domain/workspace-invitation";
import { RpcGroup } from "effect/rpc";

import { transactionalUserActionRpc } from "./command-rpc.ts";
import { SessionRpcMiddleware } from "./middleware.ts";

export class WorkspaceInvitationRecipientRpcs extends RpcGroup.make(
  transactionalUserActionRpc(AcceptWorkspaceInvitationCommand)
).middleware(SessionRpcMiddleware) {}
