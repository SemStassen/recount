import { WorkspaceMember } from "@recount/modules/workspace-member";
import { Schema } from "effect";

import { AppRpcClient } from "#lib/services/rpc-client.ts";

import { workspaceMutation, workspaceQuery } from "./workspace-rpc.ts";

const WorkspaceMemberView = Schema.Struct({
  ...WorkspaceMember.fields,
  createdAt: Schema.DateTimeUtc,
});

export type WorkspaceMemberView = typeof WorkspaceMemberView.Type;

export const getSelfWorkspaceMemberQuery = workspaceQuery(
  "v1/workspace-member/get-self",
  { schema: WorkspaceMemberView }
);

export const listWorkspaceMembersQuery = workspaceQuery(
  "v1/workspace-member/list",
  {
    schema: Schema.Array(WorkspaceMemberView),
  }
);

export const updateSelfWorkspaceMemberMutation = workspaceMutation(
  AppRpcClient.mutation("v1/workspace-member/update-self"),
  { schema: WorkspaceMember }
);
