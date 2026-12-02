import {
  workspaceReactivityKeys,
  workspacesReactivityKeys,
} from "./reactivity-keys.ts";
import { userRequest, userQuery, workspaceQuery } from "./rpc.ts";

export const listPendingWorkspaceInvitationsQuery = workspaceQuery(
  "workspace-invitation/list-pending",
  {
    reactivityKeys: workspaceReactivityKeys("invitations"),
  }
);

export const getWorkspaceInvitationQuery = userQuery(
  "workspace-invitation/get"
);

export const acceptWorkspaceInvitationRequest = userRequest(
  "workspace-invitation/accept",
  { reactivityKeys: workspacesReactivityKeys() }
);
