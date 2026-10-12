import { WorkspaceInvitation } from "@recount/modules/workspace-invitation";
import { Schema } from "effect";

import { AppRpcClient } from "#lib/services/rpc-client.ts";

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
