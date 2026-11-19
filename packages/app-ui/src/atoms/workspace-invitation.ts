import { WorkspaceInvitation } from "@recount/domain/workspace-invitation";
import { WorkspaceId } from "@recount/kernel";
import type { WorkspaceInvitationId } from "@recount/kernel";
import { Effect, Schema } from "effect";
import { Reactivity } from "effect/reactivity";

import { AppRpcClient } from "#runtime/app-rpc-client.ts";

import {
  workspaceReactivityKeys,
  workspacesReactivityKeys,
} from "./reactivity-keys.ts";
import { rpcMutation, rpcQuery } from "./rpc.ts";
import {
  workspaceHeaders,
  workspaceMutation,
  workspaceQuery,
} from "./workspace-rpc.ts";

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

export const sendWorkspaceInvitationMutation = workspaceMutation(
  AppRpcClient.mutation("v1/workspace-invitation/send"),
  { schema: WorkspaceInvitation, reactivityKeys: invitationsReactivityKeys }
);

export const resendWorkspaceInvitationMutation = Effect.fn(
  "resendWorkspaceInvitationMutation"
)(function* (workspaceId: WorkspaceId, id: WorkspaceInvitationId) {
  const appRpcClient = yield* AppRpcClient;

  yield* appRpcClient(
    "v1/workspace-invitation/resend",
    { id },
    { headers: workspaceHeaders(workspaceId) }
  ).pipe(Reactivity.mutation(invitationsReactivityKeys(workspaceId)));
});

export const revokeWorkspaceInvitationMutation = Effect.fn(
  "revokeWorkspaceInvitationMutation"
)(function* (workspaceId: WorkspaceId, id: WorkspaceInvitationId) {
  const appRpcClient = yield* AppRpcClient;

  yield* appRpcClient(
    "v1/workspace-invitation/revoke",
    { id },
    { headers: workspaceHeaders(workspaceId) }
  ).pipe(Reactivity.mutation(invitationsReactivityKeys(workspaceId)));
});

export const getWorkspaceInvitationQuery = rpcQuery(
  "v1/workspace-invitation/get",
  {
    schema: Schema.Struct({
      ...WorkspaceInvitation.fields,
      workspaceName: Schema.String,
    }),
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
