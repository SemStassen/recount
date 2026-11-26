import {
  workspaceReactivityKeys,
  workspacesReactivityKeys,
} from "./reactivity-keys.ts";
import { rpcMutation, rpcQuery } from "./rpc.ts";
import { workspaceQuery } from "./workspace-rpc.ts";

export const listPendingWorkspaceInvitationsQuery = workspaceQuery(
  "workspace-invitation/list-pending",
  {
    reactivityKeys: workspaceReactivityKeys("invitations"),
  }
);

export const getWorkspaceInvitationQuery = rpcQuery("workspace-invitation/get");

export const acceptWorkspaceInvitationMutation = rpcMutation(
  "workspace-invitation/AcceptWorkspaceInvitation",
  { reactivityKeys: workspacesReactivityKeys() }
);
