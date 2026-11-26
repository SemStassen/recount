import { Effect } from "effect";

import { AppRpcClient } from "#runtime/app-rpc-client.ts";

import {
  workspaceReactivityKeys,
  workspacesReactivityKeys,
} from "./reactivity-keys.ts";
import { rpcMutation, rpcQuery } from "./rpc.ts";
import type { RpcPayload } from "./rpc.ts";
import { workspaceMutation, workspaceQuery } from "./workspace-rpc.ts";

const invitationsReactivityKeys = workspaceReactivityKeys("invitations");

export const listPendingWorkspaceInvitationsQuery = workspaceQuery(
  "workspace-invitation/list-pending",
  {
    reactivityKeys: invitationsReactivityKeys,
  }
);

export const sendWorkspaceInvitationMutation = workspaceMutation(
  (
    payload: RpcPayload<"workspace-invitation/SendWorkspaceInvitation">,
    options
  ) =>
    Effect.gen(function* () {
      const appRpcClient = yield* AppRpcClient;

      return yield* appRpcClient(
        "workspace-invitation/SendWorkspaceInvitation",
        payload,
        options
      );
    }),
  { reactivityKeys: invitationsReactivityKeys }
);

export const resendWorkspaceInvitationMutation = workspaceMutation(
  (
    payload: RpcPayload<"workspace-invitation/ResendWorkspaceInvitation">,
    options
  ) =>
    Effect.gen(function* () {
      const appRpcClient = yield* AppRpcClient;

      return yield* appRpcClient(
        "workspace-invitation/ResendWorkspaceInvitation",
        payload,
        options
      );
    }),
  { reactivityKeys: invitationsReactivityKeys }
);

export const revokeWorkspaceInvitationMutation = workspaceMutation(
  (
    payload: RpcPayload<"workspace-invitation/RevokeWorkspaceInvitation">,
    options
  ) =>
    Effect.gen(function* () {
      const appRpcClient = yield* AppRpcClient;

      return yield* appRpcClient(
        "workspace-invitation/RevokeWorkspaceInvitation",
        payload,
        options
      );
    }),
  { reactivityKeys: invitationsReactivityKeys }
);

export const getWorkspaceInvitationQuery = rpcQuery("workspace-invitation/get");

export const acceptWorkspaceInvitationMutation = rpcMutation(
  (
    payload: RpcPayload<"workspace-invitation/AcceptWorkspaceInvitation">,
    options
  ) =>
    Effect.gen(function* () {
      const appRpcClient = yield* AppRpcClient;

      return yield* appRpcClient(
        "workspace-invitation/AcceptWorkspaceInvitation",
        payload,
        options
      );
    }),
  {
    reactivityKeys: workspacesReactivityKeys(),
  }
);
