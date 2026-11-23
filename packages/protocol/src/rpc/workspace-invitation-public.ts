import { Workspace } from "@recount/domain/workspace";
import { WorkspaceInvitationNotFoundError } from "@recount/domain/workspace-invitation";
import { WorkspaceInvitationId } from "@recount/kernel";
import { Schema } from "effect";
import { HttpApiError } from "effect/http-api";
import { Rpc, RpcGroup } from "effect/rpc";

import { RpcWorkspaceInvitation } from "./workspace-invitation.ts";

export class WorkspaceInvitationPublicRpcs extends RpcGroup.make(
  Rpc.make("workspace-invitation/get", {
    payload: Schema.Struct({ id: WorkspaceInvitationId }),
    success: Schema.Struct({
      ...RpcWorkspaceInvitation.fields,
      workspaceName: Workspace.fields.name,
    }),
    error: Schema.Union([
      HttpApiError.InternalServerError,
      WorkspaceInvitationNotFoundError,
    ]),
  })
) {}
