import type {
  EmailAddress,
  WorkspaceId,
  WorkspaceInvitationId,
} from "@recount/kernel";
import { Effect } from "effect";
import { Reactivity } from "effect/reactivity";

import { AppRpcClient } from "#runtime/app-rpc-client.ts";

import {
  workspaceReactivityKeys,
  workspacesReactivityKeys,
} from "./reactivity-keys.ts";
import { rpcQuery } from "./rpc.ts";
import { inWorkspace, workspaceQuery } from "./workspace-rpc.ts";

const invitationsReactivityKeys = workspaceReactivityKeys("invitations");

export const listPendingWorkspaceInvitationsQuery = workspaceQuery(
  "workspace-invitation/list-pending",
  {
    reactivityKeys: invitationsReactivityKeys,
  }
);

export const sendWorkspaceInvitationMutation = Effect.fn(
  "sendWorkspaceInvitationMutation"
)(function* (workspaceId: WorkspaceId, email: EmailAddress) {
  const appRpcClient = yield* AppRpcClient;

  yield* inWorkspace(
    workspaceId,
    invitationsReactivityKeys,
    appRpcClient("workspace-invitation/send", { email })
  );
});

export const resendWorkspaceInvitationMutation = Effect.fn(
  "resendWorkspaceInvitationMutation"
)(function* (workspaceId: WorkspaceId, id: WorkspaceInvitationId) {
  const appRpcClient = yield* AppRpcClient;

  yield* inWorkspace(
    workspaceId,
    invitationsReactivityKeys,
    appRpcClient("workspace-invitation/resend", { id })
  );
});

export const revokeWorkspaceInvitationMutation = Effect.fn(
  "revokeWorkspaceInvitationMutation"
)(function* (workspaceId: WorkspaceId, id: WorkspaceInvitationId) {
  const appRpcClient = yield* AppRpcClient;

  yield* inWorkspace(
    workspaceId,
    invitationsReactivityKeys,
    appRpcClient("workspace-invitation/revoke", { id })
  );
});

export const getWorkspaceInvitationQuery = rpcQuery("workspace-invitation/get");

export const acceptWorkspaceInvitationMutation = Effect.fn(
  "acceptWorkspaceInvitationMutation"
)(function* (id: WorkspaceInvitationId) {
  const appRpcClient = yield* AppRpcClient;

  return yield* appRpcClient("workspace-invitation/accept", { id }).pipe(
    Reactivity.mutation(workspacesReactivityKeys())
  );
});
