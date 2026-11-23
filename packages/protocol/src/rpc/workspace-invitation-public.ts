import { Workspace } from "@recount/domain/workspace";
import {
  WorkspaceInvitation,
  WorkspaceInvitationNotFoundError,
} from "@recount/domain/workspace-invitation";
import { WorkspaceInvitationId } from "@recount/kernel";
import { Schema } from "effect";
import { Rpc, RpcGroup } from "effect/rpc";

export class WorkspaceInvitationPublicRpcs extends RpcGroup.make(
  Rpc.make("workspace-invitation/get", {
    payload: Schema.Struct({ id: WorkspaceInvitationId }),
    success: Schema.Struct({
      ...WorkspaceInvitation.fields,
      workspaceName: Workspace.fields.name,
    }),
    error: WorkspaceInvitationNotFoundError,
  })
) {}
