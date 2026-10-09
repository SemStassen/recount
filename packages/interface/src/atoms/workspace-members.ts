import { WorkspaceMember } from "@recount/modules/workspace-member";
import { Schema } from "effect";

import { workspaceQuery } from "./workspace-rpc.ts";

const WorkspaceMemberView = Schema.Struct({
  ...WorkspaceMember.fields,
  createdAt: Schema.DateTimeUtc,
});

export type WorkspaceMemberView = typeof WorkspaceMemberView.Type;

export const listWorkspaceMembersQuery = workspaceQuery(
  "v1/workspace-member/list",
  {
    schema: Schema.Array(WorkspaceMemberView),
  }
);
