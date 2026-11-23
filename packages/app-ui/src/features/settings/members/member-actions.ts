import { canSuspendWorkspaceMember } from "@recount/domain/workspace-member";
import type { ActiveWorkspaceMemberView } from "@recount/protocol/rpc";
import { Icons } from "@recount/ui/icons";
import { Effect, Exit } from "effect";

import {
  leaveWorkspaceMutation,
  suspendWorkspaceMemberMutation,
} from "#atoms/workspace-member.ts";
import { defineAction } from "#lib/action.ts";
import type { Action } from "#lib/action.ts";
import {
  askConfirmation,
  navigateTo,
  showExitToast,
} from "#runtime/action-services.ts";

export const leaveWorkspaceAction = defineAction<ActiveWorkspaceMemberView>({
  id: "workspace.leave",
  label: { short: "Leave workspace", full: "Leave workspace" },
  icon: Icons.ArrowLeft,
  isAvailable: (workspaceMember, { self }) => workspaceMember.id === self.id,
  run: Effect.fnUntraced(function* (_, { workspace }) {
    const isConfirmed = yield* askConfirmation({
      title: `Leave ${workspace.name}`,
      description:
        "You lose access to this workspace. Your time entries stay. If you are invited again, you get your access and history back.",
      confirmLabel: "Leave workspace",
    });

    if (!isConfirmed) {
      return;
    }

    const exit = yield* Effect.exit(leaveWorkspaceMutation());

    yield* showExitToast(exit, {
      failure: "Couldn't leave workspace",
      errorMessages: {
        "rpc/LastWorkspaceOwnerError":
          "You are the only owner of this workspace. Make someone else an owner first.",
      },
    });

    if (Exit.isSuccess(exit)) {
      yield* navigateTo({ to: "/", reloadDocument: true });
    }
  }),
});

const suspendMemberAction = defineAction<ActiveWorkspaceMemberView>({
  id: "member.suspend",
  label: { short: "Suspend", full: "Suspend member" },
  icon: Icons.Close,
  isAvailable: (workspaceMember, { self }) =>
    canSuspendWorkspaceMember(self, workspaceMember),
  run: Effect.fnUntraced(function* (workspaceMember) {
    const isConfirmed = yield* askConfirmation({
      title: `Suspend ${workspaceMember.username}`,
      description: `${workspaceMember.username} loses access to this workspace. Their time entries stay. Inviting them again gives back their access and history.`,
      confirmLabel: "Suspend member",
    });

    if (!isConfirmed) {
      return;
    }

    const exit = yield* Effect.exit(
      suspendWorkspaceMemberMutation({
        workspaceMemberId: workspaceMember.id,
      })
    );

    yield* showExitToast(exit, {
      failure: "Couldn't suspend member",
      errorMessages: {
        "rpc/WorkspaceMemberNotFoundError": "This member no longer exists.",
      },
    });
  }),
});

export const activeMemberActions: ReadonlyArray<
  Action<ActiveWorkspaceMemberView>
> = [leaveWorkspaceAction, suspendMemberAction];
