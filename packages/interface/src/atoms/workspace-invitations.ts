import { WorkspaceId } from "@recount/kernel";
import { WorkspaceInvitation } from "@recount/modules/workspace-invitation";
import { Schema } from "effect";

import { AppRpcClient } from "#lib/services/rpc-client.ts";

import { workspacesReactivityKeys } from "./reactivity-keys.ts";
import { rpcMutation, rpcQuery } from "./rpc.ts";
import { workspaceMutation, workspaceQuery } from "./workspace-rpc.ts";

const WorkspaceInvitationView = Schema.Struct({
  ...WorkspaceInvitation.fields,
  createdAt: Schema.DateTimeUtc,
});

export type WorkspaceInvitationView = typeof WorkspaceInvitationView.Type;

export const listPendingWorkspaceInvitationsQuery = workspaceQuery(
  "v1/workspace-invitation/list-pending",
  { schema: Schema.Array(WorkspaceInvitationView) }
);

export const inviteWorkspaceMemberMutation = workspaceMutation(
  AppRpcClient.mutation("v1/workspace-invitation/invite"),
  { schema: WorkspaceInvitation }
);

export const revokeWorkspaceInvitationMutation = workspaceMutation(
  AppRpcClient.mutation("v1/workspace-invitation/revoke"),
  { schema: Schema.Void }
);

export const getWorkspaceInvitationQuery = rpcQuery(
  "v1/workspace-invitation/get",
  {
    schema: Schema.Struct({
      ...WorkspaceInvitation.fields,
      workspaceName: Schema.String,
    }),
  }
);

export const acceptWorkspaceInvitationMutation = rpcMutation(
  AppRpcClient.mutation("v1/workspace-invitation/accept"),
  {
    schema: Schema.Struct({
      workspaceId: WorkspaceId,
      workspaceSlug: Schema.String,
    }),
    reactivityKeys: workspacesReactivityKeys(),
  }
);
