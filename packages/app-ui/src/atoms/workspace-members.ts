import {
  ActiveWorkspaceMember,
  InactiveWorkspaceMember,
} from "@recount/domain/workspace-member";
import { EmailAddress, HttpUrlString } from "@recount/kernel";
import type { WorkspaceId, WorkspaceRole } from "@recount/kernel";
import { Effect, Schema, Struct } from "effect";
import { Atom } from "effect/reactivity";

import { AppRpcClient } from "#runtime/rpc-client.ts";

import {
  workspaceReactivityKeys,
  workspacesReactivityKeys,
} from "./reactivity-keys.ts";
import { workspaceMutation, workspaceQuery } from "./workspace-rpc.ts";

const membersReactivityKeys = workspaceReactivityKeys("members");

const WorkspaceMemberViewFields = Schema.Struct({
  avatarUrl: Schema.NullOr(HttpUrlString),
  createdAt: Schema.DateTimeUtc,
});

const ActiveWorkspaceMemberView = Schema.Struct({
  ...Struct.omit(ActiveWorkspaceMember.fields, ["avatarFileId"]),
  ...WorkspaceMemberViewFields.fields,
});

const InactiveWorkspaceMemberView = Schema.Struct({
  ...Struct.omit(InactiveWorkspaceMember.fields, ["avatarFileId"]),
  emails: Schema.Array(EmailAddress),
  ...WorkspaceMemberViewFields.fields,
});

const WorkspaceMemberView = Schema.Union([
  ActiveWorkspaceMemberView,
  InactiveWorkspaceMemberView,
]);

export type ActiveWorkspaceMemberView = typeof ActiveWorkspaceMemberView.Type;

export type InactiveWorkspaceMemberView =
  typeof InactiveWorkspaceMemberView.Type;

export type WorkspaceMemberView = typeof WorkspaceMemberView.Type;

export const getSelfWorkspaceMemberQuery = workspaceQuery(
  "v1/workspace-member/get-self",
  { schema: ActiveWorkspaceMemberView, reactivityKeys: membersReactivityKeys }
);

export const listWorkspaceMembersQuery = workspaceQuery(
  "v1/workspace-member/list",
  {
    schema: Schema.Array(WorkspaceMemberView),
    reactivityKeys: membersReactivityKeys,
  }
);

export const removeWorkspaceMemberMutation = workspaceMutation(
  AppRpcClient.mutation("v1/workspace-member/remove"),
  { schema: Schema.Void, reactivityKeys: membersReactivityKeys }
);

export const leaveWorkspaceMutation = workspaceMutation(
  AppRpcClient.mutation("v1/workspace-member/leave"),
  {
    schema: Schema.Void,
    reactivityKeys: (workspaceId) => [
      ...workspacesReactivityKeys(),
      ...membersReactivityKeys(workspaceId),
    ],
  }
);

export const developerRoleOverrideAtom = Atom.make<WorkspaceRole | null>(
  null
).pipe(Atom.keepAlive);

/** The role the UI decides by. The server always checks the real role. */
export const getWorkspaceRoleQuery = Atom.family((workspaceId: WorkspaceId) =>
  Atom.make(
    Effect.fnUntraced(function* (get) {
      const roleOverride = get(developerRoleOverrideAtom);

      if (roleOverride !== null) {
        return roleOverride;
      }

      const { role } = yield* get.result(
        getSelfWorkspaceMemberQuery(workspaceId)
      );

      return role;
    })
  )
);
