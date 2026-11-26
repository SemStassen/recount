import { AppRpcClient } from "#runtime/app-rpc-client.ts";

import {
  workspaceReactivityKeys,
  workspacesReactivityKeys,
} from "./reactivity-keys.ts";
import { rpcMutation, rpcQuery } from "./rpc.ts";
import { workspaceMutation, workspaceQuery } from "./workspace-rpc.ts";

const invitationsReactivityKeys = workspaceReactivityKeys("invitations");

export const listPendingWorkspaceInvitationsQuery = workspaceQuery(
  "workspace-invitation/list-pending",
  {
    reactivityKeys: invitationsReactivityKeys,
  }
);

export const sendWorkspaceInvitationMutation = workspaceMutation(
  () => AppRpcClient.mutation("workspace-invitation/SendWorkspaceInvitation"),
  { reactivityKeys: invitationsReactivityKeys }
);

export const resendWorkspaceInvitationMutation = workspaceMutation(
  () => AppRpcClient.mutation("workspace-invitation/ResendWorkspaceInvitation"),
  { reactivityKeys: invitationsReactivityKeys }
);

export const revokeWorkspaceInvitationMutation = workspaceMutation(
  () => AppRpcClient.mutation("workspace-invitation/RevokeWorkspaceInvitation"),
  { reactivityKeys: invitationsReactivityKeys }
);

export const getWorkspaceInvitationQuery = rpcQuery("workspace-invitation/get");

export const acceptWorkspaceInvitationMutation = rpcMutation(
  AppRpcClient.mutation("workspace-invitation/AcceptWorkspaceInvitation"),
  {
    reactivityKeys: workspacesReactivityKeys(),
  }
);
