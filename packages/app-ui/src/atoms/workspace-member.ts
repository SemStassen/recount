import {
  ChangeWorkspaceMemberRoleCommand,
  LeaveWorkspaceCommand,
  SuspendWorkspaceMemberCommand,
} from "@recount/domain/workspace-member";
import type { WorkspaceId, WorkspaceRole } from "@recount/kernel";
import { Effect } from "effect";
import { Atom } from "effect/reactivity";

import { commandMutation } from "#sync/command-mutation.ts";

import { workspaceReactivityKeys } from "./reactivity-keys.ts";
import { workspaceQuery } from "./workspace-rpc.ts";

const membersReactivityKeys = workspaceReactivityKeys("members");

export const listWorkspaceMembersQuery = workspaceQuery(
  "workspace-member/list",
  {
    reactivityKeys: membersReactivityKeys,
  }
);

export const suspendWorkspaceMemberMutation = commandMutation(
  SuspendWorkspaceMemberCommand
);

export const changeWorkspaceMemberRoleMutation = commandMutation(
  ChangeWorkspaceMemberRoleCommand
);

export const leaveWorkspaceMutation = commandMutation(LeaveWorkspaceCommand);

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
