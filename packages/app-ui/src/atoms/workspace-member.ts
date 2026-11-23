import type { WorkspaceId, WorkspaceRole } from "@recount/kernel";
import { Effect } from "effect";
import { Atom } from "effect/reactivity";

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
  "workspace-member/suspend",
  { reactivityKeys: membersReactivityKeys }
);

export const changeWorkspaceMemberRoleMutation = workspaceMutation(
  "workspace-member/change-role",
  { reactivityKeys: membersReactivityKeys }
);

export const leaveWorkspaceMutation = workspaceMutation(
  "workspace-member/leave",
  { reactivityKeys: membersReactivityKeys }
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
