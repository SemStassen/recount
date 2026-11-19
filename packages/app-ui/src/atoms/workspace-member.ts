import {
  ActiveWorkspaceMember,
  InactiveWorkspaceMember,
} from "@recount/domain/workspace-member";
import { EmailAddress, HttpUrlString } from "@recount/kernel";
import type {
  WorkspaceId,
  WorkspaceMemberId,
  WorkspaceRole,
} from "@recount/kernel";
import { Effect, Schema, Struct } from "effect";
import { Atom, Reactivity } from "effect/reactivity";

import { AppRpcClient } from "#runtime/app-rpc-client.ts";

import { workspaceReactivityKeys } from "./reactivity-keys.ts";
import { workspaceHeaders, workspaceQuery } from "./workspace-rpc.ts";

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

export const listWorkspaceMembersQuery = workspaceQuery(
  "v1/workspace-member/list",
  {
    schema: Schema.Array(WorkspaceMemberView),
    reactivityKeys: membersReactivityKeys,
  }
);

export const suspendWorkspaceMemberMutation = Effect.fn(
  "suspendWorkspaceMemberMutation"
)(function* (workspaceId: WorkspaceId, workspaceMemberId: WorkspaceMemberId) {
  const appRpcClient = yield* AppRpcClient;

  yield* appRpcClient(
    "v1/workspace-member/suspend",
    { workspaceMemberId },
    { headers: workspaceHeaders(workspaceId) }
  ).pipe(Reactivity.mutation(membersReactivityKeys(workspaceId)));
});

export const changeWorkspaceMemberRoleMutation = Effect.fn(
  "changeWorkspaceMemberRoleMutation"
)(function* (
  workspaceId: WorkspaceId,
  workspaceMemberId: WorkspaceMemberId,
  role: WorkspaceRole
) {
  const appRpcClient = yield* AppRpcClient;

  yield* appRpcClient(
    "v1/workspace-member/change-role",
    { workspaceMemberId, role },
    { headers: workspaceHeaders(workspaceId) }
  ).pipe(Reactivity.mutation(membersReactivityKeys(workspaceId)));
});

export const leaveWorkspaceMutation = Effect.fn("leaveWorkspaceMutation")(
  function* (workspaceId: WorkspaceId) {
    const appRpcClient = yield* AppRpcClient;

    yield* appRpcClient("v1/workspace-member/leave", undefined, {
      headers: workspaceHeaders(workspaceId),
    }).pipe(Reactivity.mutation(membersReactivityKeys(workspaceId)));
  }
);

export const developerRoleOverrideAtom = Atom.make<WorkspaceRole | null>(
  null
).pipe(Atom.keepAlive);

/** The signed-in Workspace Member with the role the UI decides by. The server always checks the real role. */
export const getSelfWorkspaceMemberQuery = Atom.family(
  (workspaceId: WorkspaceId) => {
    const query = workspaceQuery("v1/workspace-member/get-self", {
      schema: ActiveWorkspaceMemberView,
      reactivityKeys: membersReactivityKeys,
    })(workspaceId);

    return Atom.make(
      Effect.fnUntraced(function* (get) {
        const selfWorkspaceMember = yield* get.result(query);

        return {
          ...selfWorkspaceMember,
          role: get(developerRoleOverrideAtom) ?? selfWorkspaceMember.role,
        };
      })
    );
  }
);
