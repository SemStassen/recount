import { WorkspaceMember } from "@recount/domain/workspace-member";
import { Schema } from "effect";

import { AppRpcClient } from "#runtime/rpc-client.ts";

import { workspaceReactivityKeys } from "./reactivity-keys.ts";
import { workspaceMutation, workspaceQuery } from "./workspace-rpc.ts";

const membersReactivityKeys = workspaceReactivityKeys("members");

const WorkspaceMemberView = Schema.Struct({
  ...WorkspaceMember.fields,
  createdAt: Schema.DateTimeUtc,
});

export type WorkspaceMemberView = typeof WorkspaceMemberView.Type;

export const getSelfWorkspaceMemberQuery = workspaceQuery(
  "v1/workspace-member/get-self",
  { schema: WorkspaceMemberView, reactivityKeys: membersReactivityKeys }
);

export const listWorkspaceMembersQuery = workspaceQuery(
  "v1/workspace-member/list",
  {
    schema: Schema.Array(WorkspaceMemberView),
    reactivityKeys: membersReactivityKeys,
  }
);

export const updateSelfWorkspaceMemberMutation = workspaceMutation(
  AppRpcClient.mutation("v1/workspace-member/update-self"),
  { schema: WorkspaceMember, reactivityKeys: membersReactivityKeys }
);

export const setSelfWorkspaceMemberAvatarMutation = workspaceMutation(
  AppRpcClient.mutation("v1/workspace-member/set-self-avatar"),
  { schema: WorkspaceMember, reactivityKeys: membersReactivityKeys }
);
