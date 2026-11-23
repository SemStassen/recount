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
  "workspace-invitation/send",
  { reactivityKeys: invitationsReactivityKeys }
);

export const resendWorkspaceInvitationMutation = workspaceMutation(
  "workspace-invitation/resend",
  { reactivityKeys: invitationsReactivityKeys }
);

export const revokeWorkspaceInvitationMutation = workspaceMutation(
  "workspace-invitation/revoke",
  { reactivityKeys: invitationsReactivityKeys }
);

export const getWorkspaceInvitationQuery = rpcQuery("workspace-invitation/get");

export const acceptWorkspaceInvitationMutation = rpcMutation(
  "workspace-invitation/accept",
  { reactivityKeys: workspacesReactivityKeys() }
);
