import { WorkspaceMember } from "@recount/domain/workspace-member";
import { HttpUrlString } from "@recount/kernel";
import { Schema, Struct } from "effect";

import { workspaceReactivityKeys } from "./reactivity-keys.ts";
import { workspaceQuery } from "./workspace-rpc.ts";

const membersReactivityKeys = workspaceReactivityKeys("members");

const WorkspaceMemberView = Schema.Struct({
  ...Struct.omit(WorkspaceMember.fields, ["avatarFileId"]),
  avatarUrl: Schema.NullOr(HttpUrlString),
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
