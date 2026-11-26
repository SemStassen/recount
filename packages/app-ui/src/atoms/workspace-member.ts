import type { WorkspaceId, WorkspaceRole } from "@recount/kernel";
import { Effect } from "effect";
import { Atom } from "effect/reactivity";

import { AppRpcClient } from "#runtime/app-rpc-client.ts";

import { workspaceReactivityKeys } from "./reactivity-keys.ts";
import { workspaceMutation, workspaceQuery } from "./workspace-rpc.ts";

const membersReactivityKeys = workspaceReactivityKeys("members");

export const listWorkspaceMembersQuery = workspaceQuery(
  "workspace-member/list",
  {
    reactivityKeys: membersReactivityKeys,
  }
);

export const suspendWorkspaceMemberMutation = workspaceMutation(
  () => AppRpcClient.mutation("workspace-member/SuspendWorkspaceMember"),
  { reactivityKeys: membersReactivityKeys }
);

export const changeWorkspaceMemberRoleMutation = workspaceMutation(
  () => AppRpcClient.mutation("workspace-member/ChangeWorkspaceMemberRole"),
  { reactivityKeys: membersReactivityKeys }
);

export const leaveWorkspaceMutation = workspaceMutation(
  () => AppRpcClient.mutation("workspace-member/LeaveWorkspace"),
  { reactivityKeys: membersReactivityKeys }
);

export const developerRoleOverrideAtom = Atom.make<WorkspaceRole | null>(
  null
).pipe(Atom.keepAlive);

const serverSelfWorkspaceMemberQuery = workspaceQuery(
  "workspace-member/get-self",
  {
    reactivityKeys: membersReactivityKeys,
  }
);

/** The signed-in Workspace Member with the role the UI decides by. The server always checks the real role. */
export const getSelfWorkspaceMemberQuery = Atom.family(
  (workspaceId: WorkspaceId) => {
    const query = serverSelfWorkspaceMemberQuery(workspaceId);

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
