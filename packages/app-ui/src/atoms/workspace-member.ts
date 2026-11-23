import type {
  WorkspaceId,
  WorkspaceMemberId,
  WorkspaceRole,
} from "@recount/kernel";
import { Effect } from "effect";
import { Atom } from "effect/reactivity";

import { AppRpcClient } from "#runtime/app-rpc-client.ts";

import { workspaceReactivityKeys } from "./reactivity-keys.ts";
import { inWorkspace, workspaceQuery } from "./workspace-rpc.ts";

const membersReactivityKeys = workspaceReactivityKeys("members");

export const listWorkspaceMembersQuery = workspaceQuery(
  "workspace-member/list",
  {
    reactivityKeys: membersReactivityKeys,
  }
);

export const suspendWorkspaceMemberMutation = Effect.fn(
  "suspendWorkspaceMemberMutation"
)(function* (workspaceId: WorkspaceId, workspaceMemberId: WorkspaceMemberId) {
  const appRpcClient = yield* AppRpcClient;

  yield* inWorkspace(
    workspaceId,
    membersReactivityKeys,
    appRpcClient("workspace-member/suspend", { workspaceMemberId })
  );
});

export const changeWorkspaceMemberRoleMutation = Effect.fn(
  "changeWorkspaceMemberRoleMutation"
)(function* (
  workspaceId: WorkspaceId,
  workspaceMemberId: WorkspaceMemberId,
  role: WorkspaceRole
) {
  const appRpcClient = yield* AppRpcClient;

  yield* inWorkspace(
    workspaceId,
    membersReactivityKeys,
    appRpcClient("workspace-member/change-role", { workspaceMemberId, role })
  );
});

export const leaveWorkspaceMutation = Effect.fn("leaveWorkspaceMutation")(
  function* (workspaceId: WorkspaceId) {
    const appRpcClient = yield* AppRpcClient;

    yield* inWorkspace(
      workspaceId,
      membersReactivityKeys,
      appRpcClient("workspace-member/leave", undefined)
    );
  }
);

export const developerRoleOverrideAtom = Atom.make<WorkspaceRole | null>(
  null
).pipe(Atom.keepAlive);

/** The signed-in Workspace Member with the role the UI decides by. The server always checks the real role. */
export const getSelfWorkspaceMemberQuery = Atom.family(
  (workspaceId: WorkspaceId) => {
    const query = workspaceQuery("workspace-member/get-self", {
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
