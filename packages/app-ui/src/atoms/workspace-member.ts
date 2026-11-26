import type { WorkspaceId, WorkspaceRole } from "@recount/kernel";
import { Effect } from "effect";
import { Atom } from "effect/reactivity";

import { AppRpcClient } from "#runtime/app-rpc-client.ts";

import { workspaceReactivityKeys } from "./reactivity-keys.ts";
import type { RpcPayload } from "./rpc.ts";
import { workspaceMutation, workspaceQuery } from "./workspace-rpc.ts";

const membersReactivityKeys = workspaceReactivityKeys("members");

export const listWorkspaceMembersQuery = workspaceQuery(
  "workspace-member/list",
  {
    reactivityKeys: membersReactivityKeys,
  }
);

export const suspendWorkspaceMemberMutation = workspaceMutation(
  (payload: RpcPayload<"workspace-member/SuspendWorkspaceMember">, options) =>
    Effect.gen(function* () {
      const appRpcClient = yield* AppRpcClient;

      return yield* appRpcClient(
        "workspace-member/SuspendWorkspaceMember",
        payload,
        options
      );
    }),
  { reactivityKeys: membersReactivityKeys }
);

export const changeWorkspaceMemberRoleMutation = workspaceMutation(
  (
    payload: RpcPayload<"workspace-member/ChangeWorkspaceMemberRole">,
    options
  ) =>
    Effect.gen(function* () {
      const appRpcClient = yield* AppRpcClient;

      return yield* appRpcClient(
        "workspace-member/ChangeWorkspaceMemberRole",
        payload,
        options
      );
    }),
  { reactivityKeys: membersReactivityKeys }
);

export const leaveWorkspaceMutation = workspaceMutation(
  (payload: RpcPayload<"workspace-member/LeaveWorkspace">, options) =>
    Effect.gen(function* () {
      const appRpcClient = yield* AppRpcClient;

      return yield* appRpcClient(
        "workspace-member/LeaveWorkspace",
        payload,
        options
      );
    }),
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
