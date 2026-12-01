import type { WorkspaceId, WorkspaceRole } from "@recount/kernel";
import { Effect } from "effect";
import { Atom } from "effect/reactivity";

import { workspaceReactivityKeys } from "./reactivity-keys.ts";
import { workspaceQuery } from "./workspace-rpc.ts";

const workspaceMembersReactivityKeys =
  workspaceReactivityKeys("workspaceMembers");

export const listWorkspaceMembersQuery = workspaceQuery(
  "workspace-member/list",
  {
    reactivityKeys: workspaceMembersReactivityKeys,
  }
);

export const developerRoleOverrideAtom = Atom.make<WorkspaceRole | null>(
  null
).pipe(Atom.keepAlive);

const serverSelfWorkspaceMemberQuery = workspaceQuery(
  "workspace-member/get-self",
  {
    reactivityKeys: workspaceMembersReactivityKeys,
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
