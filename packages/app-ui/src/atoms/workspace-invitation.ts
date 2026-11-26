import { Effect } from "effect";

import { AppRpcClient } from "#runtime/app-rpc-client.ts";

import {
  workspaceReactivityKeys,
  workspacesReactivityKeys,
} from "./reactivity-keys.ts";
import { rpcMutation, rpcQuery } from "./rpc.ts";
import type { RpcPayload } from "./rpc.ts";
import { workspaceQuery } from "./workspace-rpc.ts";

export const listPendingWorkspaceInvitationsQuery = workspaceQuery(
  "workspace-invitation/list-pending",
  {
    reactivityKeys: workspaceReactivityKeys("invitations"),
  }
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
