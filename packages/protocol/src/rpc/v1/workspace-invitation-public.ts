import { Workspace } from "@recount/domain/workspace";
import { WorkspaceInvitationId } from "@recount/kernel";
import { Schema } from "effect";
import { HttpApiError } from "effect/http-api";
import { Rpc, RpcGroup } from "effect/rpc";

import { WorkspaceInvitationNotFoundError } from "./errors.ts";
import { RpcV1WorkspaceInvitation } from "./workspace-invitation.ts";

export class WorkspaceInvitationPublicRpcs extends RpcGroup.make(
  Rpc.make("v1/workspace-invitation/get", {
    payload: Schema.Struct({ id: WorkspaceInvitationId }),
    success: Schema.Struct({
      ...RpcV1WorkspaceInvitation.fields,
      workspaceName: Workspace.fields.name,
    }),
    error: Schema.Union([
      HttpApiError.InternalServerError,
      WorkspaceInvitationNotFoundError,
    ]),
  })
) {}
