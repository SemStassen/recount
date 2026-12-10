import { ActiveWorkspaceMember } from "@recount/domain/workspace-member";
import { Effect, Schema, Struct } from "effect";
import { Tool } from "effect/ai";

import { WorkspaceMemberQueries } from "#capabilities/workspace-member";

import {
  makeMcpToolDefinition,
  readAnnotations,
} from "../mcp-tool-definition.ts";

const hiddenWorkspaceMemberFields = [
  "avatarFileId",
  "status",
  "userId",
] as const;

const McpWorkspaceMember = Schema.Struct({
  ...Struct.omit(ActiveWorkspaceMember.fields, hiddenWorkspaceMemberFields),
  createdAt: Schema.DateTimeUtc,
});

export const workspaceMemberTools = {
  get_self_workspace_member: makeMcpToolDefinition({
    name: "get_self_workspace_member",
    title: "Get Current Workspace Member",
    description: "Get the authenticated Workspace Member for this Workspace.",
    permissions: ["workspace-member:read"],
    annotations: readAnnotations,
    parameters: Tool.EmptyParams,
    success: McpWorkspaceMember,
    run: Effect.fnUntraced(function* () {
      const workspaceMemberQueries = yield* WorkspaceMemberQueries;
      const workspaceMember = yield* workspaceMemberQueries.getSelf;

      return Struct.omit(workspaceMember, hiddenWorkspaceMemberFields);
    }),
  }),

  list_workspace_members: makeMcpToolDefinition({
    name: "list_workspace_members",
    title: "List Workspace Members",
    description: "List all active Workspace Members in the Workspace.",
    permissions: ["workspace-member:read"],
    annotations: readAnnotations,
    parameters: Tool.EmptyParams,
    success: Schema.Struct({
      workspaceMembers: Schema.Array(McpWorkspaceMember),
    }),
    run: Effect.fnUntraced(function* () {
      const workspaceMemberQueries = yield* WorkspaceMemberQueries;
      const workspaceMembers = yield* workspaceMemberQueries.list;

      return {
        workspaceMembers: workspaceMembers.flatMap((workspaceMember) =>
          workspaceMember.status === "active"
            ? [Struct.omit(workspaceMember, hiddenWorkspaceMemberFields)]
            : []
        ),
      };
    }),
  }),
} as const;
