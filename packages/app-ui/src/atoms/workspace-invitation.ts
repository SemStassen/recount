import { AppRpcClient } from "#runtime/app-rpc-client.ts";

import {
  workspaceReactivityKeys,
  workspacesReactivityKeys,
} from "./reactivity-keys.ts";
import { rpcMutation, rpcQuery } from "./rpc.ts";
import type { RpcSuccess } from "./rpc.ts";
import { workspaceMutation, workspaceQuery } from "./workspace-rpc.ts";

const invitationsReactivityKeys = workspaceReactivityKeys("invitations");

export type WorkspaceInvitationView =
  RpcSuccess<"v1/workspace-invitation/list-pending">[number];

export const listPendingWorkspaceInvitationsQuery = workspaceQuery(
  "v1/workspace-invitation/list-pending",
  {
    reactivityKeys: invitationsReactivityKeys,
  }
);

export const sendWorkspaceInvitationMutation = workspaceMutation(
  AppRpcClient.mutation("v1/workspace-invitation/send"),
  { reactivityKeys: invitationsReactivityKeys }
);

export const resendWorkspaceInvitationMutation = workspaceMutation(
  AppRpcClient.mutation("v1/workspace-invitation/resend"),
  { reactivityKeys: invitationsReactivityKeys }
);

export const revokeWorkspaceInvitationMutation = workspaceMutation(
  AppRpcClient.mutation("v1/workspace-invitation/revoke"),
  { reactivityKeys: invitationsReactivityKeys }
);

export const getWorkspaceInvitationQuery = rpcQuery(
  "v1/workspace-invitation/get"
);

export const acceptWorkspaceInvitationMutation = rpcMutation(
  AppRpcClient.mutation("v1/workspace-invitation/accept"),
  {
    reactivityKeys: workspacesReactivityKeys(),
  }
);
