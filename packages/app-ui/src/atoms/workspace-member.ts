import type { WorkspaceId, WorkspaceRole } from "@recount/kernel";
import { Effect } from "effect";
import { Atom } from "effect/reactivity";

import { AppRpcClient } from "#runtime/app-rpc-client.ts";

import { workspaceReactivityKeys } from "./reactivity-keys.ts";
import type { RpcSuccess } from "./rpc.ts";
import { workspaceMutation, workspaceQuery } from "./workspace-rpc.ts";

const membersReactivityKeys = workspaceReactivityKeys("members");

export type ActiveWorkspaceMemberView =
  RpcSuccess<"v1/workspace-member/get-self">;

export type WorkspaceMemberView =
  RpcSuccess<"v1/workspace-member/list">[number];

export type InactiveWorkspaceMemberView = Extract<
  WorkspaceMemberView,
  { readonly status: "inactive" }
>;

export const listWorkspaceMembersQuery = workspaceQuery(
  "v1/workspace-member/list",
  {
    reactivityKeys: membersReactivityKeys,
  }
);

export const suspendWorkspaceMemberMutation = workspaceMutation(
  AppRpcClient.mutation("v1/workspace-member/suspend"),
  { reactivityKeys: membersReactivityKeys }
);

export const changeWorkspaceMemberRoleMutation = workspaceMutation(
  AppRpcClient.mutation("v1/workspace-member/change-role"),
  { reactivityKeys: membersReactivityKeys }
);

export const leaveWorkspaceMutation = workspaceMutation(
  AppRpcClient.mutation("v1/workspace-member/leave"),
  { reactivityKeys: membersReactivityKeys }
);

export const developerRoleOverrideAtom = Atom.make<WorkspaceRole | null>(
  null
).pipe(Atom.keepAlive);

/** The signed-in Workspace Member with the role the UI decides by. The server always checks the real role. */
export const getSelfWorkspaceMemberQuery = Atom.family(
  (workspaceId: WorkspaceId) => {
    const query = workspaceQuery("v1/workspace-member/get-self", {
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
