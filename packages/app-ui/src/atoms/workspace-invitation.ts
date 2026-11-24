import {
  ResendWorkspaceInvitationCommand,
  RevokeWorkspaceInvitationCommand,
  SendWorkspaceInvitationCommand,
} from "@recount/domain/workspace-invitation";

import { AppRpcClient } from "#runtime/app-rpc-client.ts";
import { commandMutation } from "#sync/command-mutation.ts";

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

export const sendWorkspaceInvitationMutation = commandMutation(
  SendWorkspaceInvitationCommand
);

export const resendWorkspaceInvitationMutation = commandMutation(
  ResendWorkspaceInvitationCommand
);

export const revokeWorkspaceInvitationMutation = commandMutation(
  RevokeWorkspaceInvitationCommand
);

export const getWorkspaceInvitationQuery = rpcQuery("workspace-invitation/get");

export const acceptWorkspaceInvitationMutation = rpcMutation(
  AppRpcClient.mutation("workspace-invitation/AcceptWorkspaceInvitation"),
  {
    reactivityKeys: workspacesReactivityKeys(),
  }
);
