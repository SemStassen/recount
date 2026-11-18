import { canSuspendWorkspaceMember } from "@recount/domain/workspace-member";
import { Icons } from "@recount/ui/icons";
import { Exit } from "effect";

import {
  leaveWorkspaceMutation,
  suspendWorkspaceMemberMutation,
} from "#atoms/workspace-members.ts";
import type { ActiveWorkspaceMemberView } from "#atoms/workspace-members.ts";
import { defineAction } from "#lib/action.ts";

export const leaveWorkspace = defineAction<ActiveWorkspaceMemberView>({
  label: "Leave workspace",
  icon: Icons.ArrowLeft,
  confirm: () => ({
    title: "Leave workspace",
    description:
      "You lose access to this workspace. Your time entries stay. If you are invited again, you get your access and history back.",
    confirmLabel: "Leave workspace",
  }),
  isAvailable: (workspaceMember, { self }) => workspaceMember.id === self.id,
  run: async (_, { runMutation, exitToast, navigate }) => {
    const exit = await runMutation(leaveWorkspaceMutation, undefined);

    exitToast(exit, {
      failure: "Couldn't leave workspace",
      errorMessages: {
        "rpc/v1/LastWorkspaceOwnerError":
          "You are the only owner of this workspace. Make someone else an owner first.",
      },
    });

    if (Exit.isSuccess(exit)) {
      // A full load, so no open page of this Workspace reads the Workspace list without it.
      void navigate({ to: "/", reloadDocument: true });
    }

    return exit;
  },
});

const suspendMember = defineAction<ActiveWorkspaceMemberView>({
  label: "Suspend member",
  icon: Icons.Close,
  confirm: ({ username }) => ({
    title: `Suspend ${username}`,
    description: `${username} loses access to this workspace. Their time entries stay. Inviting them again gives back their access and history.`,
    confirmLabel: "Suspend member",
  }),
  isAvailable: (workspaceMember, { self }) =>
    canSuspendWorkspaceMember(self, workspaceMember),
  run: async (workspaceMember, { runMutation, exitToast }) => {
    const exit = await runMutation(suspendWorkspaceMemberMutation, {
      workspaceMemberId: workspaceMember.id,
    });

    exitToast(exit, {
      failure: "Couldn't suspend member",
      errorMessages: {
        "rpc/v1/WorkspaceMemberNotFoundError": "This member no longer exists.",
      },
    });

    return exit;
  },
});

/** The actions on one active Member, in the order the members table shows them. */
export const activeMemberActions = [leaveWorkspace, suspendMember] as const;
