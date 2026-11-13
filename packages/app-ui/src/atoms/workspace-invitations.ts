import { WorkspaceInvitation } from "@recount/domain/workspace-invitation";
import { WorkspaceId } from "@recount/kernel";
import { Schema } from "effect";

import { AppRpcClient } from "#runtime/rpc-client.ts";

import {
  workspaceReactivityKeys,
  workspacesReactivityKeys,
} from "./reactivity-keys.ts";
import { routeLoaderIdleTtl, rpcMutation, rpcQuery } from "./rpc.ts";
import { workspaceMutation, workspaceQuery } from "./workspace-rpc.ts";

const invitationsReactivityKeys = workspaceReactivityKeys("invitations");

const WorkspaceInvitationView = Schema.Struct({
  ...WorkspaceInvitation.fields,
  createdAt: Schema.DateTimeUtc,
});

export type WorkspaceInvitationView = typeof WorkspaceInvitationView.Type;

export const listPendingWorkspaceInvitationsQuery = workspaceQuery(
  "v1/workspace-invitation/list-pending",
  {
    schema: Schema.Array(WorkspaceInvitationView),
    reactivityKeys: invitationsReactivityKeys,
  }
);

export const inviteWorkspaceMemberMutation = workspaceMutation(
  AppRpcClient.mutation("v1/workspace-invitation/invite"),
  { schema: WorkspaceInvitation, reactivityKeys: invitationsReactivityKeys }
);

export const resendWorkspaceInvitationMutation = workspaceMutation(
  AppRpcClient.mutation("v1/workspace-invitation/resend"),
  { schema: Schema.Void, reactivityKeys: invitationsReactivityKeys }
);

export const revokeWorkspaceInvitationMutation = workspaceMutation(
  AppRpcClient.mutation("v1/workspace-invitation/revoke"),
  { schema: Schema.Void, reactivityKeys: invitationsReactivityKeys }
);

export const getWorkspaceInvitationQuery = rpcQuery(
  "v1/workspace-invitation/get",
  {
    schema: Schema.Struct({
      ...WorkspaceInvitation.fields,
      workspaceName: Schema.String,
    }),
    idleTTL: routeLoaderIdleTtl,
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
